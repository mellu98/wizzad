import Sidebar from "@/components/Sidebar";
import AgentsPanel from "@/components/AgentsPanel";
import ChatPanel from "@/components/ChatPanel";
import LiveRefresh from "@/components/LiveRefresh";
import { getServerSupabase } from "@/lib/supabase";
import type { AgentDefinition } from "@/lib/agent-types";

export const dynamic = "force-dynamic";

type Run = {
  id: number;
  agent: string;
  status: "running" | "done" | "error";
  summary: string | null;
  tokens: number | null;
  cost_eur: number | null;
  started_at: string;
  finished_at: string | null;
};

type Insight = {
  id: number;
  agent: string;
  severity: "info" | "warn" | "crit";
  title: string;
  body: string | null;
  suggestion: string | null;
  created_at: string;
};

type Question = {
  id: number;
  agent: string;
  question: string;
  created_at: string;
};

type Proposal = {
  id: number;
  agent: string;
  title: string;
  description: string | null;
  created_at: string;
};

const dateTime = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Rome",
});

const eur = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
});

function agentName(id: string, agents: AgentDefinition[]) {
  const definition = agents.find((agent) => agent.id === id);
  if (definition) return definition.display_name;
  const names: Record<string, string> = {
    "analista-pnl": "Analista P&L",
    "performance-ads": "Performance Ads",
    orchestratore: "Orchestratore",
    "creative-kie": "Creative KIE",
    "competitor-intel": "Competitor Intel",
    "landing-advisor": "Landing Advisor",
    "software-advisor": "Software Advisor",
  };
  return names[id] ?? id;
}

