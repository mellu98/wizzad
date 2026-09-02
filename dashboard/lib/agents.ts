import { getServerSupabase } from "@/lib/supabase";
import { chiamaClaude } from "@/lib/claude";
import type { Uscita } from "@/lib/lingua-uscita";

type SB = ReturnType<typeof getServerSupabase>;

// Ottimizzazione costi: il tier del task/agente sceglie il modello migliore
// per complessità. fast=haiku (economico), balanced=sonnet, reasoning=opus
// (complesso), vision=sonnet. Sconosciuto → modello attivo configurato.
export function modelForTier(tier: string | null | undefined, configModel: string): string {
  switch ((tier ?? "").toLowerCase()) {
    case "fast": return "claude-haiku-4-5";
    case "balanced": return "claude-sonnet-5";
    case "reasoning": return "claude-opus-4-8";
    case "vision": return "claude-sonnet-5";
    default: return configModel || "claude-sonnet-5";
  }
}

export type ToolDef = {
  name: string;
  description: string;
  input_schema: { type: "object"; properties: Record<string, unknown>; required: string[] };
};

export type ToolResult = {
  ok: boolean;
  input?: Record<string, unknown>;
  inTok: number;
  outTok: number;
  error?: string;
  stopReason?: string;
};

// Chiamata Claude con tool-use FORZATO: l'oggetto strutturato è garantito,
// niente parsing di JSON estratto dal testo. Usato da tutta l'officina agenti.
export async function callTool(args: {
  apiKey: string;
  model: string;
  system: string;
  userMsg: string;
  tool: ToolDef;
  /** voce del registro spesa (ai_usage): chi sta pagando questa chiamata */
  fonte?: string;
  ref?: string | number | null;
  brand?: string;
  maxTokens?: number;
  /**
   * Immagini da far guardare al modello, per URL.
   *
   * Serve a leggere un'ad che esiste già: la sua struttura non sta nel
   * transcript, sta nel modo in cui è composta. Descriverla a parole al posto
   * suo significa decidere noi cosa conta, che è esattamente quello che non
   * vogliamo quando partiamo da un'ad che funziona.
   */
  immagini?: string[];
  /** in che lingua esce la risposta (vedi lib/lingua-uscita.ts): italiano se non dichiarato */
  uscita?: Uscita;
}): Promise<ToolResult> {
  type Block = { type?: string; name?: string; input?: Record<string, unknown> };
  let json: { error?: { message?: string }; content?: Block[]; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: args.fonte ?? `tool:${args.tool.name}`, ref: args.ref, brand: args.brand, apiKey: args.apiKey,
      uscita: args.uscita,
      body: {
        model: args.model,
        max_tokens: args.maxTokens ?? 4000,
        system: args.system,
        tools: [args.tool],
        tool_choice: { type: "tool", name: args.tool.name },
        messages: [{
          role: "user",
          content: args.immagini?.length
            ? [
                ...args.immagini.slice(0, 8).map((url) => ({ type: "image", source: { type: "url", url } })),
                { type: "text", text: args.userMsg },
              ]
            : args.userMsg,
        }],
      },
    });
  } catch (e) {
    return { ok: false, inTok: 0, outTok: 0, error: e instanceof Error ? e.message : String(e) };
  }
  const inTok = json.usage?.input_tokens ?? 0;
  const outTok = json.usage?.output_tokens ?? 0;
  if (json.error) return { ok: false, inTok, outTok, error: json.error.message ?? "Errore API Claude" };
  const block = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === args.tool.name);
  if (!block?.input || typeof block.input !== "object") {
    const err = json.stop_reason === "max_tokens"
      ? "Risposta troncata (contenuto troppo lungo)."
      : "Il modello non ha prodotto l'output strutturato richiesto.";
    return { ok: false, inTok, outTok, error: err, stopReason: json.stop_reason };
  }
  return { ok: true, input: block.input, inTok, outTok, stopReason: json.stop_reason };
}

export type AgentCallResult = {
  ok: boolean;
  input?: Record<string, unknown>;   // input del tool di consegna
  text?: string;                     // fallback testuale
  usedWeb?: boolean;
  toolsUsed?: string[];              // strumenti-azione eseguiti (es. deposita_proposta_bibbia)
  inTok: number;
  outTok: number;
  error?: string;
};

type Block = { type?: string; id?: string; name?: string; text?: string; input?: Record<string, unknown> };

