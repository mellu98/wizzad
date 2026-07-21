import { getServerSupabase } from "@/lib/supabase";

type SB = ReturnType<typeof getServerSupabase>;

// Il model_tier dell'agente informa quale modello usare. Default prudente:
// il modello configurato (sonnet-5). Solo "fast" scende su haiku.
export function modelForTier(tier: string | null | undefined, configModel: string): string {
  const base = configModel || "claude-sonnet-5";
  if (tier === "fast") return "claude-haiku-4-5";
  return base;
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
  maxTokens?: number;
}): Promise<ToolResult> {
  type Block = { type?: string; name?: string; input?: Record<string, unknown> };
  let json: { error?: { message?: string }; content?: Block[]; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } };
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": args.apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: args.model,
        max_tokens: args.maxTokens ?? 4000,
        system: args.system,
        tools: [args.tool],
        tool_choice: { type: "tool", name: args.tool.name },
        messages: [{ role: "user", content: args.userMsg }],
      }),
    });
    json = await res.json();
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
