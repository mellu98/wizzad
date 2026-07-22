import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import type { HermesToolName } from "./contracts";

export const PERMISSION_KEYS = ["can_read", "can_manage_agents", "can_manage_tasks", "can_manage_runs", "can_audit", "can_web", "can_self_improve"] as const;
export type HermesPermissions = { full_access: boolean } & Record<(typeof PERMISSION_KEYS)[number], boolean>;

export const DEFAULT_PERMISSIONS: HermesPermissions = {
  full_access: true, can_read: true, can_manage_agents: true, can_manage_tasks: true, can_manage_runs: true, can_audit: true, can_web: true, can_self_improve: true,
};

const TOOL_PERMISSION: Record<HermesToolName, keyof HermesPermissions> = {
  read_records: "can_read", create_agent: "can_manage_agents", update_agent: "can_manage_agents",
  create_task: "can_manage_tasks", update_task: "can_manage_tasks", set_task_status: "can_manage_tasks",
  complete_task: "can_manage_tasks", archive_task: "can_manage_tasks", create_run: "can_manage_runs",
  update_run: "can_manage_runs", create_run_step: "can_manage_runs", finish_run_step: "can_manage_runs", audit_tasks: "can_audit",
};

export async function getHermesPermissions(): Promise<HermesPermissions> {
  const { data, error } = await getServerSupabase().from("hermes_executor_settings").select("full_access,can_read,can_manage_agents,can_manage_tasks,can_manage_runs,can_audit,can_web,can_self_improve").eq("id", true).maybeSingle();
  if (error) throw new Error(`Impostazioni Hermes non disponibili: ${error.message}`);
  return data ? data as HermesPermissions : DEFAULT_PERMISSIONS;
}

export async function assertHermesToolAllowed(name: HermesToolName) {
  const permissions = await getHermesPermissions();
  if (!permissions.full_access && !permissions[TOOL_PERMISSION[name]]) throw new Error(`Tool ${name} bloccato dalle impostazioni Hermes`);
}

export async function assertHermesSelfImprovementAllowed(input: Record<string, unknown>) {
  if (!["instructions", "model", "config", "capabilities", "parent_agent_id"].some((key) => key in input)) return;
  const permissions = await getHermesPermissions();
  if (!permissions.full_access && !permissions.can_self_improve) throw new Error("Auto-improvement bloccato dalle impostazioni Hermes");
}
