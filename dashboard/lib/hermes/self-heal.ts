import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Chiude le run "fantasma" rimaste `running` oltre il time-box (crash di funzione,
// timeout non registrato, run orfane). Copre ENTRAMBI i log di esecuzione:
// - `hermes_runs`  → telemetria LLM (chat, orchestrate, agenti) per-credenziale
// - `agent_runs`   → esecuzione agente sul task (mostrata nel Playground)
// Va chiamata sui path di lettura (dock/live/playground) così la UI si auto-pulisce,
// non solo quando gira l'orchestratore.
const STALE_MINUTES = 15;

export async function closeStaleRuns(
  supabase: SupabaseClient,
  minutes: number = STALE_MINUTES,
): Promise<{ hermes_runs: number; agent_runs: number }> {
  const cutoff = new Date(Date.now() - minutes * 60 * 1000).toISOString();
  const now = new Date().toISOString();
  const reason = `Run orfana: rimasta running oltre il time-box (${minutes}m), chiusa dal sistema (self-heal).`;

  const [h, a] = await Promise.all([
    supabase
      .from("hermes_runs")
      .update({ status: "error", error: reason, finished_at: now })
      .eq("status", "running")
      .lt("started_at", cutoff)
      .select("id"),
    supabase
      .from("agent_runs")
      .update({ status: "error", error: reason, finished_at: now })
      .eq("status", "running")
      .lt("started_at", cutoff)
      .select("id"),
  ]);

  return { hermes_runs: h.data?.length ?? 0, agent_runs: a.data?.length ?? 0 };
}
