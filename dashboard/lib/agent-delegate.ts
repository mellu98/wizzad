import "server-only";
import { getServerSupabase } from "@/lib/supabase";

// Catena di delega a tre livelli: Hermes orchestra, il manager di area sceglie
// lo specialista, lo specialista esegue.
//
//   Hermes → Marketing Manager → Content Writer
//
// Obiettivo token: i primi due salti sono DETERMINISTICI (lookup su DB, zero
// chiamate al modello). Il modello si usa solo quando ci sono più specialisti
// plausibili per lo stesso bisogno.

type SB = ReturnType<typeof getServerSupabase>;

export type AgentLite = {
  id: string; display_name: string; role: string; area: string;
  mission: string | null; enabled: boolean; skills: string[]; parent_agent_id: string | null;
};

export type DelegationChain = {
  /** ["orchestratore", "marketing-manager", "ricerca-mercato"] */
  path: string[];
  /** nomi leggibili, per la UI */
  labels: string[];
  managerId: string | null;
  specialistId: string | null;
  /** come è stata presa la decisione: conta per il costo */
  method: "deterministico" | "modello" | "nessuno";
  reason: string;
};

const ORCHESTRATOR = "orchestratore";

// Mappa area → manager. È dato, non inferenza: nessun token speso.
const AREA_MANAGER: Record<string, string> = {
  marketing: "marketing-manager",
  commerce: "commerce-manager",
  knowledge: "knowledge-manager",
  finance: "finance-manager",
  fulfillment: "ops-manager",
  integrations: "ops-manager",
  data: "ops-manager",
};

export function managerForArea(area: string | null | undefined): string | null {
  return AREA_MANAGER[(area ?? "").toLowerCase()] ?? null;
}

export async function loadAgents(sb: SB): Promise<AgentLite[]> {
  const { data } = await sb
    .from("agent_registry")
    .select("id, display_name, role, area, mission, enabled, skills, parent_agent_id")
    .order("priority");
  return ((data as AgentLite[] | null) ?? []).map((a) => ({
    ...a,
    skills: Array.isArray(a.skills) ? a.skills : [],
  }));
}

// Punteggio di affinità testuale fra il task e uno specialista. Serve a
// scegliere senza chiamare il modello quando la corrispondenza è netta.
function score(task: string, agent: AgentLite): number {
  const words = new Set(
    task.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3)
  );
  const hay = `${agent.display_name} ${agent.role} ${agent.mission ?? ""} ${agent.skills.join(" ")}`
    .toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  let hits = 0;
  for (const w of words) if (hay.includes(w)) hits += 1;
  return words.size ? hits / words.size : 0;
}

/**
 * Costruisce la catena di delega per un task.
 * Non chiama mai il modello: se la scelta non è netta lo dichiara e lascia
 * decidere a chi sta più in alto (che può usare il modello una volta sola).
 */
export async function buildChain(
  sb: SB,
  task: { title: string; brief?: string | null; area?: string | null },
  agents?: AgentLite[],
): Promise<DelegationChain> {
  const all = agents ?? await loadAgents(sb);
  const byId = new Map(all.map((a) => [a.id, a]));
  const label = (id: string) => byId.get(id)?.display_name ?? id;

  const managerId = managerForArea(task.area);
  if (!managerId || !byId.has(managerId)) {
    return {
      path: [ORCHESTRATOR], labels: [label(ORCHESTRATOR)],
      managerId: null, specialistId: null, method: "nessuno",
      reason: `Nessun manager per l'area "${task.area ?? "—"}": resta in carico a Hermes.`,
    };
  }

  const text = `${task.title} ${task.brief ?? ""}`;
  const team = all.filter((a) => a.parent_agent_id === managerId && a.enabled);

  if (team.length === 0) {
    return {
      path: [ORCHESTRATOR, managerId], labels: [label(ORCHESTRATOR), label(managerId)],
      managerId, specialistId: null, method: "nessuno",
      reason: `${label(managerId)} non ha specialisti attivi: serve crearne uno.`,
    };
  }

  if (team.length === 1) {
    return {
      path: [ORCHESTRATOR, managerId, team[0].id],
      labels: [label(ORCHESTRATOR), label(managerId), team[0].display_name],
      managerId, specialistId: team[0].id, method: "deterministico",
      reason: `Unico specialista dell'area: ${team[0].display_name}. Scelta senza consumo di token.`,
    };
  }

  const ranked = team.map((a) => ({ a, s: score(text, a) })).sort((x, y) => y.s - x.s);
  const [best, second] = ranked;
  // margine netto: scelgo da solo. Altrimenti lascio decidere al modello.
  if (best.s > 0 && best.s - (second?.s ?? 0) >= 0.15) {
    return {
      path: [ORCHESTRATOR, managerId, best.a.id],
      labels: [label(ORCHESTRATOR), label(managerId), best.a.display_name],
      managerId, specialistId: best.a.id, method: "deterministico",
      reason: `${best.a.display_name} copre il bisogno in modo netto. Scelta senza consumo di token.`,
    };
  }

  return {
    path: [ORCHESTRATOR, managerId], labels: [label(ORCHESTRATOR), label(managerId)],
    managerId, specialistId: null, method: "modello",
    reason: `Più specialisti plausibili (${ranked.slice(0, 3).map((r) => r.a.display_name).join(", ")}): serve una scelta ragionata.`,
  };
}

/**
 * Guardia anti-spreco: cerca un task già completato che copre lo stesso bisogno.
 * Evita di far ripetere agli agenti lavoro già fatto e pagato.
 */
export async function findAlreadyDone(
  sb: SB,
  task: { id: number; title: string; brief?: string | null },
  brand = "onyx",
): Promise<{ id: number; title: string; output: string } | null> {
  const { data } = await sb
    .from("hermes_tasks")
    .select("id, title, brief, output, done_at")
    .eq("brand", brand)
    .eq("status", "done")
    .not("output", "is", null)
    .order("done_at", { ascending: false })
    .limit(60);

  const rows = (data as { id: number; title: string; brief: string | null; output: string | null }[] | null) ?? [];
  const norm = (s: string) => new Set(
    s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3)
  );
  const mine = norm(`${task.title} ${task.brief ?? ""}`);
  if (mine.size === 0) return null;

  for (const r of rows) {
    if (r.id === task.id || !r.output?.trim()) continue;
    const other = norm(`${r.title} ${r.brief ?? ""}`);
    if (other.size === 0) continue;
    const common = [...mine].filter((w) => other.has(w)).length;
    const sim = common / Math.min(mine.size, other.size);
    if (sim >= 0.8) return { id: r.id, title: r.title, output: r.output };
  }
  return null;
}
