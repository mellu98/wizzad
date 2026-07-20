import "server-only";

import { getServerSupabase } from "./supabase";
import type { GraphAreaId } from "./graphify-map";

export type AgentActivity = {
  id: string;
  agent: string;
  status: string;
  summary: string;
  area: GraphAreaId;
  startedAt: string;
  finishedAt: string | null;
  active: boolean;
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
    const candidate = (meta as Record<string, unknown>).area ??
      (meta as Record<string, unknown>).target_area;
    if (typeof candidate === "string" && AREAS.has(candidate as GraphAreaId)) {
      return candidate as GraphAreaId;
    }
  }

  const normalized = agent.toLowerCase();
  if (/pnl|finance|cost|profit|cpd/.test(normalized)) return "finance";
  if (/ads|creative|marketing|campaign|competitor/.test(normalized)) return "marketing";
  if (/order|sales|shop|commerce/.test(normalized)) return "commerce";
  if (/fulfill|tracking|shipment|logistic/.test(normalized)) return "fulfillment";
  if (/integration|sync|webhook/.test(normalized)) return "integrations";
  if (/plan|scenario|simulat|orchestrat/.test(normalized)) return "planning";
  if (/software|code|system/.test(normalized)) return "system";
  if (/knowledge|memory|report/.test(normalized)) return "knowledge";
  return "agents";
}

export async function getAgentSnapshot(): Promise<AgentSnapshot> {
  try {
    const supabase = getServerSupabase();
    const [runs, insights, questions, proposals] = await Promise.all([
      supabase
        .from("agent_runs")
        .select("id,agent,status,summary,meta,started_at,finished_at")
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
    ]);

    const hasError = Boolean(
      runs.error || insights.error || questions.error || proposals.error
    );

    const activities: AgentActivity[] = (runs.data ?? []).map((run) => {
      const status = String(run.status ?? "unknown").toLowerCase();
      return {
        id: String(run.id),
        agent: String(run.agent ?? "Agente"),
        status,
        summary: String(run.summary ?? "Run senza riepilogo"),
        area: areaFromRun(String(run.agent ?? ""), run.meta),
        startedAt: String(run.started_at),
        finishedAt: run.finished_at ? String(run.finished_at) : null,
        active: ACTIVE_STATUSES.has(status),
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
      activeCount: activities.filter((activity) => activity.active).length,
      openQuestions: questions.count ?? 0,
      pendingProposals: proposals.count ?? 0,
      available: !hasError,
    };
  } catch {
    return {
      activities: [],
      insights: [],
      activeCount: 0,
      openQuestions: 0,
      pendingProposals: 0,
      available: false,
    };
  }
}