export default async function AiWorkspacePage() {
  const supabase = getServerSupabase();
  let runs: Run[] = [];
  let insights: Insight[] = [];
  let questions: Question[] = [];
  let proposals: Proposal[] = [];
  let agents: AgentDefinition[] = [];
  let questionsOpen = 0;
  let proposalsPending = 0;
  let error: string | null = null;

  try {
    const [runsRes, insightsRes, questionsRes, proposalsRes, registryRes] = await Promise.all([
      supabase
        .from("agent_runs")
        .select("id, agent, status, summary, tokens, cost_eur, started_at, finished_at")
        .order("started_at", { ascending: false })
        .limit(20),
      supabase
        .from("agent_insights")
        .select("id, agent, severity, title, body, suggestion, created_at")
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(12),
      supabase
        .from("agent_questions")
        .select("id, agent, question, created_at", { count: "exact" })
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("agent_proposals")
        .select("id, agent, title, description, created_at", { count: "exact" })
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("agent_registry")
        .select("*")
        .order("priority", { ascending: true }),
    ]);

    const firstError =
      runsRes.error ?? insightsRes.error ?? questionsRes.error ?? proposalsRes.error ?? registryRes.error;
    if (firstError) throw firstError;

    runs = (runsRes.data as Run[]) ?? [];
    insights = (insightsRes.data as Insight[]) ?? [];
    questions = (questionsRes.data as Question[]) ?? [];
    proposals = (proposalsRes.data as Proposal[]) ?? [];
    agents = (registryRes.data as AgentDefinition[]) ?? [];
    questionsOpen = questionsRes.count ?? questions.length;
    proposalsPending = proposalsRes.count ?? proposals.length;
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  const running = runs.filter((run) => run.status === "running").length;
  const totalCost = runs.reduce(
    (sum, run) => sum + Number(run.cost_eur ?? 0),
    0
  );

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
          <LiveRefresh intervalMs={15000} />
        </div>

        <section className="hero ai-hero">
          <div>
            <div className="greet">Sala di controllo AI · dati Supabase</div>
            <h1>Chat &amp; Agenti</h1>
            <p>
              Monitora attività e insight. Le azioni restano sotto approvazione
              umana.
            </p>
          </div>
        </section>

        {error ? (
          <div className="error-box">
            <strong>Errore:</strong> {error}
          </div>
        ) : (
          <>
            <div className="ai-stats">
              <div className="ai-stat">
                <span>In esecuzione</span>
                <strong>{running}</strong>
              </div>
              <div className="ai-stat">
                <span>Insight aperti</span>
                <strong>{insights.length}</strong>
              </div>
              <div className="ai-stat">
                <span>Decisioni richieste</span>
                <strong>{questionsOpen + proposalsPending}</strong>
              </div>
              <div className="ai-stat">
                <span>Costo ultime run</span>
                <strong>{eur.format(totalCost)}</strong>
              </div>
            </div>

            <div className="ai-grid">
              <AgentsPanel
                agents={agents}
                runs={runs}
                questionsOpen={questionsOpen}
                proposalsPending={proposalsPending}
              />
              <ChatPanel />
            </div>

            <div className="ai-grid lower">
              <section className="panel">
                <div className="panel-head">
                  <h3>Insight aperti</h3>
                  <span className="ai-count">{insights.length}</span>
                </div>
                <div className="ai-feed">
                  {insights.length === 0 && (
                    <div className="ai-empty">Nessun insight aperto.</div>
                  )}
                  {insights.map((item) => (
                    <article className="ai-feed-item" key={item.id}>
                      <span className={`ai-severity ${item.severity}`} />
                      <div>
                        <div className="ai-meta">
                          {agentName(item.agent, agents)} ·{" "}
                          {dateTime.format(new Date(item.created_at))}
                        </div>
                        <strong>{item.title}</strong>
                        {item.body && <p>{item.body}</p>}
                        {item.suggestion && (
                          <div className="ai-suggestion">→ {item.suggestion}</div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              <section className="panel">
                <div className="panel-head">
                  <h3>In attesa di te</h3>
                  <span className="ai-count">
                    {questionsOpen + proposalsPending}
                  </span>
                </div>
                <div className="ai-feed">
                  {questions.length + proposals.length === 0 && (
                    <div className="ai-empty">Nessuna decisione richiesta.</div>
                  )}
                  {questions.map((item) => (
                    <article className="ai-decision" key={`q-${item.id}`}>
                      <span className="ai-decision-kind">Domanda</span>
                      <div>
                        <strong>{item.question}</strong>
                        <div className="ai-meta">
                          {agentName(item.agent, agents)} ·{" "}
                          {dateTime.format(new Date(item.created_at))}
                        </div>
                      </div>
                    </article>
                  ))}
                  {proposals.map((item) => (
                    <article className="ai-decision" key={`p-${item.id}`}>
                      <span className="ai-decision-kind proposal">Proposta</span>
                      <div>
                        <strong>{item.title}</strong>
                        {item.description && <p>{item.description}</p>}
                        <div className="ai-meta">
                          {agentName(item.agent, agents)} ·{" "}
                          {dateTime.format(new Date(item.created_at))}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </div>

            <section className="panel" style={{ marginTop: 16 }}>
              <div className="panel-head">
                <h3>Run recenti</h3>
                <span className="ai-count">{runs.length}</span>
              </div>
              <div className="ai-feed">
                {runs.length === 0 && (
                  <div className="ai-empty">Nessuna esecuzione registrata.</div>
                )}
                {runs.map((run) => (
                  <article className="ai-run" key={run.id}>
                    <span className={`ai-run-status ${run.status}`}>
                      {run.status === "done"
                        ? "completata"
                        : run.status === "running"
                          ? "in corso"
                          : "errore"}
                    </span>
                    <div>
                      <strong>{agentName(run.agent, agents)}</strong>
                      <p>{run.summary ?? "Run senza riepilogo"}</p>
                    </div>
                    <div className="ai-run-usage">
                      {run.tokens
                        ? `${run.tokens.toLocaleString("it-IT")} token`
                        : "—"}
                      <br />
                      {dateTime.format(new Date(run.started_at))}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <p className="sim-note" style={{ marginTop: 14 }}>
              Gli agenti leggono le view ufficiali di Supabase. La pagina si
              aggiorna automaticamente ogni 15 secondi senza esporre la service
              role al browser.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
