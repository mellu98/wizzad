import Sidebar from "@/components/Sidebar";
import HermesChat from "@/components/HermesChat";
import PlanManager from "@/components/PlanManager";
import LiveRefresh from "@/components/LiveRefresh";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

const KIND_IC: Record<string, string> = {
  task_done: "✓", info: "ℹ", improvement: "▲", plan: "◑", escalation: "⚠", knowledge: "▤",
};

type EventRow = { id: number; kind: string; title: string; body: string | null; created_at: string };
type MsgRow = { role: string; content: string; created_at: string };
type PlanRow = { id: number; name: string; description: string | null; status: string };

export default async function HermesPage() {
  const supabase = getServerSupabase();
  let error: string | null = null;
  let events: EventRow[] = [];
  let msgs: MsgRow[] = [];
  let plans: PlanRow[] = [];

  const [eventsRes, msgsRes, plansRes] = await Promise.all([
    supabase.from("hermes_events").select("id, kind, title, body, created_at").eq("brand", BRAND).order("created_at", { ascending: false }).limit(25),
    supabase.from("hermes_messages").select("role, content, created_at").eq("brand", BRAND).order("created_at", { ascending: true }).limit(60),
    supabase.from("hermes_plans").select("id, name, description, status").eq("brand", BRAND).order("id"),
  ]);
  if (eventsRes.error) error = eventsRes.error.message;
  else { events = eventsRes.data as EventRow[]; msgs = (msgsRes.data as MsgRow[]) ?? []; plans = (plansRes.data as PlanRow[]) ?? []; }

  return (
    <div className="shell">
      <Sidebar active="Hermes" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Orchestrator</span>
          </div>
          <LiveRefresh intervalMs={20000} />
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <section style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr)", gap: 14, alignItems: "start" }}>
            <div className="panel">
              <div className="panel-head"><h3>Chat con Hermes</h3></div>
              <HermesChat initial={msgs.map((m) => ({ role: m.role, content: m.content }))} />
            </div>
            <div>
              <div className="panel">
                <div className="panel-head"><h3>Piani</h3></div>
                <PlanManager plans={plans} />
              </div>
              <div className="panel" style={{ marginTop: 14 }}>
                <div className="panel-head"><h3>Aggiornamenti</h3></div>
                <div style={{ maxHeight: 340, overflowY: "auto" }}>
                  {events.length === 0 && <p className="sim-note" style={{ margin: 0 }}>Nessun evento.</p>}
                  {events.map((e) => (
                    <div key={e.id} style={{ display: "flex", gap: 10, padding: "7px 0", borderBottom: "1px solid var(--border)", fontSize: 12.5 }}>
                      <span style={{ flex: "none", width: 16, textAlign: "center" }}>{KIND_IC[e.kind] ?? "•"}</span>
                      <div>
                        <div style={{ fontWeight: 600 }}>{e.title}</div>
                        {e.body && <div style={{ color: "var(--ink-muted)" }}>{e.body}</div>}
                        <div style={{ color: "var(--ink-muted)", fontSize: 11 }}>
                          {new Date(e.created_at).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
