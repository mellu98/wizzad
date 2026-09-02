import "server-only";
import { montaContesto, dichiaraBuchi, PERCORSI as PERCORSI_BIBBIA } from "@/lib/studio/contesto-bibbia";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { costEur } from "@/lib/hermes-run";
import { chiamaClaude } from "@/lib/claude";
import { modelForTier } from "@/lib/agents";
import type { ToolSpec } from "@/lib/tools/registry";
import { brandAttivo } from "@/lib/brand";
import { istruzioneLingua } from "@/lib/lingue";
import { dottrinaPer } from "@/lib/tools/dottrina";
import { linguaBrand } from "@/lib/lingua-attiva";


type Block = { type?: string; id?: string; name?: string; text?: string; input?: Record<string, unknown> };

// Tool custom disponibile ai tool di analisi: legge i numeri REALI dalle view.
const METRICHE_TOOL = {
  name: "leggi_metriche",
  description: "Legge le metriche reali del brand dalle view Supabase (P&L mensile, tasso di incasso COD, freschezza fonti). Usalo PRIMA di trarre conclusioni numeriche.",
  input_schema: { type: "object", properties: {}, required: [] },
};

async function leggiMetriche(sb: ReturnType<typeof getServerSupabase>, BRAND: string): Promise<string> {
  const [monthly, cod, fresh] = await Promise.all([
    sb.from("v_monthly_pnl").select("*").eq("brand", BRAND).order("month", { ascending: false }).limit(4),
    sb.from("v_cod_collection_rate").select("*").eq("brand", BRAND).maybeSingle(),
    sb.from("v_source_freshness").select("source, is_stale, last_success_at").eq("brand", BRAND),
  ]);
  const rows = (monthly.data as Record<string, unknown>[] | null) ?? [];
  const pnl = rows.length
    ? rows.map((r) => `${r.month}: ricavi ${r.revenue}€, profitto ${r.net_profit ?? r.profit}€`).join(" | ")
    : "nessun dato P&L disponibile nelle view";
  const codTxt = cod.data ? `COD collection: ${JSON.stringify(cod.data)}` : "COD non disponibile";
  const freshRows = (fresh.data as { source: string; is_stale: boolean | null }[] | null) ?? [];
  const freshTxt = freshRows.length ? freshRows.map((f) => `${f.source}:${f.is_stale ? "stantio" : "fresco"}`).join(", ") : "n/d";
  return `P&L (view v_monthly_pnl) → ${pnl}\n(view v_cod_collection_rate) → ${codTxt}\nFonti → ${freshTxt}`;
}

// Interpola {{campo}} nel template del brief con i valori compilati dal CEO.
function buildPrompt(spec: ToolSpec, values: Record<string, string>): string {
  return spec.promptTemplate.replace(/\{\{(\w+)\}\}/g, (_m, key: string) => {
    const v = (values[key] ?? "").trim();
    return v || "(non specificato)";
  });
}

// Contesto brand dalla Bibbia: dà al tool il tono, il prodotto e l'avatar reali
// invece di farglieli inventare.
async function brandContext(sb: ReturnType<typeof getServerSupabase>, BRAND: string): Promise<string> {
  // La definizione di «contesto brand» e' UNA, in `contesto-bibbia.ts`.
  // L'elenco di gruppi che stava qui escludeva i dati canonici (gruppo 06) e
  // la strategia (04): un tool che scrive copy non vedeva ne' i numeri veri
  // ne' l'angolo del brand.
  const { data } = await sb
    .from("bibbia_sections")
    .select("path, content")
    .eq("brand", BRAND)
    .in("path", PERCORSI_BIBBIA);
  const c = montaContesto((data as { path: string; content: string | null }[] | null) ?? [],
    { budget: 9000, perSezione: 2500 });
  if (c.usate.length === 0) return "";
  const buchi = dichiaraBuchi(c);
  return `\n\n## CONTESTO BRAND (dalla Bibbia — usalo come verità, non inventare dati diversi)\n${c.testo}`
    + (buchi ? `\n\n${buchi}` : "");
}

export type ToolRunResult = {
  ok: boolean;
  runId: number | null;
  output?: string;
  error?: string;
  model?: string;
  usedWeb?: boolean;
  costEur?: number;
};

