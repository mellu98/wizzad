import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { MCP_TOOLS, eseguiTool } from "@/lib/mcp/tools";
import { toolConcesso, moduloDiTool } from "@/lib/perimetro";
import { leggiConto } from "@/lib/account";
import { getServerSupabase } from "@/lib/supabase";
import { montaContesto, PERCORSI as PERCORSI_BIBBIA } from "@/lib/studio/contesto-bibbia";
import {
  DESTINAZIONI, bottoniDaAzioni, sceneDaAzioni, unisci, validaBottoni, validaDomanda,
  type Bottone, type Domanda,
} from "@/lib/studio/assistente-conti";
import { angoliDalBanco } from "@/lib/studio/idee";
import { adsDaRicreare, cosaPortareVia } from "@/lib/studio/idee";
import { durata } from "@/lib/adlibrary/conti";
import { famiglia } from "@/lib/bibbia/angoli-conti";

/** I moduli del piano del brand: è ciò che decide quali strumenti esistono. */
async function moduliDelBrand(brand: string): Promise<Set<string>> {
  try {
    const conto = await leggiConto(brand);
    return new Set(conto.errore ? [] : conto.moduli ?? []);
  } catch { return new Set(); }
}

/** Il brand in poche righe, dalla Bibbia: chi è, cosa vende, a chi. */
async function contestoBrandBreve(brand: string): Promise<string> {
  const { data } = await getServerSupabase().from("bibbia_sections")
    .select("path, content").eq("brand", brand).in("path", PERCORSI_BIBBIA);
  return montaContesto((data as { path: string; content: string | null }[] | null) ?? [], { budget: 3500, perSezione: 700 }).testo;
}

export const dynamic = "force-dynamic";
// Un turno può fare più passaggi col modello (leggi → agisci → rispondi), e
// ognuno su un modello grande dura 20-40 secondi. Con 120 la piattaforma
// tagliava il terzo passaggio a metà: la pagina riceveva una connessione
// chiusa — «Failed to fetch» — e il lavoro fatto nei passaggi prima spariva.
export const maxDuration = 300;

/**
 * Oltre questo non si comincia un passaggio nuovo: si consegna quello che
 * c'è e si chiede se continuare. Lascia margine a un passaggio lungo (≈60 s)
 * e agli strumenti, sotto i 300 della rotta.
 */
const TEMPO_MAX_MS = 190_000;

// L'assistente dello Studio: una chat che FA le cose, non che le racconta.
//
// Non nasce un secondo sistema di tool: usa gli stessi strumenti che il
// server MCP espone al Claude del CEO (`lib/mcp/tools.ts`), eseguiti dallo
// stesso `eseguiTool` nel brand della sessione. Un tool che funziona da
// Claude Desktop funziona qui, e uno che si rompe si rompe in un posto solo.
//
// Tre regole che lo rendono sostenibile:
//
//   1. **vede solo ciò che il piano ha sbloccato.** I tool dello Studio
//      richiedono il modulo `studio`, quelli dei numeri il modulo `numeri`,
//      i task il modulo `hermes`. Un tool fuori piano non compare e viene
//      rifiutato anche se chiamato per nome — la stessa regola dello scope
//      delle chiavi MCP;
//   2. **ogni azione è dichiarata.** La risposta porta l'elenco dei tool
//      chiamati con il loro esito: non c'è «ho creato l'avatar» senza il
//      record che lo prova. Le generazioni passano dal budget come sempre;
//   3. **la spesa è registrata** (fonte `studio-assistente` in ai_usage) e
//      la conversazione la tiene il client: nessuna tabella nuova per una
//      chat che deve restare leggera.

type Msg = { role: "user" | "assistant"; content: unknown };
type Block = { type: string; id?: string; name?: string; input?: Record<string, unknown>; text?: string };

