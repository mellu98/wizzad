import { getServerSupabase } from "@/lib/supabase";

// Costo stimato in € da token. Prezzi per 1M token (sonnet-5 intro fino
// 31/08/2026: $2 in / $10 out); cambio USD→EUR approssimato.
const USD_EUR = 0.92;
const PRICES: Record<string, { in: number; out: number }> = {
  "claude-sonnet-5": { in: 2, out: 10 },
  "claude-opus-4-8": { in: 5, out: 25 },
  "claude-opus-5": { in: 5, out: 25 },
  "claude-fable-5": { in: 10, out: 50 },
  "claude-haiku-4-5": { in: 1, out: 5 },
};
export function costEur(model: string, inTok: number, outTok: number): number {
  const p = PRICES[model] ?? PRICES["claude-sonnet-5"];
  const usd = (inTok / 1e6) * p.in + (outTok / 1e6) * p.out;
  return Math.round(usd * USD_EUR * 100000) / 100000;
}

type SB = ReturnType<typeof getServerSupabase>;

// Crea un task (board + playground) per un'azione autonoma di Hermes.
export async function createTask(
  sb: SB,
  args: { brand: string; title: string; brief: string; agent?: string; skill?: string; status?: string; priority?: number }
): Promise<number | null> {
  const planRes = await sb.from("hermes_plans").select("id").eq("brand", args.brand).eq("status", "active").limit(1).maybeSingle();
  const { data } = await sb.from("hermes_tasks").insert({
    brand: args.brand,
    plan_id: (planRes.data as { id: number } | null)?.id ?? null,
    title: args.title,
    brief: args.brief,
    agent: args.agent ?? "orchestratore",
    skill: args.skill ?? null,
    status: args.status ?? "in_progress",
    priority: args.priority ?? 2,
  }).select("id").single();
  return (data as { id: number } | null)?.id ?? null;
}

// Apre un record di esecuzione (telemetria).
export async function startRun(
  sb: SB,
  args: { brand: string; task_id: number | null; kind: string; route: string; model: string; input_summary?: string; ref?: unknown }
): Promise<number | null> {
  // registra con quale chiave Claude viene pagata questa run (spesa per chiave)
  let credential: string | null = null;
  try {
    const { data } = await sb.from("claude_keys").select("name")
      .eq("brand", args.brand).eq("is_active", true).maybeSingle();
    credential = (data as { name: string } | null)?.name ?? null;
  } catch { /* colonna/tabella assente: ignora */ }
  const { data } = await sb.from("hermes_runs").insert({
    brand: args.brand,
    task_id: args.task_id,
    kind: args.kind,
    route: args.route,
    model: args.model,
    status: "running",
    input_summary: args.input_summary ?? null,
    ref: args.ref ?? null,
    credential,
  }).select("id").single();
  return (data as { id: number } | null)?.id ?? null;
}

// Chiude un record: success o error, con token/costo/output/errore.
export async function finishRun(
  sb: SB,
  runId: number | null,
  patch: {
    status: "success" | "error";
    model?: string;
    input_tokens?: number | null;
    output_tokens?: number | null;
    output_summary?: string | null;
    error?: string | null;
  }
): Promise<void> {
  if (!runId) return;
  const inTok = patch.input_tokens ?? 0;
  const outTok = patch.output_tokens ?? 0;
  const upd: Record<string, unknown> = {
    status: patch.status,
    input_tokens: patch.input_tokens ?? null,
    output_tokens: patch.output_tokens ?? null,
    total_tokens: patch.input_tokens != null || patch.output_tokens != null ? inTok + outTok : null,
    cost_eur: patch.model && (inTok || outTok) ? costEur(patch.model, inTok, outTok) : null,
    output_summary: patch.output_summary ?? null,
    error: patch.error ?? null,
    finished_at: new Date().toISOString(),
  };
  // registra il modello effettivo (utile per debug/telemetria, anche in errore)
  if (patch.model) upd.model = patch.model;
  await sb.from("hermes_runs").update(upd).eq("id", runId);
}

export async function setTaskStatus(sb: SB, taskId: number | null, status: string): Promise<void> {
  if (!taskId) return;
  const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  if (status === "done") patch.done_at = new Date().toISOString();
  await sb.from("hermes_tasks").update(patch).eq("id", taskId);
}
