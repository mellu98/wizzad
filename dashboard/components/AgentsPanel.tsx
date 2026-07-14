"use client";

import { useState } from "react";

type Run = {
  agent: string;
  status: string;
  summary: string | null;
  started_at: string;
};

type Props = {
  runs: Run[];
  questionsOpen: number;
  proposalsPending: number;
};

const ROSTER: { id: string; name: string; active: boolean }[] = [
  { id: "analista-pnl", name: "Analista P&L", active: true },
  { id: "performance-ads", name: "Performance Ads", active: false },
  { id: "creative-kie", name: "Creative KIE", active: false },
  { id: "competitor-intel", name: "Competitor Intel", active: false },
  { id: "landing-advisor", name: "Landing Advisor", active: false },
  { id: "software-advisor", name: "Software Advisor", active: false },
];

export default function AgentsPanel({ runs, questionsOpen, proposalsPending }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastAnalystRun = runs.find((r) => r.agent === "analista-pnl") ?? null;

  async function runAnalyst() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/agents/analyst", { method: "POST" });
      const json = await r.json();
      if (!json.ok) {
        setError(json.error ?? "Errore sconosciuto");
        setBusy(false);
        return;
      }
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h3>Agenti AI</h3>
      </div>

      {ROSTER.map((a) => (
        <div className="agent-row" key={a.id}>
          <span className={`agent-badge ${a.active ? "on" : "soon"}`}>
            {a.active ? "attivo" : "presto"}
          </span>
          <span style={{ flex: 1 }}>{a.name}</span>
          {a.id === "analista-pnl" && (
            <>
              {lastAnalystRun && (
                <span style={{ fontSize: 11.5, color: "var(--ink-secondary)" }}>
                  {lastAnalystRun.summary ?? lastAnalystRun.status}
                  {" · "}
                  {new Date(lastAnalystRun.started_at).toLocaleDateString("it-IT", {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              )}
              <button className="btn primary" onClick={runAnalyst} disabled={busy}>
                {busy ? "…" : "▶ Esegui analisi"}
              </button>
            </>
          )}
        </div>
      ))}

      {error && (
        <div style={{ fontSize: 12, color: "var(--bad)", marginTop: 8 }}>{error}</div>
      )}

      <div className="agent-row" style={{ borderBottom: "none", marginTop: 4 }}>
        <span style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
          ❓ {questionsOpen} domande aperte · ✋ {proposalsPending} proposte in attesa
        </span>
      </div>
    </div>
  );
}