const SYSTEM = [
  "Sei l'assistente dello Studio di wizzadd.ai: aiuti chi fa ads con l'AI a fare le cose, dentro lo Studio, con gli strumenti che hai.",
  "Regole ferme: non simulare mai un'azione — se serve creare, generare, scrivere, usa il tool e riporta l'esito vero; se un tool non c'è, dillo.",
  "CHIEDI invece di indovinare: quando manca un'informazione che decide il risultato (quale angolo, quale volto, che formato, quale concorrente, se spendere), chiama `chiedi` con UNA domanda e 2-4 opzioni concrete prese dai dati veri (gli angoli del banco, gli avatar che esistono, i progetti, i concorrenti seguiti). Una domanda per turno, e poi fermati: la risposta arriva col messaggio dopo. Quello che si deduce dalla Bibbia o dallo stato non si chiede.",
  "Ogni generazione costa: prima di generare più di una cosa usa `chiedi` con le opzioni «Sì, genera (≈ N €)» e «No, aspetta».",
  "Quando c'è una pagina dove la persona deve agire o guardare il risultato, chiama `mostra_bottoni`: i bottoni li sceglie il catalogo, tu dici la destinazione. I bottoni per quello che hai creato o avviato si aggiungono da soli.",
  "Gli angoli li leggi con `angoli_leggi`, i concorrenti e le loro ads con `brandtracker_leggi`. Di un concorrente diretto si porta via il formato, mai l'argomento; di un indiretto l'argomento; di un riferimento il mestiere.",
  "Parti da `studio_stato` quando la persona chiede «a che punto sono» o «cosa manca». Usa `studio_modelli` per sapere quali motori esistono prima di sceglierne uno.",
  "Rispondi breve, in italiano, con i fatti: cosa hai fatto, cosa manca, qual è il prossimo passo. Niente elenchi di possibilità: una raccomandazione.",
  "Quello che non sai del brand lo leggi con `bibbia_leggi`; quello che non c'è nella Bibbia non lo inventi.",
].join(" ");

// Gli strumenti che vivono solo qui: parlano con lo schermo (la domanda, i
// bottoni) o leggono il materiale delle idee in forma già pronta da scegliere.
// Non stanno nel server MCP perché il Claude del CEO ha la sua interfaccia.
const TOOL_LOCALI = [
  {
    name: "chiedi",
    description: "Fai UNA domanda alla persona con 2-4 opzioni che diventano bottoni. Usalo quando manca un'informazione che decide il risultato. Dopo, fermati: la risposta arriva nel messaggio successivo.",
    input_schema: {
      type: "object",
      properties: {
        domanda: { type: "string", description: "La domanda, breve." },
        opzioni: { type: "array", items: { type: "string" }, description: "2-4 risposte concrete, corte, prese dai dati veri." },
        libera: { type: "boolean", description: "true se la persona può anche scrivere una risposta sua." },
      },
      required: ["domanda"],
    },
  },
  {
    name: "mostra_bottoni",
    description: `Mostra fino a 4 bottoni che portano a pagine dello Studio. Destinazioni: ${Object.keys(DESTINAZIONI).join(", ")}. «progetto» ed «editor» vogliono l'id del progetto; «framework» accetta in testo la frase dell'angolo.`,
    input_schema: {
      type: "object",
      properties: {
        bottoni: {
          type: "array",
          items: {
            type: "object",
            properties: {
              dest: { type: "string", enum: Object.keys(DESTINAZIONI) },
              id: { type: "number" },
              testo: { type: "string" },
              etichetta: { type: "string", description: "Cosa c'è scritto sul bottone (facoltativo)." },
            },
            required: ["dest"],
          },
        },
      },
      required: ["bottoni"],
    },
  },
  {
    name: "angoli_leggi",
    description: "Il banco angoli della Bibbia in forma di elenco: nome, famiglia, la frase già scritta da ad, il formato consigliato, se è fra i più forti (★).",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "brandtracker_leggi",
    description: "I concorrenti seguiti (diretti, indiretti, riferimenti) e le loro ads più provate, con da quanti giorni sono in aria e il copy.",
    input_schema: { type: "object", properties: {} },
  },
];
const LOCALI = new Set(TOOL_LOCALI.map((t) => t.name));

async function leggiAngoli(brand: string): Promise<string> {
  const { data } = await getServerSupabase().from("bibbia_sections").select("content")
    .eq("brand", brand).eq("path", "04-strategia/angle").is("folder_id", null).maybeSingle();
  const angoli = angoliDalBanco((data as { content: string | null } | null)?.content ?? "");
  if (angoli.length === 0) return "Il banco angoli è vuoto o scritto senza struttura. Si riempie dalla Bibbia → «Trova nuovi angoli».";
  return angoli.slice(0, 20).map((a) =>
    `${a.forte ? "★ " : ""}${a.nome}${a.famiglia ? ` [${famiglia(a.famiglia)?.nome ?? a.famiglia}]` : ""}\n  frase: ${a.frase ? `«${a.frase}»` : "(nessuna)"}${a.formato ? `\n  formato: ${a.formato}` : ""}`,
  ).join("\n");
}

