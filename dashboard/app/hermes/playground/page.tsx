import Sidebar from "@/components/Sidebar";
import LiveRefresh from "@/components/LiveRefresh";
import PlaygroundCanvas from "@/components/PlaygroundCanvas";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

// Lavagna full-screen: il canvas e' fixed su tutto il viewport e passa SOTTO
// la nav (sidebar sopra con z-index). Pan, zoom e drag dei nodi nel client.
export default async function PlaygroundPage() {
  const supabase = getServerSupabase();
  let error: string | null = null;

  const [tasksRes, regRes, bibbiaRes, freshRes, runsRes] = await Promise.all([
    supabase.from("hermes_tasks").select("id, title, status, agent, output, how").eq("brand", BRAND).is("archived_at", null).in("status", ["in_progress", "review", "todo", "done"]).order("updated_at", { ascending: false }).limit(12),
    supabase.from("agent_registry").select("id, display_name, active").order("priority"),
    supabase.from("bibbia_sections").select("content").eq("brand", BRAND),
    supabase.from("v_source_freshness").select("source, last_success_at, is_stale"),
    supabase.from("agent_runs").select("agent, status").eq("status", "running"),
  ]);
  if (tasksRes.error) error = tasksRes.error.message;

  const tasks = ((tasksRes.data as { id: number; title: string; status: string; agent: string | null; output: string | null; how: string | null }[]) ?? []);

  // telemetria dei run per i task visibili -> stats nel popup del "+"
  type Run = { id: number; task_id: number | null; kind: string; route: string | null; model: string | null; status: string; input_tokens: number | null; output_tokens: number | null; total_tokens: number | null; cost_eur: number | null; error: string | null; output_summary: string | null; started_at: string };
  const taskIds = tasks.map((t) => t.id);
  let runs: Run[] = [];
  if (taskIds.length) {
    const rr = await supabase.from("hermes_runs").select("id, task_id, kind, route, model, status, input_tokens, output_tokens, total_tokens, cost_eur, error, output_summary, started_at").in("task_id", taskIds).order("started_at", { ascending: false });
    runs = (rr.data as Run[]) ?? [];
  }
  const taskStats: Record<number, { title: string; status: string; agent: string | null; runs: Run[]; tokens: number; cost: number; output: string | null; how: string | null }> = {};
  for (const t of tasks) {
    const rs = runs.filter((r) => r.task_id === t.id);
    taskStats[t.id] = {
      title: t.title, status: t.status, agent: t.agent, runs: rs,
      tokens: rs.reduce((a, r) => a + Number(r.total_tokens ?? 0), 0),
      cost: rs.reduce((a, r) => a + Number(r.cost_eur ?? 0), 0),
      output: t.output, how: t.how,
    };
  }
  const activeAgents = new Set([
    ...tasks.filter((t) => t.status === "in_progress" && t.agent).map((t) => t.agent as string),
    ...(((runsRes.data as { agent: string }[]) ?? []).map((r) => r.agent)),
  ]);
  const allReg = ((regRes.data as { id: string; display_name: string; active: boolean }[]) ?? []);
  // agenti da mostrare: i primi 7 + quelli assegnati a un task visibile (così il
  // collegamento task→agente è sempre disegnabile, anche per agenti nuovi).
  const assignedIds = new Set(tasks.map((t) => t.agent).filter(Boolean) as string[]);
  const shown = new Map<string, { id: string; display_name: string; active: boolean }>();
  allReg.slice(0, 7).forEach((a) => shown.set(a.id, a));
  allReg.filter((a) => assignedIds.has(a.id)).forEach((a) => shown.set(a.id, a));
  const registry = [...shown.values()];
  const bibbia = ((bibbiaRes.data as { content: string }[]) ?? []);
  const bibbiaFilled = bibbia.filter((s) => s.content.trim().length > 0).length;
  const fresh = ((freshRes.data as { source: string; is_stale: boolean | null }[]) ?? []);
  const freshBy = (s: string) => fresh.find((f) => f.source === s);

  const anyInProgress = tasks.some((t) => t.status === "in_progress");
  const sources = [
    { id: "bibbia", label: "Bibbia ONYX", detail: `${bibbiaFilled}/${bibbia.length} sezioni compilate`, active: anyInProgress },
    { id: "metriche", label: "Metriche Supabase", detail: "P&L · CPD coorti · freshness", active: anyInProgress },
    { id: "widrop", label: "WiDrop", detail: freshBy("widrop") ? (freshBy("widrop")!.is_stale ? "stantio" : "fresco") : "nessuna run", active: !!freshBy("widrop") && !freshBy("widrop")!.is_stale },
    { id: "meta", label: "Meta Ads", detail: freshBy("meta") ? (freshBy("meta")!.is_stale ? "stantio" : "fresco") : "nessuna run loggata", active: false },
    { id: "skills", label: "Skills (SOP)", detail: "7 procedure condivise", active: anyInProgress },
  ];
  const agents = registry.map((a) => ({ id: a.id, label: a.display_name, active: activeAgents.has(a.id) }));

  return (
    <div>
      {/* canvas full-screen SOTTO la nav */}
      {error ? (
        <main className="main" style={{ position: "fixed", inset: 0, zIndex: 1, padding: 80 }}>
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        </main>
      ) : (
        <PlaygroundCanvas sources={sources} agents={agents} tasks={tasks.map((t) => ({ id: t.id, label: t.title, status: t.status, agent: t.agent }))} taskStats={taskStats} />
      )}

      {/* nav sopra il canvas */}
      <div style={{ position: "relative", zIndex: 40, width: "fit-content" }}>
        <Sidebar active="Playground" />
      </div>

      {/* overlay info in alto */}
      <div style={{
        position: "fixed", top: 14, right: 18, zIndex: 30, display: "flex", gap: 12, alignItems: "center",
        background: "color-mix(in srgb, var(--bg-deep, #0d1017) 82%, transparent)",
        border: "1px solid var(--border)", borderRadius: 12, padding: "8px 14px", fontSize: 12.5,
      }}>
        <span style={{ color: "var(--ink-muted)" }}>Hermes / <strong style={{ color: "var(--ink)" }}>Playground</strong></span>
        <span style={{ color: "var(--ink-muted)" }}>trascina i nodi · rotella per zoom · drag sfondo per muoverti</span>
        <LiveRefresh intervalMs={15000} />
      </div>
    </div>
  );
}
