"use client";

import { useState } from "react";
import type { AgentDefinition } from "@/lib/agent-types";

type Run = {
  agent: string;
  status: string;
  summary: string | null;
  started_at: string;
};

type Props = {
  agents: AgentDefinition[];
  runs: Run[];
  questionsOpen: number;
  proposalsPending: number;
};

const STATUS: Record<AgentDefinition["status"], string> = {
  live: "LIVE",
  configured: "READY",
  planned: "ROADMAP",
  paused: "PAUSED",
};

const APPROVAL: Record<AgentDefinition["approval_policy"], string> = {
  observe: "osserva",
  recommend: "propone",
  approve: "approvazione",
  auto_safe: "auto-safe",
};

const MODEL: Record<AgentDefinition["model_tier"], string> = {
  fast: "fast",
  balanced: "balanced",
  reasoning: "reasoning",
  vision: "vision",
};

export default function AgentsPanel({
  agents,
  runs,
  questionsOpen,
  proposalsPending,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runAgent(agentId: string) {
    if (agentId !== "analista-pnl") return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/agents/analyst", { method: "POST" });
      const json = await response.json();
      if (!json.ok) {
        setError(json.error ?? "Errore sconosciuto");
        setBusy(false);
        return;
      }
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setBusy(false);
    }
  }

  return (
    <section className="panel agent-registry">
      <div className="panel-head agent-registry-head">
        <div>
          <span className="agent-registry-kicker">FLEET / GOVERNANCE</span>
          <h3>Agenti operativi</h3>
        </div>
        <span className="agent-registry-count">
          {agents.filter((agent) => agent.enabled).length} live · {agents.length} totali
        </span>
      </div>

      <div className="agent-registry-grid">
        {agents.map((agent) => {
          const lastRun = runs.find((run) => run.agent === agent.id) ?? null;
          const canRun = agent.id === "analista-pnl" && agent.enabled;
          return (
            <article
              className={`agent-card ${agent.enabled ? "enabled" : ""}`}
              key={agent.id}
            >
              <div className="agent-card-top">
                <span className={`agent-status status-${agent.status}`}>
                  <i />
                  {STATUS[agent.status]}
                </span>
                <span className="agent-area">{agent.area}</span>
              </div>

              <div className="agent-card-title">
                <span className="agent-card-orb" />
                <div>
                  <h4>{agent.display_name}</h4>
                  <small>{agent.role}</small>
                </div>
              </div>

              <p>{agent.mission}</p>

              <div className="agent-card-policy">
                <span>MODEL <b>{MODEL[agent.model_tier]}</b></span>
                <span>AUTONOMY <b>L{agent.autonomy}</b></span>
                <span>POLICY <b>{APPROVAL[agent.approval_policy]}</b></span>
                <span>CAP <b>€{agent.max_cost_eur.toFixed(2)}</b></span>
              </div>

              <div className="agent-capabilities">
                {agent.capabilities.slice(0, 3).map((capability) => (
                  <span key={capability}>{capability}</span>
                ))}
              </div>

              <div className="agent-card-foot">
                <div>
                  <small>{agent.trigger_type}{agent.cadence ? ` · ${agent.cadence}` : ""}</small>
                  {lastRun && (
                    <span title={lastRun.summary ?? lastRun.status}>
                      ultima run · {new Date(lastRun.started_at).toLocaleDateString("it-IT", {
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                  )}
                </div>
                {canRun ? (
                  <button
                    className="btn primary agent-run-button"
                    onClick={() => runAgent(agent.id)}
                    disabled={busy}
                  >
                    {busy ? "RUNNING…" : "ESEGUI"}
                  </button>
                ) : (
                  <span className="agent-guard">
                    {agent.enabled ? "managed" : "non attivato"}
                  </span>
                )}
              </div>

              {agent.source_url && (
                <a
                  className="agent-source"
                  href={agent.source_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  pattern {agent.source ?? "esterno"} ↗
                </a>
              )}
            </article>
          );
        })}
      </div>

      {agents.length === 0 && (
        <div className="ai-empty">
          Registry agenti non disponibile. Verifica la connessione Supabase.
        </div>
      )}

      {error && <div className="agent-error">{error}</div>}

      <footer className="agent-registry-foot">
        <span>❓ {questionsOpen} domande aperte</span>
        <span>✋ {proposalsPending} proposte in attesa</span>
        <span>Azioni irreversibili sempre sotto approvazione umana</span>
      </footer>
    </section>
  );
}