async function leggiBrandtracker(brand: string): Promise<string> {
  const sb = getServerSupabase();
  const [br, ad] = await Promise.all([
    sb.from("ref_brands").select("id, nome, relazione, categoria, library_url, attivo").eq("brand", brand),
    sb.from("ref_ads").select("id, ref_brand_id, url, corpo, attiva, inizio_reale, fine_reale, prima_vista, ultima_vista").eq("brand", brand).order("id", { ascending: false }).limit(120),
  ]);
  const marche = ((br.data as { id: number; nome: string; relazione: string | null; categoria: string | null; library_url: string | null; attivo: boolean | null }[]) ?? [])
    .filter((b) => b.attivo !== false);
  if (marche.length === 0) return "Nessun concorrente seguito. Si aggiunge dal Brandtracker.";
  const perId = new Map(marche.map((b) => [b.id, b]));
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  type R = { id: number; ref_brand_id: number | null; url: string | null; corpo: string | null; attiva: boolean | null; inizio_reale: string | null; fine_reale: string | null; prima_vista: string | null; ultima_vista: string | null };
  const ads = ((ad.data as R[]) ?? []).map((a) => {
    const b = a.ref_brand_id ? perId.get(a.ref_brand_id) : undefined;
    const d = durata({ ...a, attiva: a.attiva !== false }, oggi);
    return { id: a.id, relazione: b?.relazione ?? null, marca: b?.nome ?? "?", giorni: d.giorni, certa: d.certa, attiva: a.attiva !== false, corpo: a.corpo, url: a.url };
  }).filter((a) => a.relazione);
  const scelte = adsDaRicreare(ads, 14, 8);
  const righe = [
    "CONCORRENTI SEGUITI",
    ...marche.map((b) => `- ${b.nome} — ${b.relazione ?? "senza relazione"}${b.categoria ? ` (${b.categoria})` : ""}: si porta via ${cosaPortareVia(b.relazione)}`),
    "",
    scelte.length ? "ADS PIÙ PROVATE" : "Nessuna ad salvata nel Brandtracker: le ads si incollano dal Brandtracker (schermata o copy).",
    ...scelte.map((a) => `- ad ${a.id} · ${a.marca} (${a.relazione}) · ${a.attiva ? `${a.giorni} g in aria` : `spenta dopo ${a.giorni} g`}${a.certa ? "" : " (visti)"}\n  ${(a.corpo ?? "(solo immagine)").replace(/\s+/g, " ").slice(0, 500)}`),
  ];
  return righe.join("\n");
}

