import Sidebar from "@/components/Sidebar";
import HermesChat from "@/components/HermesChat";
import ChatSidebar from "@/components/ChatSidebar";
import HermesWorkspace from "@/components/HermesWorkspace";
import HermesAdvisor from "@/components/HermesAdvisor";
import BibbiaProposals from "@/components/BibbiaProposals";
import ClaudeKeys from "@/components/ClaudeKeys";
import PlanManager from "@/components/PlanManager";
import LiveRefresh from "@/components/LiveRefresh";
import HermesSettings from "@/components/HermesSettings";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const KIND_IC: Record<string, string> = {
  task_done: "✓", info: "ℹ", improvement: "▲", plan: "◑", escalation: "⚠", knowledge: "▤",
};

type EventRow = { id: number; kind: string; title: string; body: string | null; created_at: string };
type MsgRow = { role: string; content: string; plan_id: number | null; task_id: number | null };
type ConvRow = { id: number; title: string; updated_at: string };
type PlanRow = { id: number; name: string; description: string | null; status: string };
type TaskRow = { status: string };

export default async function HermesPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const BRAND = await brandAttivo();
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
      ? supabase.from("hermes_messages").select("role, content, plan_id, task_id").eq("brand", BRAND).eq("conversation_id", selectedId).order("created_at", { ascending: true }).limit(80)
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

  // piani eseguibili (draft/active, non done) per riattaccare il bottone
  // "Approva ed esegui" ai messaggi che li hanno proposti, anche dopo reload.
  const execPlans = new Map(plans.filter((p) => p.status === "draft" || p.status === "active").map((p) => [p.id, p.name]));

  // Il pulsante "Esegui il flusso" deve sopravvivere al reload: ricostruisco la
  // proposta dai task ancora eseguibili citati nei messaggi.
  const flowIds = msgs.map((m) => m.task_id).filter((x): x is number => typeof x === "number");
  type FlowStep = { id: number; title: string; agent: string | null; is_final: boolean };
  const flows = new Map<number, { task_id: number; title: string; needed: boolean; steps: FlowStep[] }>();
  if (flowIds.length > 0) {
    const [parentsRes, kidsRes] = await Promise.all([
      supabase.from("hermes_tasks").select("id, title, status").eq("brand", BRAND).in("id", flowIds).is("archived_at", null),
      supabase.from("hermes_tasks").select("id, title, agent, metadata, parent_task_id, priority").eq("brand", BRAND).in("parent_task_id", flowIds).order("priority"),
    ]);
    const kids = (kidsRes.data as { id: number; title: string; agent: string | null; metadata: Record<string, unknown> | null; parent_task_id: number }[]) ?? [];
    for (const p of ((parentsRes.data as { id: number; title: string; status: string }[]) ?? [])) {
      if (p.status === "done" || p.status === "cancelled") continue;
      const steps = kids.filter((k) => k.parent_task_id === p.id)
        .map((k) => ({ id: k.id, title: k.title, agent: k.agent, is_final: k.metadata?.is_final === true }));
      flows.set(p.id, { task_id: p.id, title: p.title, needed: steps.length > 0, steps });
    }
  }

  const initialMsgs = msgs.map((m) => {
    const pn = m.plan_id != null ? execPlans.get(m.plan_id) : undefined;
    return {
      role: m.role,
      content: m.content,
      plan: pn ? { id: m.plan_id as number, name: pn, steps: [] as { title: string }[] } : undefined,
      flow: m.task_id != null ? flows.get(m.task_id) : undefined,
    };
  });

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
          <>
            <HermesWorkspace
              topbar={<ClaudeKeys compact />}
              chat={<HermesChat key={selectedId ?? "new"} conversationId={selectedId} initial={initialMsgs} />}
              chats={<ChatSidebar selectedId={selectedId} />}
              controls={
                <>
                  <div className="ws-card">
                    <div className="ws-card-h">Autonomia Hermes</div>
                    <HermesSettings />
                  </div>
                  <div className="ws-card"><HermesAdvisor /></div>
                  <div className="ws-card">
                    <div className="ws-card-h">Proposte per la Bibbia</div>
                    <BibbiaProposals />
                  </div>
                  <div className="ws-card">
                    <div className="ws-card-h">Piani</div>
                    <PlanManager plans={plans} />
                  </div>
                  <div className="ws-card">
                    <div className="ws-card-h">Diario</div>
                    <div className="hm-feed">
                      {events.length === 0 && <p className="sim-note" style={{ margin: 0 }}>Nessun evento.</p>}
                      {events.map((e) => (
                        <div className="hm-feed-item" key={e.id}>
                          <span className={`hm-kind ${e.kind}`}>{KIND_IC[e.kind] ?? "\u2022"}</span>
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
                </>
              }
            />
          </>
        )}
      </main>
    </div>
  );
}
