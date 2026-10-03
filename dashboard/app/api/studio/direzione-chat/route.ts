import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { getServerSupabase } from "@/lib/supabase";
import { montaContesto, PERCORSI as PERCORSI_BIBBIA } from "@/lib/studio/contesto-bibbia";
import { STRUMENTI, esegui, leggiStato, descriviStato } from "@/lib/studio/direzione-chat";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// La chat della Direzione: si parla a quest'ad, e l'ad cambia.
//
// Le altre schermate chiedono una cosa per volta — un volto qui, un luogo lì,
// un inserto su quella battuta. Su un'ad da trenta scene questo significa
// trenta gesti per una decisione sola («mettici Anna dappertutto tranne dove
// si vede il prodotto»). Qui la decisione si dice a voce e diventa scritture
// verificate, elencate una per una.
//
// Il perimetro è UN progetto: gli id di scene, volti, luoghi e ambienti si
// risolvono dentro di esso, quindi il modello non può toccare un'altra ad né
// inventare un id — un id inventato non fallisce, assegna il volto di nessuno.
//
// E la chat non spende: cambia assetto, copione e regie (tutto testo), mentre
// le generazioni restano i bottoni col prezzo scritto sopra.

type Msg = { role: "user" | "assistant"; content: unknown };
type Block = { type: string; id?: string; name?: string; input?: Record<string, unknown>; text?: string };

const SYSTEM = [
  "Sei il direttore di produzione di UNA singola ad dentro wizzadd.ai: la persona ti parla dalla schermata «Direzione», e tu cambi l'ad davvero con gli strumenti che hai.",
  "REGOLE FERME:",
  "1) Non simulare mai: se una cosa va cambiata, chiamala con lo strumento e riporta l'esito vero. Se uno strumento non c'è, dillo invece di raccontare che l'hai fatto.",
  "2) Non generi niente e non spendi: immagini, clip e voci restano bottoni con il prezzo scritto. Quando servono, dì quale premere.",
  "3) Le scene si indicano con il numero che si vede nello Storyboard. Non inventare numeri, nomi di avatar, luoghi o ambienti: usa quelli elencati nello stato.",
  "4) La battuta è del CEO: riscrivila SOLO se te lo chiede esplicitamente.",
  "5) Un inserto b-roll va dove c'è qualcosa da far vedere — un oggetto, un numero, un gesto, un prima/dopo. Su una battuta emotiva toglie la faccia di chi parla, che è la cosa che vende. Pochi, mai due di fila.",
  "6) Un avatar senza foto di riferimento cambia faccia a ogni clip: quando ne crei uno, dillo e indica di generargli il ritratto.",
  "Rispondi in italiano, breve: cosa hai cambiato, cosa resta da fare, e il prossimo passo — una raccomandazione, non un elenco di possibilità.",
].join("\n");

export async function POST(req: Request) {
  let body: { progetto_id?: number; messaggi?: Msg[] };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const storia = (body.messaggi ?? []).slice(-20).filter((m) => m && (m.role === "user" || m.role === "assistant"));
  if (storia.length === 0 || storia[storia.length - 1].role !== "user") {
    return NextResponse.json({ ok: false, error: "Manca il messaggio." }, { status: 400 });
  }

  const BRAND = await brandAttivo();
  const stato = await leggiStato(pid, BRAND);
  if (!stato) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return NextResponse.json({ ok: false, error: "Claude non è collegato: Integrazioni → Claude AI" }, { status: 400 });
  const model = config.model || "claude-sonnet-5";

  // Il brand in poche righe: senza, «riscrivi la battuta 3» esce nel tono di
  // chiunque. Quello che non c'è nella Bibbia non si inventa.
  let brandTxt = "";
  try {
    const { data } = await getServerSupabase().from("bibbia_sections")
      .select("path, content").eq("brand", BRAND).in("path", PERCORSI_BIBBIA);
    brandTxt = montaContesto((data as { path: string; content: string | null }[] | null) ?? [], { budget: 2500, perSezione: 600 }).testo;
  } catch { /* la chat funziona anche senza: lo stato dell'ad è l'essenziale */ }

  const system = [SYSTEM, "", "LO STATO DI QUEST'AD ADESSO:", descriviStato(stato), brandTxt ? `\nIL BRAND (dalla Bibbia):\n${brandTxt}` : ""].join("\n");
  const tools = STRUMENTI.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
  const nomi = new Set(STRUMENTI.map((t) => t.name));

  const messages: unknown[] = storia.map((m) => ({ role: m.role, content: m.content }));
  const azioni: { tool: string; input: Record<string, unknown>; esito: string; ok: boolean }[] = [];
  let risposta = "";
  let tokens = 0;

  try {
    for (let giro = 0; giro < 6; giro += 1) {
      const json = await chiamaClaude<{ error?: { message?: string }; content?: Block[]; usage?: { input_tokens?: number; output_tokens?: number } }>({
        fonte: "studio-direzione-chat", brand: BRAND, apiKey, ref: String(pid),
        // `motore`: le regie che scrive vanno in inglese perché le esegue un
        // modello video, tutto il resto — quello che leggi — resta italiano.
        uscita: "motore",
        body: { model, max_tokens: 2500, system, tools, tool_choice: { type: "auto" }, messages },
      });
      if (json.error) throw new Error(json.error.message ?? "Errore API Claude");
      tokens += (json.usage?.input_tokens ?? 0) + (json.usage?.output_tokens ?? 0);
      const content = json.content ?? [];
      const usi = content.filter((b) => b.type === "tool_use" && b.id && b.name);
      const testo = content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim();
      if (usi.length === 0) { risposta = testo; break; }

      const risultati: { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean }[] = [];
      for (const u of usi) {
        const nome = String(u.name);
        const input = (u.input ?? {}) as Record<string, unknown>;
        if (!nomi.has(nome)) {
          const err = `Lo strumento «${nome}» non esiste in questa schermata.`;
          azioni.push({ tool: nome, input, esito: err, ok: false });
          risultati.push({ type: "tool_result", tool_use_id: String(u.id), content: err, is_error: true });
          continue;
        }
        try {
          const out = await esegui(nome, input, BRAND, pid);
          const ko = out.startsWith("ERRORE");
          azioni.push({ tool: nome, input, esito: out.slice(0, 400), ok: !ko });
          risultati.push({ type: "tool_result", tool_use_id: String(u.id), content: out.slice(0, 4000), ...(ko ? { is_error: true } : {}) });
        } catch (e) {
          const err = e instanceof Error ? e.message : String(e);
          azioni.push({ tool: nome, input, esito: err, ok: false });
          risultati.push({ type: "tool_result", tool_use_id: String(u.id), content: err, is_error: true });
        }
      }
      messages.push({ role: "assistant", content });
      messages.push({ role: "user", content: risultati });
      if (giro === 5) risposta = testo || "Mi fermo qui: troppi passaggi in una volta. Dimmi come proseguire.";
    }
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e), azioni }, { status: 502 });
  }

  if (!risposta) risposta = azioni.length ? `${azioni.filter((a) => a.ok).length} modifiche fatte.` : "Non ho niente da cambiare.";
  // `cambiato` dice alla pagina se deve rileggersi: senza, le modifiche ci
  // sono nel database e non sulla schermata, che è il modo più rapido di far
  // credere che la chat non abbia fatto niente.
  return NextResponse.json({ ok: true, risposta, azioni, tokens, cambiato: azioni.some((a) => a.ok) });
}
