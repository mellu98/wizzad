import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import HermesChat from "@/components/HermesChat";
import HermesAdvisor from "@/components/HermesAdvisor";
import BibbiaProposals from "@/components/BibbiaProposals";
import ClaudeKeys from "@/components/ClaudeKeys";
import PlanManager from "@/components/PlanManager";
import LiveRefresh from "@/components/LiveRefresh";
import HermesSettings from "@/components/HermesSettings";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

const KIND_IC: Record<string, string> = {
  task_done: "✓", info: "ℹ", improvement: "▲", plan: "◑", escalation: "⚠", knowledge: "▤",
};

type EventRow = { id: number; kind: string; title: string; body: string | null; created_at: string };
type MsgRow = { role: string; content: string; plan_id: number | null };
type ConvRow = { id: number; title: string; updated_at: string };
type PlanRow = { id: number; name: string; description: string | null; status: string };
type TaskRow = { status: string };

export default async function HermesPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  const supabase = getServerSupabase();
  let error: string | null = null;
  let events: EventRow[] = [];
  let msgs: MsgRow[] = [];
  let plans: PlanRow[] = [];
  let tasks: TaskRow[] = [];
  let bibbiaFilled = 0, bibbiaTotal = 0;

  const convsRes = await supabase.from("hermes_conversations").select("id, title, updated_at").eq("brand", BRAND).order("updated_at", { ascending: false }).limit(15);
  const convs = (convsRes.data as ConvRow[]) ?? [];
  // ?c=new -> chat vuota; ?c=<id> -> quella; default -> la piu' recente
  const selectedId = c === "new" ? null : c ? Number(c) : (convs[0]?.id ?? null);

  const [eventsRes, msgsRes, plansRes, tasksRes, bibbiaRes] = await Promise.all([
    supabase.from("hermes_events").select("id, kind, title, body, created_at").eq("brand", BRAND).order("created_at", { ascending: false }).limit(25),
    selectedId
      ? supabase.from("hermes_messages").select("role, content, plan_id").eq("brand", BRAND).eq("conversation_id", selectedId).order("created_at", { ascending: true }).limit(80)
      : Promise.resolve({ data: [] as MsgRow[], error: null }),
    supabase.from("hermes_plans").select("id, name, description, status").eq("brand", BRAND).order("id"),
    supabase.from("hermes_tasks").select("status").eq("brand", BRAND),
    supabase.from("bibbia_sections").select("content").eq("brand", BRAND),
  ]);
  if (eventsRes.error) error = eventsRes.error.message;
  else {
    events = eventsRes.data as EventRow[];
    msgs = (msgsRes.data as MsgRow[]) ?? [];
    plans = (plansRes.data as PlanRow[]) ?? [];
    tasks = (tasksRes.data as TaskRow[]) ?? [];
    const bib = (bibbiaRes.data as { content: string }[]) ?? [];
    bibbiaTotal = bib.length;
    bibbiaFilled = bib.filter((s) => s.content.trim().length > 0).length;
  }

  const activePlan = plans.find((p) => p.status === "active");
  const open = tasks.filter((t) => ["todo", "in_progress"].includes(t.status)).length;
  const inReview = tasks.filter((t) => t.status === "review").length;
  const doneCount = tasks.filter((t) => t.status === "done").length;

  // piani eseguibili (draft/active, non done) per riattaccare il bottone
  // "Approva ed esegui" ai messaggi che li hanno proposti, anche dopo reload.
  const execPlans = new Map(plans.filter((p) => p.status === "draft" || p.status === "active").map((p) => [p.id, p.name]));
  const initialMsgs = msgs.map((m) => {
    const pn = m.plan_id != null ? execPlans.get(m.plan_id) : undefined;
    return { role: m.role, content: m.content, plan: pn ? { id: m.plan_id as number, name: pn, steps: [] as { title: string }[] } : undefined };
  });

  return (
    <div className="shell">
      <Sidebar active="Hermes" />
      <main className="main">
        <Topbar />
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Orchestrator</span>
          </div>
          <LiveRefresh intervalMs={20000} />
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section className="hm-hero">
              <h1><span className="hm-logo">◈</span> Hermes</h1>
              <div className="hm-sub">
                Orchestrator · ciclo Strategize → Delegate → Monitor → Verify → Integrate → Analyze → Improve
              </div>
              <div className="hm-stats">
                <div className="hm-stat good"><span>Piano attivo</span><strong>{activePlan ? activePlan.name : "—"}</strong></div>
                <div className="hm-stat"><span>Task aperti</span><strong>{open}</strong></div>
                <div className={`hm-stat ${inReview > 0 ? "warn" : ""}`}><span>In review (aspettano te)</span><strong>{inReview}</strong></div>
                <div className="hm-stat"><span>Completati</span><strong>{doneCount}</strong></div>
                <div className={`hm-stat ${bibbiaFilled === bibbiaTotal ? "good" : "warn"}`}><span>Bibbia</span><strong>{bibbiaFilled}/{bibbiaTotal}</strong></div>
              </div>
            </section>

            <section style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) minmax(0, 1fr)", gap: 14, alignItems: "start" }}>
              <div className="panel" style={{ position: "sticky", top: 16, alignSelf: "start" }}>
                <div className="panel-head">
                  <h3>Chat con Hermes</h3>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <ClaudeKeys compact />
                    <a className="btn" href="/hermes?c=new">+ Nuova chat</a>
                  </div>
                </div>
                {convs.length > 0 && (
                  <div className="hm-convs">
                    {convs.map((cv) => (
                      <a key={cv.id} href={`/hermes?c=${cv.id}`}
                        className={`hm-conv ${selectedId === cv.id ? "active" : ""}`}>
                        {cv.title.length > 28 ? cv.title.slice(0, 27) + "…" : cv.title}
                      </a>
                    ))}
                  </div>
                )}
                <HermesChat key={selectedId ?? "new"} conversationId={selectedId}
                  initial={initialMsgs} />
              </div>
              <div>
                <div className="panel" style={{ marginBottom: 14 }}>
                  <div className="panel-head"><h3>Autonomia Hermes</h3></div>
                  <HermesSettings />
                </div>
                <div className="panel">
                  <HermesAdvisor />
                </div>
                <div className="panel" style={{ marginTop: 14 }}>
                  <div className="panel-head"><h3>Proposte per la Bibbia</h3></div>
                  <BibbiaProposals />
                </div>
                <div className="panel" style={{ marginTop: 14 }}>
                  <div className="panel-head"><h3>Piani</h3></div>
                  <PlanManager plans={plans} />
                </div>
                <div className="panel" style={{ marginTop: 14 }}>
                  <div className="panel-head"><h3>Diario</h3></div>
                  <div className="hm-feed">
                    {events.length === 0 && <p className="sim-note" style={{ margin: 0 }}>Nessun evento.</p>}
                    {events.map((e) => (
                      <div className="hm-feed-item" key={e.id}>
                        <span className={`hm-kind ${e.kind}`}>{KIND_IC[e.kind] ?? "•"}</span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{e.title}</div>
                          {e.body && <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{e.body}</div>}
                          <div className="hm-time">
                            {new Date(e.created_at).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
