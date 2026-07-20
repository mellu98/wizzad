import type { GraphAreaId } from "./graphify-map";

export type AgentStatus = "live" | "configured" | "planned" | "paused";
export type AgentApprovalPolicy = "observe" | "recommend" | "approve" | "auto_safe";
export type AgentTriggerType = "manual" | "scheduled" | "event" | "threshold";
export type AgentModelTier = "fast" | "balanced" | "reasoning" | "vision";

export type AgentDefinition = {
  id: string;
  display_name: string;
  role: string;
  area: GraphAreaId;
  mission: string;
  source: string | null;
  source_url: string | null;
  status: AgentStatus;
  enabled: boolean;
  autonomy: number;
  approval_policy: AgentApprovalPolicy;
  trigger_type: AgentTriggerType;
  cadence: string | null;
  model_tier: AgentModelTier;
  max_cost_eur: number;
  capabilities: string[];
  writes_to: string[];
  priority: number;
};

export type AgentRunStep = {
  id: number;
  run_id: number;
  agent: string;
  step: string;
  area: GraphAreaId;
  status: "queued" | "running" | "done" | "error" | "skipped";
  detail: Record<string, unknown>;
  started_at: string;
  finished_at: string | null;
};
