import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { MCP_TOOLS, eseguiTool } from "@/lib/mcp/tools";
import { toolConcesso, moduloDiTool } from "@/lib/perimetro";
import { leggiConto } from "@/lib/account";
import { getServerSupabase } from "@/lib/supabase";
import { montaContesto, PERCORSI as PERCORSI_BIBBIA } from "@/lib/studio/contesto-bibbia";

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
export const maxDuration = 120;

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
  "Sei l'assistente dello Studio di Jarvis: aiuti chi fa ads con l'AI a fare le cose, dentro lo Studio, con gli strumenti che hai.",
  "Regole ferme: non simulare mai un'azione — se serve creare, generare, scrivere, usa il tool e riporta l'esito vero; se un tool non c'è, dillo. Ogni generazione costa: prima di generare più di una cosa, di' quanto e chiedi conferma in una riga.",
  "Parti da `studio_stato` quando la persona chiede «a che punto sono» o «cosa manca». Usa `studio_modelli` per sapere quali motori esistono prima di sceglierne uno.",
  "Rispondi breve, in italiano, con i fatti: cosa hai fatto, cosa manca, qual è il prossimo passo. Niente elenchi di possibilità: una raccomandazione.",
  "Quello che non sai del brand lo leggi con `bibbia_leggi`; quello che non c'è nella Bibbia non lo inventi.",
].join(" ");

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
  const tools = disponibili.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
  const nomi = new Set(disponibili.map((t) => t.name));

  const contesto = await contestoBrandBreve(BRAND).catch(() => "");
  const system = contesto ? `${SYSTEM}\n\nIL BRAND (dalla Bibbia):\n${contesto}` : SYSTEM;

  const messages: unknown[] = storia.map((m) => ({ role: m.role, content: m.content }));
  const azioni: { tool: string; input: Record<string, unknown>; esito: string; ok: boolean }[] = [];
  let risposta = "";
  let tokens = 0;

  try {
    for (let giro = 0; giro < 6; giro += 1) {
      const json = await chiamaClaude<{ error?: { message?: string }; content?: Block[]; usage?: { input_tokens?: number; output_tokens?: number }; stop_reason?: string }>({
        fonte: "studio-assistente", brand: BRAND, apiKey,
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
          const err = `Strumento «${nome}» non incluso nel piano.`;
          azioni.push({ tool: nome, input, esito: err, ok: false });
          risultati.push({ type: "tool_result", tool_use_id: String(u.id), content: err, is_error: true });
          continue;
        }
        try {
          const out = await eseguiTool(nome, input, BRAND);
          azioni.push({ tool: nome, input, esito: out.slice(0, 400), ok: !/^(ERRORE|FALLITO|Errore)/.test(out) });
          risultati.push({ type: "tool_result", tool_use_id: String(u.id), content: out.slice(0, 12000) });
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

  if (!risposta) risposta = azioni.length ? `${azioni.filter((a) => a.ok).length} azioni eseguite.` : "Non ho niente da aggiungere.";
  return NextResponse.json({ ok: true, risposta, azioni, tokens, strumenti: disponibili.map((t) => t.name) });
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