// Chiamata agentica con accesso a internet + STRUMENTI-AZIONE.
// Offre: web_search/web_fetch (server, eseguiti da Anthropic), gli strumenti
// custom (eseguiti in-process via execTool: leggere metriche, depositare
// proposte…) e il tool di consegna. Gestisce il loop tool_use e pause_turn.
export async function callAgentWeb(args: {
  apiKey: string; model: string; system: string; userMsg: string;
  deliver: ToolDef; maxTokens?: number; allowWeb?: boolean;
  customTools?: ToolDef[]; execTool?: (name: string, input: Record<string, unknown>) => Promise<string>;
  retryCount?: number;
  /** voce del registro spesa (ai_usage): chi sta pagando questa chiamata */
  fonte?: string;
  ref?: string | number | null;
  brand?: string;
}): Promise<AgentCallResult> {
  const webTools = args.allowWeb === false ? [] : [
    { type: "web_search_20260209", name: "web_search", max_uses: 3 },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: 3 },
  ];
  const custom = args.customTools ?? [];
  const customNames = new Set(custom.map((t) => t.name));
  const tools = [...webTools, ...custom, args.deliver];
  const messages: { role: string; content: unknown }[] = [{ role: "user", content: args.userMsg }];
  let inTok = 0, outTok = 0, usedWeb = false;
  let currentModel = args.model;
  const toolsUsed: string[] = [];

  for (let i = 0; i < 8; i++) {
    let json: { error?: { message?: string }; content?: Block[]; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } };
    try {
      json = await chiamaClaude<typeof json>({
        fonte: args.fonte ?? `agente:${args.deliver.name}`, ref: args.ref, brand: args.brand, apiKey: args.apiKey,
        body: { model: currentModel, max_tokens: args.maxTokens ?? 4000, system: args.system, tools, tool_choice: { type: "auto" }, messages },
      });
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      return { ok: false, inTok, outTok, error };
    }
    inTok += json.usage?.input_tokens ?? 0;
    outTok += json.usage?.output_tokens ?? 0;
    const usedTokens = inTok + outTok;
    // Rete di sicurezza contro i loop, non un freno al lavoro: alzata molto
    // perche' una ricerca vera consuma piu' di un task breve.
    if (usedTokens >= 500_000) {
      return { ok: false, inTok, outTok, error: "TOKEN_BUDGET_EXCEEDED: superati 500.000 token in una sola run (quasi certamente un loop).", toolsUsed };
    }

    if (json.error) {
      if (webTools.length && (args.retryCount ?? 0) < 2 && /tool|web_search|web_fetch|not.*support|unknown/i.test(json.error.message ?? "")) {
        // Retry controllato: massimo due, senza web ma con strumenti custom.
        const retry = await callAgentWeb({ ...args, allowWeb: false, retryCount: (args.retryCount ?? 0) + 1 });
        return { ...retry, inTok: inTok + retry.inTok, outTok: outTok + retry.outTok };
      }
      return { ok: false, inTok, outTok, error: json.error.message ?? "Errore API Claude" };
    }
    const content = json.content ?? [];
    if (content.some((b) => b.type === "web_search_tool_result" || b.type === "web_fetch_tool_result" || b.type === "server_tool_use")) usedWeb = true;

    const deliver = content.find((b) => b.type === "tool_use" && b.name === args.deliver.name);
    if (deliver?.input) return { ok: true, input: deliver.input, inTok, outTok, usedWeb, toolsUsed };

    // strumenti custom richiesti dal modello → eseguili e restituisci i risultati
    const calls = content.filter((b) => b.type === "tool_use" && b.name && customNames.has(b.name));
    if (calls.length && args.execTool) {
      const results = [];
      for (const c of calls) {
        const out = await args.execTool(c.name as string, (c.input ?? {}) as Record<string, unknown>);
        toolsUsed.push(c.name as string);
        results.push({ type: "tool_result", tool_use_id: c.id, content: out });
      }
      messages.push({ role: "assistant", content });
      messages.push({ role: "user", content: results });
      continue;
    }

    if (json.stop_reason === "pause_turn" || json.stop_reason === "tool_use") {
      messages.push({ role: "assistant", content });
      continue; // tool server già eseguiti: continua il turno
    }
    const text = content.map((b) => (typeof b.text === "string" ? b.text : "")).join("").trim();
    if (text) return { ok: true, text, inTok, outTok, usedWeb, toolsUsed };
    if (json.stop_reason === "max_tokens") return { ok: false, inTok, outTok, error: "Risposta troncata (troppo lunga)." };
    return { ok: false, inTok, outTok, error: "Nessuna consegna prodotta." };
  }
  return { ok: false, inTok, outTok, error: "Ciclo agentico non concluso.", toolsUsed };
}

// Normalizza un id agente: slug minuscolo, trattini, senza accenti.
export function slugAgentId(s: string): string {
  return (s || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 48) || "agente";
}

export type AgentRow = {
  id: string; display_name: string; role: string; area: string; mission: string;
  status: string; enabled: boolean; autonomy: number; approval_policy: string;
  model_tier: string; max_cost_eur: number; capabilities: unknown; skills: unknown;
  priority: number; version: number; created_by: string; instructions: string; feedback_summary: string | null;
};

// Snapshot delle istruzioni correnti (per rollback e storico training).
export async function snapshotAgentVersion(sb: SB, agent: { id: string; version: number; instructions: string; created_by?: string }, note: string): Promise<void> {
  await sb.from("agent_registry_versions").insert({
    agent_id: agent.id, version: agent.version, instructions: agent.instructions,
    note, created_by: agent.created_by ?? "hermes",
  });
}