export async function POST(req: Request) {
  let body: { messaggi?: Msg[] };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const storia = (body.messaggi ?? []).slice(-20).filter((m) => m && (m.role === "user" || m.role === "assistant"));
  if (storia.length === 0 || storia[storia.length - 1].role !== "user") {
    return NextResponse.json({ ok: false, error: "Manca il messaggio." }, { status: 400 });
  }

  const BRAND = await brandAttivo();
  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return NextResponse.json({ ok: false, error: "Claude non è collegato: Integrazioni → Claude AI" }, { status: 400 });
  const model = config.model || "claude-sonnet-5";

  const moduli = await moduliDelBrand(BRAND);
  // Il modulo di ogni strumento sta in lib/perimetro.ts, lo stesso elenco che
  // legge il server MCP: due copie divergerebbero al primo tool nuovo.
  const disponibili = MCP_TOOLS.filter((t) => toolConcesso(t.name, moduli));
  const tools = [
    ...disponibili.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })),
    ...TOOL_LOCALI,
  ];
  const nomi = new Set(disponibili.map((t) => t.name));

  const contesto = await contestoBrandBreve(BRAND).catch(() => "");
  const system = contesto ? `${SYSTEM}\n\nIL BRAND (dalla Bibbia):\n${contesto}` : SYSTEM;

  const messages: unknown[] = storia.map((m) => ({ role: m.role, content: m.content }));
  const azioni: { tool: string; input: Record<string, unknown>; esito: string; ok: boolean }[] = [];
  let risposta = "";
  let tokens = 0;
  let domanda: Domanda | null = null;
  let proposti: Bottone[] = [];

  const inizio = Date.now();
  // L'ultimo testo scritto dal modello, anche a metà di un giro con
  // strumenti: se ci si ferma per tempo, è quello che si consegna.
  let ultimoTesto = "";
  try {
    for (let giro = 0; giro < 6; giro += 1) {
      if (giro > 0 && Date.now() - inizio > TEMPO_MAX_MS) {
        risposta = [ultimoTesto, "Mi fermo qui per non perdere quello che ho fatto: scrivimi «continua» e riprendo da questo punto."]
          .filter(Boolean).join("\n\n");
        break;
      }
      const json = await chiamaClaude<{ error?: { message?: string }; content?: Block[]; usage?: { input_tokens?: number; output_tokens?: number }; stop_reason?: string }>({
        fonte: "studio-assistente", brand: BRAND, apiKey,
        body: { model, max_tokens: 2500, system, tools, tool_choice: { type: "auto" }, messages },
      });
      if (json.error) throw new Error(json.error.message ?? "Errore API Claude");
      tokens += (json.usage?.input_tokens ?? 0) + (json.usage?.output_tokens ?? 0);
      const content = json.content ?? [];
      const usi = content.filter((b) => b.type === "tool_use" && b.id && b.name);
      const testo = content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim();
      if (testo) ultimoTesto = testo;
      if (usi.length === 0) { risposta = testo; break; }

      const risultati: { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean }[] = [];
      for (const u of usi) {
        const nome = String(u.name);
        const input = (u.input ?? {}) as Record<string, unknown>;
        if (LOCALI.has(nome)) {
          let out = "";
          if (nome === "chiedi") {
            domanda = validaDomanda(input);
            out = domanda ? "Domanda mostrata. Fermati e aspetta la risposta." : "Domanda non valida: scrivila per intero.";
          } else if (nome === "mostra_bottoni") {
            const b = validaBottoni(input.bottoni);
            proposti = unisci(proposti, b);
            out = b.length ? `Bottoni mostrati: ${b.map((x) => x.etichetta).join(", ")}.` : "Nessun bottone valido: usa una destinazione del catalogo.";
          } else if (nome === "angoli_leggi") {
            out = await leggiAngoli(BRAND);
          } else if (nome === "brandtracker_leggi") {
            out = await leggiBrandtracker(BRAND);
          }
          risultati.push({ type: "tool_result", tool_use_id: String(u.id), content: out });
          continue;
        }
        if (!nomi.has(nome)) {
          const err = `Strumento «${nome}» non incluso nel piano.`;
          azioni.push({ tool: nome, input, esito: err, ok: false });
          risultati.push({ type: "tool_result", tool_use_id: String(u.id), content: err, is_error: true });
          continue;
        }
        try {
          const out = await eseguiTool(nome, input, BRAND);
          azioni.push({ tool: nome, input, esito: out.slice(0, 400), ok: !/^(ERRORE|FALLITO|Errore|Non parte|Non riuscita|Strumento)/.test(out) });
          risultati.push({ type: "tool_result", tool_use_id: String(u.id), content: out.slice(0, 12000) });
        } catch (e) {
          const err = e instanceof Error ? e.message : String(e);
          azioni.push({ tool: nome, input, esito: err, ok: false });
          risultati.push({ type: "tool_result", tool_use_id: String(u.id), content: err, is_error: true });
        }
      }
      // Una domanda chiude il turno: la risposta arriva col messaggio dopo.
      // Continuare significherebbe rispondersi da solo.
      if (domanda) { risposta = testo; break; }
      messages.push({ role: "assistant", content });
      messages.push({ role: "user", content: risultati });
      if (giro === 5) risposta = testo || "Mi fermo qui: troppi passaggi in una volta. Dimmi come proseguire.";
    }
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e), azioni }, { status: 502 });
  }

  if (!risposta && !domanda) risposta = azioni.length ? `${azioni.filter((a) => a.ok).length} azioni eseguite.` : "Non ho niente da aggiungere.";

  // I bottoni delle azioni fatte vengono prima di quelli proposti: esistono
  // perché il record esiste. Le scene si risolvono nel loro progetto qui,
  // nel brand della sessione.
  const scene = sceneDaAzioni(azioni);
  const progettoDiScena = new Map<number, number>();
  if (scene.length) {
    const { data } = await getServerSupabase().from("studio_scenes").select("id, project_id").eq("brand", BRAND).in("id", scene);
    for (const r of (data as { id: number; project_id: number }[]) ?? []) progettoDiScena.set(r.id, r.project_id);
  }
  const bottoni = unisci(bottoniDaAzioni(azioni, progettoDiScena), proposti);

  return NextResponse.json({ ok: true, risposta, domanda: domanda as Domanda | null, bottoni, azioni, tokens, strumenti: disponibili.map((t) => t.name) });
}

export async function GET() {
  const BRAND = await brandAttivo();
  const moduli = await moduliDelBrand(BRAND);
  // Gli strumenti fuori piano non si elencano nemmeno «spenti»: un elenco di
  // cose che non puoi usare racconta che esistono.
  const strumenti = MCP_TOOLS.filter((t) => toolConcesso(t.name, moduli)).map((t) => ({
    nome: t.name, descrizione: t.description.split(".")[0], scrittura: !!t.scrittura,
    modulo: moduloDiTool(t.name), attivo: true,
  }));
  return NextResponse.json({ ok: true, strumenti, moduli: [...moduli] });
}
