import Sidebar from "@/components/Sidebar";
import LiveRefresh from "@/components/LiveRefresh";
import AgentFactory from "@/components/AgentFactory";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

export type AgentRun = {
  id: number; agent: string; status: string; summary: string | null; error: string | null;
  tokens: number | null; cost_eur: number | null; task_id: number | null;
  started_at: string; finished_at: string | null;
};

export type AgentCard = {
  id: string; display_name: string; role: string; area: string; mission: string;
  status: string; enabled: boolean; model_tier: string; approval_policy: string;
  max_cost_eur: number; priority: number; version: number; created_by: string;
  instructions: string; feedback_summary: string | null;
  capabilities: string[]; skills: string[];
};

export default async function AgentiPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let error: string | null = null;

  const [agentsRes, tasksRes, versionsRes, runsRes] = await Promise.all([
    supabase.from("agent_registry").select("id, display_name, role, area, mission, status, enabled, model_tier, approval_policy, max_cost_eur, priority, version, created_by, instructions, feedback_summary, capabilities, skills").order("priority"),
    supabase.from("hermes_tasks").select("id, title, agent, status").eq("brand", BRAND).in("status", ["todo", "in_progress", "review"]).order("priority").limit(30),
    supabase.from("agent_registry_versions").select("agent_id, version, note, created_at").order("version", { ascending: false }),
    supabase.from("agent_runs").select("id, agent, status, summary, error, tokens, cost_eur, task_id, started_at, finished_at").eq("brand", BRAND).order("started_at", { ascending: false }).limit(60),
  ]);
  if (agentsRes.error) error = agentsRes.error.message;

  const agents = ((agentsRes.data as AgentCard[]) ?? []).map((a) => ({
    ...a,
    capabilities: Array.isArray(a.capabilities) ? a.capabilities : [],
    skills: Array.isArray(a.skills) ? a.skills : [],
  }));
  const tasks = (tasksRes.data as { id: number; title: string; agent: string | null; status: string }[]) ?? [];
  const versions = (versionsRes.data as { agent_id: string; version: number; note: string | null; created_at: string }[]) ?? [];
  const versionsByAgent: Record<string, { version: number; note: string | null; created_at: string }[]> = {};
  for (const v of versions) (versionsByAgent[v.agent_id] ??= []).push({ version: v.version, note: v.note, created_at: v.created_at });

  // Esecuzioni per agente: cosa ha fatto davvero, con esito, costo ed errore reale.
  const runs = (runsRes.data as AgentRun[] | null) ?? [];
  const runsByAgent: Record<string, AgentRun[]> = {};
  for (const r of runs) (runsByAgent[r.agent] ??= []).push(r);

  return (
    <div className="shell">
      <Sidebar active="Agenti" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Agenti</span></div>
          <LiveRefresh intervalMs={20000} />
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <AgentFactory agents={agents} tasks={tasks} versionsByAgent={versionsByAgent} runsByAgent={runsByAgent} />
        )}
      </main>
    </div>
  );
}
