"use client";

import { useState } from "react";

type RecentPlan = { id: number; name: string; description: string | null; status: string };
type Step = { id: number; title: string; status: string; agent?: string | null; deliverable?: string | null; error?: string | null; cost?: number; tokens?: number; created?: string | null };

const STATUS_LABEL: Record<string, string> = {
  todo: "in coda", in_progress: "in corso", review: "in revisione", blocked: "bloccato", done: "fatto",
};
const MAX_ITERS = 12; // guardia anti-loop
const eur4 = (n: number) => "€ " + (n ?? 0).toFixed(4);

export default function Autopilot({ recentPlans, autonomy: initialAutonomy }: { recentPlans: RecentPlan[]; autonomy: string }) {
  const [autonomy, setAutonomy] = useState(initialAutonomy);
  const [planCost, setPlanCost] = useState(0);
  const [planTokens, setPlanTokens] = useState(0);
  const [goal, setGoal] = useState("");
  const [autoRun, setAutoRun] = useState(true);
  const [phase, setPhase] = useState<"idle" | "planning" | "running" | "done">("idle");
  const [planId, setPlanId] = useState<number | null>(null);
  const [planName, setPlanName] = useState("");
  const [planDesc, setPlanDesc] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);

  function addLog(s: string) { setLog((l) => [s, ...l].slice(0, 40)); }

  async function post(url: string, body: unknown) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r.json();
  }

  async function toggleAutonomy() {
    const next = autonomy === "testing" ? "guarded" : "testing";
    setAutonomy(next);
    const j = await post("/api/hermes/config", { autonomy: next });
    if (!j.ok) setAutonomy(autonomy); // rollback in caso d'errore
  }

  async function plan() {
    const g = goal.trim();
    if (!g || phase === "planning" || phase === "running") return;
    setErr(null); setSteps([]); setPlanId(null); setLog([]); setPhase("planning");
    addLog("Hermes sta scomponendo l'obiettivo in un piano…");
    const j = await post("/api/hermes/orchestrate/plan", { goal: g });
    if (!j.ok) { setErr(j.error ?? "Pianificazione fallita"); setPhase("idle"); return; }
    setPlanId(j.plan_id); setPlanName(j.plan_name ?? ""); setPlanDesc(j.plan_description ?? "");
    setSteps(((j.tasks as { id: number; title: string }[]) ?? []).map((t) => ({ id: t.id, title: t.title, status: "todo" })));
    addLog(`Piano "${j.plan_name}" creato con ${(j.tasks ?? []).length} task.`);
    if (autoRun) await runAll(j.plan_id);
    else setPhase("done");
  }

  async function runAll(pid: number) {
    setPhase("running");
    // ritenta eventuali task bloccati da run precedenti
    await post("/api/hermes/orchestrate/reset", { plan_id: pid });
    for (let i = 0; i < MAX_ITERS; i++) {
      addLog("Eseguo il prossimo task…");
      const j = await post("/api/hermes/orchestrate/step", { plan_id: pid });
      if (j.done && !j.task_id) { addLog("Piano completato."); break; }
      if (j.task_id) {
        setSteps((prev) => prev.map((s) => s.id === j.task_id
          ? { ...s, status: j.ok ? (j.status ?? "done") : "blocked", agent: j.agent_id, deliverable: j.deliverable, error: j.ok ? null : (j.error ?? "errore"), cost: Number(j.task_cost_eur ?? 0), tokens: Number(j.task_tokens ?? 0), created: j.created_agent ?? null }
          : s));
        if (typeof j.plan_cost_eur === "number") setPlanCost(j.plan_cost_eur);
        if (typeof j.plan_tokens === "number") setPlanTokens(j.plan_tokens);
        if (j.created_agent) addLog(`🆕 Hermes ha creato un nuovo agente: ${j.created_agent}`);
        addLog(j.ok ? `✓ ${j.task_title} → ${j.agent_id} (${STATUS_LABEL[j.status ?? "done"] ?? j.status}) · ${eur4(Number(j.task_cost_eur ?? 0))}` : `✗ ${j.task_title}: ${j.error}`);
      }
      if (!j.ok && !j.task_id) { setErr(j.error ?? "Step fallito"); break; }
      if (j.remaining === 0 || j.done) { addLog("Piano completato."); break; }
    }
    setPhase("done");
  }

  async function resume(pid: number) {
    setPlanId(pid); setErr(null);
    // ricostruisci gli step dal DB non è necessario: eseguo e basta
    setSteps([]); setLog([]);
    await runAll(pid);
  }

  const busy = phase === "planning" || phase === "running";

  return (
    <div className="ap">
      <section className="ap-hero">
        <div>
          <div className="ap-eyebrow">Hermes · autopilot</div>
          <h1>Dai un obiettivo, Hermes esegue</h1>
          <p>Descrivi cosa vuoi ottenere. Hermes lo scompone in un piano, <strong>crea o sceglie gli agenti</strong> che servono e li fa lavorare task dopo task — tutto tracciato nel playground, con il costo in token di ogni azione.</p>
        </div>
        <button className={`ap-auto ${autonomy}`} onClick={toggleAutonomy} title="Cambia livello di autonomia">
          <span className="ap-auto-dot" />
          <span>
            <strong>Autonomia: {autonomy === "testing" ? "testing" : "guarded"}</strong>
            <span>{autonomy === "testing" ? "i task si chiudono da soli, allinei dopo" : "le consegne passano in review"}</span>
          </span>
        </button>
      </section>

      {err && <div className="af-banner err" style={{ marginBottom: 14 }}>{err}</div>}

      <section className="af-panel">
        <div className="af-panel-head"><h3>Obiettivo</h3></div>
        <textarea className="af-textarea" value={goal} onChange={(e) => setGoal(e.target.value)} disabled={busy}
          placeholder="Es. Prepara il lancio della campagna per il pain point 'russare rovina il sonno del partner': angle, prelander e 3 script UGC allineati alla Bibbia." />
        <label className="af-check"><input type="checkbox" checked={autoRun} onChange={(e) => setAutoRun(e.target.checked)} disabled={busy} /> esegui subito il piano (altrimenti solo pianifica)</label>
        <button className="af-btn primary" onClick={plan} disabled={busy || !goal.trim()}>
          {phase === "planning" ? "Pianifico…" : phase === "running" ? "In esecuzione…" : "Genera piano ed esegui"}
        </button>
      </section>

      {(steps.length > 0 || planName) && (
        <section className="af-panel" style={{ marginTop: 16 }}>
          <div className="af-panel-head">
            <h3>{planName || "Piano"}</h3>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {planCost > 0 && <span className="ap-plancost">{planTokens.toLocaleString("it-IT", { useGrouping: true })} token · {eur4(planCost)}</span>}
              {planId && phase === "done" && steps.some((s) => s.status === "todo") && (
                <button className="af-btn" style={{ margin: 0 }} onClick={() => planId && runAll(planId)}>Riprendi</button>
              )}
            </div>
          </div>
          {planDesc && <p className="af-hint">{planDesc}</p>}
          <div className="ap-steps">
            {steps.map((s, i) => (
              <div key={s.id} className={`ap-step ${s.status}`}>
                <div className="ap-step-top">
                  <span className="ap-num">{i + 1}</span>
                  <span className="ap-step-title">{s.title}</span>
                  {typeof s.cost === "number" && s.cost > 0 && <span className="ap-cost">{s.tokens?.toLocaleString("it-IT", { useGrouping: true })} tok · {eur4(s.cost)}</span>}
                  <span className={`ap-badge ${s.status}`}>{STATUS_LABEL[s.status] ?? s.status}</span>
                </div>
                {s.agent && <div className="ap-step-agent">agente: {s.agent}{s.created ? " · 🆕 creato ora da Hermes" : ""}</div>}
                {s.error && <div className="ap-step-err">{s.error}</div>}
                {s.deliverable && <div className="ap-step-out">{s.deliverable}{s.deliverable.length >= 400 ? "…" : ""}</div>}
              </div>
            ))}
          </div>
          {steps.some((s) => s.status === "review" || s.status === "done") && (
            <p className="af-hint" style={{ marginTop: 10 }}>
              Gli output completi sono nei task (Hermes → Tasks); token e costo di ogni azione nel playground / Esecuzioni.{" "}
              {autonomy === "testing"
                ? "In autonomia testing i task si chiudono da soli: dai il tuo allineamento a fine task col feedback (rating/nota), e l'Officina allena l'agente su quello."
                : "Le consegne restano in revisione: approva o correggi tu."}
            </p>
          )}
        </section>
      )}

      {log.length > 0 && (
        <section className="af-panel" style={{ marginTop: 16 }}>
          <div className="af-panel-head"><h3>Diario</h3></div>
          <div className="ap-log">{log.map((l, i) => <div key={i} className="ap-log-line">{l}</div>)}</div>
        </section>
      )}

      {recentPlans.length > 0 && steps.length === 0 && (
        <section className="af-panel" style={{ marginTop: 16 }}>
          <div className="af-panel-head"><h3>Piani recenti</h3></div>
          <div className="ap-recent">
            {recentPlans.map((p) => (
              <div key={p.id} className="ap-recent-item">
                <div><strong>{p.name}</strong><span>{p.description}</span></div>
                <button className="af-link" onClick={() => resume(p.id)} disabled={busy}>Riprendi</button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
