import Sidebar from "@/components/Sidebar";
import LiveRefresh from "@/components/LiveRefresh";
import PlaygroundCanvas from "@/components/PlaygroundCanvas";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

export default async function PlaygroundPage() {
  const supabase = getServerSupabase();
  let error: string | null = null;

  const [tasksRes, regRes, bibbiaRes, freshRes, runsRes] = await Promise.all([
    supabase.from("hermes_tasks").select("id, title, status, agent").eq("brand", BRAND).in("status", ["in_progress", "review", "todo"]).order("priority").limit(10),
    supabase.from("agent_registry").select("id, display_name, active").order("priority"),
    supabase.from("bibbia_sections").select("content").eq("brand", BRAND),
    supabase.from("v_source_freshness").select("source, last_success_at, is_stale"),
    supabase.from("agent_runs").select("agent, status").eq("status", "running"),
  ]);
  if (tasksRes.error) error = tasksRes.error.message;

  const tasks = ((tasksRes.data as { id: number; title: string; status: string; agent: string | null }[]) ?? []);
  const activeAgents = new Set([
    ...tasks.filter((t) => t.status === "in_progress" && t.agent).map((t) => t.agent as string),
    ...(((runsRes.data as { agent: string }[]) ?? []).map((r) => r.agent)),
  ]);
  const registry = ((regRes.data as { id: string; display_name: string; active: boolean }[]) ?? []).slice(0, 6);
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
  ];
  const agents = registry.map((a) => ({ id: a.id, label: a.display_name, active: activeAgents.has(a.id) }));

  return (
    <div className="shell">
      <Sidebar active="Playground" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Playground</span>
          </div>
          <LiveRefresh intervalMs={12000} />
        </div>
        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <section>
            <PlaygroundCanvas sources={sources} agents={agents} tasks={tasks.map((t) => ({ id: t.id, label: t.title, status: t.status, agent: t.agent }))} />
            <p className="sim-note">
              Lavagna live: a sinistra le fonti che Hermes legge (Bibbia, metriche, integrazioni),
              a destra gli agenti, in basso i task del ciclo corrente. I collegamenti animati
              indicano cosa è in uso ADESSO; si aggiorna da sola ogni 12 secondi.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
