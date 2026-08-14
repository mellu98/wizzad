import Sidebar from "@/components/Sidebar";
import LiveRefresh from "@/components/LiveRefresh";
import PlaygroundShell from "@/components/PlaygroundShell";
import type { AgentExecution, AgentStep, TraceRun, TraceTask } from "@/components/PlaygroundControlRoom";
import { getServerSupabase } from "@/lib/supabase";
import { closeStaleRuns } from "@/lib/hermes/self-heal";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

type TaskRow = {
  id: number; plan_id: number | null; title: string; brief: string | null; status: string;
  agent: string | null; assigned_agent_id: string | null; area: string | null;
  depends_on: number[] | null; metadata: Record<string, unknown> | null;
  output: string | null; how: string | null; updated_at: string;
};
type AgentRow = { id: string; display_name: string; role: string; area: string; status: string; enabled: boolean; parent_agent_id: string | null };
type PlanRow = { id: number; name: string };
type RunRow = TraceRun & { task_id: number | null };

export default async function PlaygroundPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  // Auto-chiudi eventuali run orfane prima di mostrare lo stato, così il Playground
  // non visualizza agenti "al lavoro" fantasma rimasti da un crash/timeout.
  await closeStaleRuns(supabase);
  const [tasksRes, regRes, plansRes, bibbiaRes, freshRes, executionsRes] = await Promise.all([
    supabase.from("hermes_tasks")
      .select("id, plan_id, title, brief, status, agent, assigned_agent_id, area, depends_on, metadata, output, how, updated_at")
      .eq("brand", BRAND).is("archived_at", null)
      .in("status", ["in_progress", "blocked", "review", "todo", "done"])
      .order("updated_at", { ascending: false }).limit(20),
    supabase.from("agent_registry").select("id, display_name, role, area, status, enabled, parent_agent_id").order("priority"),
    supabase.from("hermes_plans").select("id, name").eq("brand", BRAND),
    supabase.from("bibbia_sections").select("content").eq("brand", BRAND),
    supabase.from("v_source_freshness").select("source, last_success_at, is_stale").eq("brand", BRAND),
    supabase.from("agent_runs").select("id, task_id, agent, status, summary, error, started_at, finished_at").eq("brand", BRAND).order("started_at", { ascending: false }).limit(12),
  ]);

  const error = tasksRes.error?.message ?? regRes.error?.message ?? plansRes.error?.message ?? null;
  const tasks = (tasksRes.data as TaskRow[] | null) ?? [];
  const registry = (regRes.data as AgentRow[] | null) ?? [];
  const plans = (plansRes.data as PlanRow[] | null) ?? [];
  const planById = new Map(plans.map((plan) => [plan.id, plan.name]));
  const agentById = new Map(registry.map((agent) => [agent.id, agent]));
  const taskIds = tasks.map((task) => task.id);

  let runs: RunRow[] = [];
  if (taskIds.length > 0) {
    const runsRes = await supabase.from("hermes_runs")
      .select("id, task_id, kind, route, model, status, input_summary, output_summary, error, input_tokens, output_tokens, total_tokens, cost_eur, started_at, finished_at").eq("brand", BRAND)
      .in("task_id", taskIds).order("started_at", { ascending: false });
    runs = (runsRes.data as RunRow[] | null) ?? [];
  }

  const executionsBase = (executionsRes.data as Omit<AgentExecution, "steps">[] | null) ?? [];
  const executionIds = executionsBase.map((execution) => execution.id);
  let steps: (AgentStep & { run_id: number })[] = [];
  if (executionIds.length > 0) {
    const stepsRes = await supabase.from("agent_run_steps")
      .select("id, run_id, step, area, status, detail, started_at, finished_at")
      .in("run_id", executionIds).order("id");
    steps = (stepsRes.data as (AgentStep & { run_id: number })[] | null) ?? [];
  }
  const agentExecutions: AgentExecution[] = executionsBase.map((execution) => ({
    ...execution,
    steps: steps.filter((step) => step.run_id === execution.id),
  }));

  const traces: TraceTask[] = tasks.map((task) => {
    const agentId = task.assigned_agent_id ?? task.agent;
    const agent = agentId ? agentById.get(agentId) : null;
    return {
      id: task.id,
      title: task.title,
      brief: task.brief,
      status: task.status,
      area: task.area,
      plan_name: task.plan_id ? planById.get(task.plan_id) ?? `Piano #${task.plan_id}` : null,
      depends_on: Array.isArray(task.depends_on) ? task.depends_on : [],
      flow_kind: typeof task.metadata?.kind === "string" ? task.metadata.kind : null,
      delegation_chain: Array.isArray(task.metadata?.delegation_chain)
        ? (task.metadata.delegation_chain as unknown[]).map(String)
        : [],
      subtasks: tasks
        .filter((t) => t.metadata?.subtask_of === task.id)
        .map((t) => ({
          id: t.id, title: t.title, status: t.status,
          agent: t.assigned_agent_id ?? t.agent,
          is_final: t.metadata?.is_final === true,
        })),
      agent_id: agentId,
      agent_name: agent?.display_name ?? null,
      agent_role: agent?.role ?? null,
      output: task.output,
      updated_at: task.updated_at,
      runs: runs.filter((run) => run.task_id === task.id),
    };
  });

  const taskStats: Record<number, {
    title: string; status: string; agent: string | null; runs: RunRow[]; tokens: number;
    cost: number; output: string | null; how: string | null;
  }> = {};
  for (const task of tasks) {
    const taskRuns = runs.filter((run) => run.task_id === task.id);
    taskStats[task.id] = {
      title: task.title,
      status: task.status,
      agent: task.assigned_agent_id ?? task.agent,
      runs: taskRuns,
      tokens: taskRuns.reduce((sum, run) => sum + Number(run.total_tokens ?? 0), 0),
      cost: taskRuns.reduce((sum, run) => sum + Number(run.cost_eur ?? 0), 0),
      output: task.output,
      how: task.how,
    };
  }

  const activeAgents = new Set([
    ...tasks.filter((task) => task.status === "in_progress").map((task) => task.assigned_agent_id ?? task.agent).filter(Boolean) as string[],
    ...agentExecutions.filter((run) => run.status === "running").map((run) => run.agent),
  ]);
  const assignedIds = new Set(tasks.map((task) => task.assigned_agent_id ?? task.agent).filter(Boolean) as string[]);
  const shown = new Map<string, AgentRow>();
  registry.filter((agent) => agent.enabled).slice(0, 7).forEach((agent) => shown.set(agent.id, agent));
  registry.filter((agent) => assignedIds.has(agent.id)).forEach((agent) => shown.set(agent.id, agent));

  const bibbia = (bibbiaRes.data as { content: string }[] | null) ?? [];
  const bibbiaFilled = bibbia.filter((section) => section.content.trim().length > 0).length;
  const fresh = (freshRes.data as { source: string; is_stale: boolean | null }[] | null) ?? [];
  const freshBy = (source: string) => fresh.find((item) => item.source === source);
  const anyInProgress = tasks.some((task) => task.status === "in_progress");
  const sources = [
    { id: "bibbia", label: "Bibbia ONYX", detail: `${bibbiaFilled}/${bibbia.length} sezioni compilate`, active: anyInProgress },
    { id: "metriche", label: "Metriche Supabase", detail: "P&L · CPD coorti · freshness", active: anyInProgress },
    { id: "widrop", label: "WiDrop", detail: freshBy("widrop") ? (freshBy("widrop")!.is_stale ? "stantio" : "fresco") : "nessuna run", active: Boolean(freshBy("widrop")) && !freshBy("widrop")!.is_stale },
    { id: "meta", label: "Meta Ads", detail: freshBy("meta") ? (freshBy("meta")!.is_stale ? "stantio" : "fresco") : "nessuna run loggata", active: false },
    { id: "skills", label: "Skills (SOP)", detail: "procedure condivise", active: anyInProgress },
  ];
  // Ogni manager porta con se' la propria squadra e il lavoro dei suoi
  // specialisti: cliccandolo si apre il suo spazio di lavoro sulla lavagna.
  const taskOf = (agentId: string) =>
    tasks
      .filter((t) => (t.assigned_agent_id ?? t.agent) === agentId)
      .map((t) => ({ id: t.id, label: t.title, status: t.status }));

  const agents = [...shown.values()].map((agent) => {
    const team = registry
      .filter((a) => a.parent_agent_id === agent.id && a.enabled)
      .map((a) => ({
        id: a.id,
        label: a.display_name,
        role: a.role,
        active: activeAgents.has(a.id),
        tasks: taskOf(a.id),
      }));
    return {
      id: agent.id,
      label: agent.display_name,
      active: activeAgents.has(agent.id),
      isManager: team.length > 0,
      team,
      tasks: taskOf(agent.id),
    };
  });

  return (
    <div>
      {error ? (
        <main className="main" style={{ position: "fixed", inset: 0, zIndex: 1, padding: 80 }}>
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        </main>
      ) : (
        <PlaygroundShell
          sources={sources}
          agents={agents}
          tasks={tasks
            .filter((task) => typeof task.metadata?.subtask_of !== "number")
            .map((task) => ({
              id: task.id, label: task.title, status: task.status,
              agent: task.assigned_agent_id ?? task.agent,
              subtasks: tasks
                .filter((t) => t.metadata?.subtask_of === task.id)
                .map((t) => ({
                  id: t.id, label: t.title, status: t.status,
                  agent: agentById.get(t.assigned_agent_id ?? t.agent ?? "")?.display_name ?? t.assigned_agent_id ?? t.agent ?? null,
                })),
            }))}
          taskStats={taskStats}
          traces={traces}
          agentExecutions={agentExecutions}
        />
      )}
      <div className="pg-side"><Sidebar active="Pipeline" /></div>
      {/* Ancorato a sinistra: in alto a destra ora c'è la topbar globale. */}
      <div className="pg-crumb">
        <span>Hermes / <strong>Pipeline</strong></span>
        <LiveRefresh intervalMs={15000} />
      </div>
    </div>
  );
}
