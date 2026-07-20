import Sidebar from "@/components/Sidebar";
import AgentsPanel from "@/components/AgentsPanel";
import ChatPanel from "@/components/ChatPanel";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type AgentRunRow = {
  agent: string;
  status: string;
  summary: string | null;
  started_at: string;
};

export default async function AiWorkspacePage() {
  const supabase = getServerSupabase();
  let agentRuns: AgentRunRow[] = [];
  let questionsOpen = 0;
  let proposalsPending = 0;
  let error: string | null = null;

  const [runsRes, questionsRes, proposalsRes] = await Promise.all([
    supabase
      .from("agent_runs")
      .select("agent, status, summary, started_at")
      .order("started_at", { ascending: false })
      .limit(10),
    supabase.from("agent_questions").select("id", { count: "exact", head: true }).eq("status", "open"),
    supabase.from("agent_proposals").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  if (runsRes.error) error = runsRes.error.message;
  else {
    agentRuns = (runsRes.data as AgentRunRow[]) ?? [];
    questionsOpen = questionsRes.count ?? 0;
    proposalsPending = proposalsRes.count ?? 0;
  }

  return (
    <div className="shell">
      <Sidebar active="Chat & Agenti" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>AI Workspace</span>
            <span>/</span>
            <span className="cur">Chat &amp; Agenti</span>
          </div>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <section>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 14, alignItems: "start" }}>
              <div className="panel">
                <div className="panel-head"><h3>Agenti AI</h3></div>
                <AgentsPanel runs={agentRuns} questionsOpen={questionsOpen} proposalsPending={proposalsPending} />
              </div>
              <div className="panel">
                <div className="panel-head"><h3>Chiedi ai dati</h3></div>
                <ChatPanel />
              </div>
            </div>
            <p className="sim-note" style={{ marginTop: 14 }}>
              Gli agenti leggono le stesse view del resto della piattaforma (CPD ufficiale
              dalle coorti, confidence inclusa) e propongono azioni: nessuna azione viene
              eseguita senza approvazione.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
