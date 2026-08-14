import "server-only";

import { getServerSupabase } from "./supabase";
import type { AgentDefinition } from "./agent-types";
import type { GraphAreaId } from "./graphify-map";
import { brandAttivo } from "@/lib/brand";

export type AgentActivity = {
  id: string;
  agent: string;
  displayName: string;
  status: string;
  summary: string;
  area: GraphAreaId;
  startedAt: string;
  finishedAt: string | null;
  active: boolean;
  currentStep: string | null;
};

export type AgentInsight = {
  id: string;
  agent: string;
  severity: string;
  title: string;
  createdAt: string;
};

export type AgentSnapshot = {
  activities: AgentActivity[];
  insights: AgentInsight[];
  agents: AgentDefinition[];
  activeCount: number;
  openQuestions: number;
  pendingProposals: number;
  available: boolean;
};

const AREAS = new Set<GraphAreaId>([
  "mission",
  "agents",
  "planning",
  "finance",
  "commerce",
  "fulfillment",
  "marketing",
  "integrations",
  "data",
  "knowledge",
  "system",
]);

const ACTIVE_STATUSES = new Set([
  "running",
  "working",
  "started",
  "in_progress",
  "queued",
]);

function areaFromRun(agent: string, meta: unknown): GraphAreaId {
  if (meta && typeof meta === "object") {
    const candidate =
      (meta as Record<string, unknown>).area ??
      (meta as Record<string, unknown>).target_area;
    if (typeof candidate === "string" && AREAS.has(candidate as GraphAreaId)) {
      return candidate as GraphAreaId;
    }
  }

  const normalized = agent.toLowerCase();
  if (/pnl|finance|cost|profit|cpd/.test(normalized)) return "finance";
  if (/ads|creative|marketing|campaign|competitor/.test(normalized)) return "marketing";
  if (/order|sales|shop|commerce|customer/.test(normalized)) return "commerce";
  if (/fulfill|tracking|shipment|logistic/.test(normalized)) return "fulfillment";
  if (/integration|sync|webhook|mission-control/.test(normalized)) return "integrations";
  if (/plan|scenario|simulat|orchestrat/.test(normalized)) return "planning";
  if (/software|code|system/.test(normalized)) return "system";
  if (/knowledge|memory|report|brief/.test(normalized)) return "knowledge";
  return "agents";
}

function normalizeAgent(row: Record<string, unknown>): AgentDefinition {
  return {
    id: String(row.id),
    display_name: String(row.display_name ?? row.id),
    role: String(row.role ?? ""),
    area: AREAS.has(row.area as GraphAreaId)
      ? (row.area as GraphAreaId)
      : "agents",
    mission: String(row.mission ?? ""),
    source: row.source ? String(row.source) : null,
    source_url: row.source_url ? String(row.source_url) : null,
    status: (row.status ?? "planned") as AgentDefinition["status"],
    enabled: Boolean(row.enabled),
    autonomy: Number(row.autonomy ?? 0),
    approval_policy: (row.approval_policy ?? "observe") as AgentDefinition["approval_policy"],
    trigger_type: (row.trigger_type ?? "manual") as AgentDefinition["trigger_type"],
    cadence: row.cadence ? String(row.cadence) : null,
    model_tier: (row.model_tier ?? "balanced") as AgentDefinition["model_tier"],
    max_cost_eur: Number(row.max_cost_eur ?? 0),
    capabilities: Array.isArray(row.capabilities)
      ? row.capabilities.map(String)
      : [],
    writes_to: Array.isArray(row.writes_to) ? row.writes_to.map(String) : [],
    priority: Number(row.priority ?? 100),
  };
}

export async function getAgentSnapshot(): Promise<AgentSnapshot> {
  const BRAND = await brandAttivo();
  try {
    const supabase = getServerSupabase();
    const [runs, insights, questions, proposals, registry, steps] =
      await Promise.all([
        supabase
          .from("agent_runs")
          .select("id,agent,status,summary,meta,started_at,finished_at").eq("brand", BRAND)
          .order("started_at", { ascending: false })
          .limit(12),
        supabase
          .from("agent_insights")
          .select("id,agent,severity,title,created_at")
          .eq("status", "open")
          .order("created_at", { ascending: false })
          .limit(6),
        supabase
          .from("agent_questions")
          .select("id", { count: "exact", head: true })
          .eq("status", "open"),
        supabase
          .from("agent_proposals")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
        supabase
          .from("agent_registry")
          .select("*")
          .order("priority", { ascending: true }),
        supabase
          .from("agent_run_steps")
          .select("run_id,step,status,started_at")
          .order("started_at", { ascending: false })
          .limit(48),
      ]);

    const hasError = Boolean(
      runs.error ||
        insights.error ||
        questions.error ||
        proposals.error ||
        registry.error ||
        steps.error
    );

    const agents = ((registry.data ?? []) as Record<string, unknown>[]).map(
      normalizeAgent
    );
    const registryById = new Map(agents.map((agent) => [agent.id, agent]));
    const latestStepByRun = new Map<string, string>();
    for (const step of steps.data ?? []) {
      const runId = String(step.run_id);
      if (!latestStepByRun.has(runId)) {
        latestStepByRun.set(runId, String(step.step ?? step.status ?? ""));
      }
    }

    const activities: AgentActivity[] = (runs.data ?? []).map((run) => {
      const status = String(run.status ?? "unknown").toLowerCase();
      const id = String(run.id);
      const agentId = String(run.agent ?? "Agente");
      const definition = registryById.get(agentId);
      return {
        id,
        agent: agentId,
        displayName: definition?.display_name ?? agentId,
        status,
        summary: String(run.summary ?? "Run senza riepilogo"),
        area:
          definition?.area ??
          areaFromRun(agentId, run.meta),
        startedAt: String(run.started_at),
        finishedAt: run.finished_at ? String(run.finished_at) : null,
        active: ACTIVE_STATUSES.has(status),
        currentStep: latestStepByRun.get(id) ?? null,
      };
    });

    const mappedInsights: AgentInsight[] = (insights.data ?? []).map((item) => ({
      id: String(item.id),
      agent: String(item.agent ?? "Agente"),
      severity: String(item.severity ?? "info"),
      title: String(item.title ?? "Insight"),
      createdAt: String(item.created_at),
    }));

    return {
      activities,
      insights: mappedInsights,
      agents,
      activeCount: activities.filter((activity) => activity.active).length,
      openQuestions: questions.count ?? 0,
      pendingProposals: proposals.count ?? 0,
      available: !hasError,
    };
  } catch {
    return {
      activities: [],
      insights: [],
      agents: [],
      activeCount: 0,
      openQuestions: 0,
      pendingProposals: 0,
      available: false,
    };
  }
}