export async function runTool(spec: ToolSpec, values: Record<string, string>, clientRef?: string): Promise<ToolRunResult> {
  const BRAND = await brandAttivo();
  const sb = getServerSupabase();

  const insert = await sb
    .from("tool_runs")
    .insert({ brand: BRAND, category: spec.category, tool_id: spec.id, tool_name: spec.name, input: values, status: "running", client_ref: clientRef ?? null })
    .select("id")
    .single();
  const runId = (insert.data as { id: number } | null)?.id ?? null;

  const fail = async (error: string): Promise<ToolRunResult> => {
    if (runId) await sb.from("tool_runs").update({ status: "error", error, finished_at: new Date().toISOString() }).eq("id", runId);
    return { ok: false, runId, error };
  };

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return fail("API key Anthropic mancante: configurala in Integrazioni → Claude AI.");

  const model = modelForTier(spec.tier, config.model || "");
  const wantsMetrics = spec.category === "numeri";
  const tools: unknown[] = [];
  if (spec.useWeb) {
    tools.push({ type: "web_search_20260209", name: "web_search", max_uses: 5 });
    tools.push({ type: "web_fetch_20260209", name: "web_fetch", max_uses: 5 });
  }
  if (wantsMetrics) tools.push(METRICHE_TOOL);

  // La dottrina si COSTRUISCE dal modulo puro che la definisce, invece di
  // stare ricopiata nel testo del tool: se domani cambia una soglia, il prompt
  // che la chiede cambia con lei e non resta a chiedere una cosa diversa da
  // quella che il controllore verifica.
  const system = spec.system + dottrinaPer(spec.dottrina) + (spec.useBrand ? await brandContext(sb, BRAND) : "") +
    "\n\n" + istruzioneLingua(await linguaBrand(BRAND)) +
    "\n\nConsegna SOLO il materiale richiesto in markdown pulito, pronto da usare: " +
    "niente preamboli tipo 'ecco il tuo script', niente meta-commenti sul lavoro svolto.";
  const userMsg = buildPrompt(spec, values);

  const messages: { role: string; content: unknown }[] = [{ role: "user", content: userMsg }];
  let inTok = 0;
  let outTok = 0;
  let usedWeb = false;
  let text = "";

  // Loop agentico: massimo 4 giri (web/metriche → risposta finale).
  for (let i = 0; i < 5; i += 1) {
    let json: { error?: { message?: string }; content?: Block[]; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } };
    try {
      json = await chiamaClaude<typeof json>({
        fonte: `tool:${spec.id}`, ref: runId, brand: BRAND, apiKey: secrets.api_key,
        uscita: { pubblico: await linguaBrand(BRAND) },
        body: {
          model,
          max_tokens: 6000,
          system,
          ...(tools.length ? { tools } : {}),
          messages,
        },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return fail(msg);
    }
    if (json.error) return fail(json.error.message ?? "Errore API Claude");

    inTok += json.usage?.input_tokens ?? 0;
    outTok += json.usage?.output_tokens ?? 0;

    const content = json.content ?? [];
    if (content.some((b) => b.type === "web_search_tool_result" || b.type === "web_fetch_tool_result" || b.type === "server_tool_use")) usedWeb = true;
    text = content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim();

    // Esegue i tool client-side richiesti (leggi_metriche) e continua il giro.
    const calls = content.filter(
      (b): b is Block & { id: string; name: string } => b.type === "tool_use" && typeof b.id === "string" && typeof b.name === "string"
    );
    if (calls.length === 0 || json.stop_reason !== "tool_use") break;

    const results = [];
    for (const call of calls) {
      const out = call.name === "leggi_metriche" ? await leggiMetriche(sb, BRAND) : `Tool ${call.name} non disponibile.`;
      results.push({ type: "tool_result", tool_use_id: call.id, content: out });
    }
    messages.push({ role: "assistant", content });
    messages.push({ role: "user", content: results });
  }

  if (!text) return fail("Il modello non ha prodotto output. Riprova.");

  const cost = costEur(model, inTok, outTok);
  if (runId) {
    await sb.from("tool_runs").update({
      status: "done",
      output: text,
      model,
      input_tokens: inTok,
      output_tokens: outTok,
      cost_eur: cost,
      used_web: usedWeb,
      finished_at: new Date().toISOString(),
    }).eq("id", runId);
  }

  return { ok: true, runId, output: text, model, usedWeb, costEur: cost };
}
