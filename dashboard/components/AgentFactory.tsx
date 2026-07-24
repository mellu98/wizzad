"use client";

import { useState } from "react";
import type { AgentCard, AgentRun } from "@/app/hermes/agenti/page";

type Task = { id: number; title: string; agent: string | null; status: string };
type Ver = { version: number; note: string | null; created_at: string };

const TIER_LABEL: Record<string, string> = { fast: "veloce", balanced: "bilanciato", reasoning: "ragionamento", vision: "visione" };
const POLICY_LABEL: Record<string, string> = { observe: "osserva", recommend: "raccomanda", approve: "chiede ok", auto_safe: "auto (sicuro)" };
const BY_LABEL: Record<string, string> = { ceo: "CEO", hermes: "Hermes", "agent-smith": "Officina" };
const RUN_LABEL: Record<string, string> = { running: "In corso", done: "Riuscita", error: "Fallita" };

export default function AgentFactory({ agents, tasks, versionsByAgent, runsByAgent }: {
  agents: AgentCard[]; tasks: Task[]; versionsByAgent: Record<string, Ver[]>;
  runsByAgent: Record<string, AgentRun[]>;
}) {
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // crea
  const [need, setNeed] = useState("");
  // router
  const [taskId, setTaskId] = useState<number | "">("");
  const [autonomous, setAutonomous] = useState(true);
  const [routeOut, setRouteOut] = useState<string | null>(null);
  // editor per agente
  const [openId, setOpenId] = useState<string | null>(null);
  const [openRuns, setOpenRuns] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});

  async function call(url: string, body: unknown, key: string): Promise<Record<string, unknown> | null> {
    setBusy(key); setMsg(null);
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Errore");
      return j;
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
      return null;
    } finally { setBusy(null); }
  }

  async function design() {
    if (!need.trim()) return;
    const j = await call("/api/hermes/agents/design", { need }, "design");
    if (j) {
      setMsg({ kind: "ok", text: j.reused ? `Nessun nuovo agente: riuso "${j.reused}" (già copre il bisogno).` : `Nuovo agente creato: ${j.agent_id}. Parte spento — attivalo qui sotto.` });
      setNeed(""); setTimeout(() => location.reload(), 1200);
    }
  }
  async function route() {
    if (!taskId) return;
    const j = await call("/api/hermes/agents/route", { task_id: taskId, autonomous }, "route");
    if (j) {
      const parts: string[] = [];
      if (j.agent_id) parts.push(`Assegnato a "${j.agent_id}" (confidenza ${j.confidence}).`);
      else parts.push("Nessun agente adatto tra quelli attivi.");
      if (j.reason) parts.push(String(j.reason));
      if (j.spawned) parts.push(`L'Officina ha progettato un nuovo agente: ${j.spawned} (spento).`);
      else if (j.need_new_agent) parts.push("Serve un nuovo agente: usa 'Crea agente' col brief suggerito.");
      setRouteOut(parts.join(" "));
      if (j.agent_id || j.spawned) setTimeout(() => location.reload(), 1600);
    }
  }
  async function toggle(a: AgentCard) {
    const j = await call("/api/hermes/agents/update", { id: a.id, action: "toggle", enabled: !a.enabled }, "tog-" + a.id);
    if (j) location.reload();
  }
  async function train(a: AgentCard) {
    const j = await call("/api/hermes/agents/train", { id: undefined, agent_id: a.id }, "train-" + a.id);
    if (j) { setMsg({ kind: "ok", text: `${a.display_name} allenato → v${j.version}. ${j.changelog ?? ""}` }); setTimeout(() => location.reload(), 1400); }
  }
  async function save(a: AgentCard) {
    const instructions = draft[a.id] ?? a.instructions;
    const j = await call("/api/hermes/agents/update", { id: a.id, action: "save", instructions }, "save-" + a.id);
    if (j) { setMsg({ kind: "ok", text: `Istruzioni salvate → v${j.version}.` }); setTimeout(() => location.reload(), 1000); }
  }
  async function rollback(a: AgentCard, version: number) {
    const j = await call("/api/hermes/agents/update", { id: a.id, action: "rollback", version }, "rb-" + a.id);
    if (j) { setMsg({ kind: "ok", text: `Ripristinato contenuto v${version} → nuova v${j.version}.` }); setTimeout(() => location.reload(), 1000); }
  }
  async function del(a: AgentCard) {
    if (!confirm(`Eliminare l'agente "${a.display_name}"?`)) return;
    const j = await call("/api/hermes/agents/update", { id: a.id, action: "delete" }, "del-" + a.id);
    if (j) location.reload();
  }

  const smith = agents.find((a) => a.id === "agent-smith");
  const roster = agents.filter((a) => a.id !== "agent-smith");
  const activeCount = roster.filter((a) => a.enabled).length;

  return (
    <div className="af">
      <section className="af-hero">
        <div>
          <div className="af-eyebrow">Hermes · autonomia agenti</div>
          <h1>Officina Agenti</h1>
          <p>Hermes progetta agenti specialisti, sceglie quello giusto per ogni task e li <strong>allena sui tuoi feedback</strong>. Un agente = un compito, migliorato nel tempo — niente doppioni.</p>
        </div>
        <div className="af-hero-stats">
          <div><strong>{roster.length}</strong><span>agenti</span></div>
          <div><strong>{activeCount}</strong><span>attivi</span></div>
        </div>
      </section>

      {msg && <div className={msg.kind === "ok" ? "af-banner ok" : "af-banner err"}>{msg.text}</div>}

      <div className="af-cols">
        {/* Crea agente (meta-agente) */}
        <section className="af-panel">
          <div className="af-panel-head">
            <h3>Crea un agente</h3>
            {smith && <span className="af-smith">◆ {smith.display_name}</span>}
          </div>
          <p className="af-hint">Descrivi il bisogno. L&apos;Officina verifica se un agente esistente basta, altrimenti ne progetta uno nuovo (parte spento).</p>
          <textarea className="af-textarea" value={need} onChange={(e) => setNeed(e.target.value)}
            placeholder="Es. Un agente che scrive gli script dei video UGC per ONYX partendo dagli angle vincenti e dalla Bibbia…" />
          <button className="af-btn primary" onClick={design} disabled={busy === "design" || !need.trim()}>
            {busy === "design" ? "Progetto…" : "Progetta agente"}
          </button>
        </section>

        {/* Router */}
        <section className="af-panel">
          <div className="af-panel-head"><h3>Assegna un task</h3></div>
          <p className="af-hint">Hermes sceglie l&apos;agente specialista giusto per il task. Se nessuno è adatto e l&apos;autonomia è attiva, ne progetta uno.</p>
          <select className="af-select" value={taskId} onChange={(e) => setTaskId(e.target.value ? Number(e.target.value) : "")}>
            <option value="">Scegli un task…</option>
            {tasks.map((t) => <option key={t.id} value={t.id}>#{t.id} · {t.title.slice(0, 50)}{t.agent ? ` (→ ${t.agent})` : ""}</option>)}
          </select>
          <label className="af-check"><input type="checkbox" checked={autonomous} onChange={(e) => setAutonomous(e.target.checked)} /> autonomia: crea un agente se serve</label>
          <button className="af-btn" onClick={route} disabled={busy === "route" || !taskId}>{busy === "route" ? "Assegno…" : "Assegna agente"}</button>
          {routeOut && <div className="af-route-out">{routeOut}</div>}
        </section>
      </div>

      {/* Roster */}
      <section className="af-panel" style={{ marginTop: 16 }}>
        <div className="af-panel-head"><h3>Roster agenti</h3><span className="af-count">{roster.length}</span></div>
        <div className="af-roster">
          {roster.length === 0 && <div className="af-empty">Nessun agente ancora. Creane uno qui sopra.</div>}
          {roster.map((a) => {
            const open = openId === a.id;
            const vers = versionsByAgent[a.id] ?? [];
            return (
              <div key={a.id} className={`af-agent ${a.enabled ? "on" : ""}`}>
                <div className="af-agent-top">
                  <div className="af-agent-id">
                    <span className={`af-dot ${a.enabled ? "on" : ""}`} />
                    <div>
                      <div className="af-agent-name">{a.display_name} <span className="af-ver">v{a.version}</span></div>
                      <div className="af-agent-role">{a.role} · area {a.area}</div>
                    </div>
                  </div>
                  <button className={`af-toggle ${a.enabled ? "on" : ""}`} onClick={() => toggle(a)} disabled={busy === "tog-" + a.id}>
                    {a.enabled ? "Attivo" : "Spento"}
                  </button>
                </div>
                <div className="af-agent-mission">{a.mission}</div>
                <div className="af-tags">
                  <span className="af-tag">{TIER_LABEL[a.model_tier] ?? a.model_tier}</span>
                  <span className="af-tag">{POLICY_LABEL[a.approval_policy] ?? a.approval_policy}</span>
                  <span className="af-tag">≤ € {Number(a.max_cost_eur).toFixed(2)}</span>
                  <span className="af-tag muted">creato da {BY_LABEL[a.created_by] ?? a.created_by}</span>
                  {a.skills.map((s) => <span key={s} className="af-tag skill">{s}</span>)}
                </div>
                <div className="af-agent-actions">
                  <button className="af-link" onClick={() => { setOpenId(open ? null : a.id); setDraft((d) => ({ ...d, [a.id]: a.instructions })); }}>{open ? "Chiudi istruzioni" : "Istruzioni"}</button>
                  <button className="af-link" onClick={() => train(a)} disabled={busy === "train-" + a.id}>{busy === "train-" + a.id ? "Alleno…" : "Allena dai feedback"}</button>
                  <button className="af-link" onClick={() => setOpenRuns(openRuns === a.id ? null : a.id)}>
                    {openRuns === a.id ? "Chiudi esecuzioni" : `Esecuzioni (${(runsByAgent[a.id] ?? []).length})`}
                  </button>
                  {a.created_by !== "ceo" && <button className="af-link danger" onClick={() => del(a)} disabled={busy === "del-" + a.id}>Elimina</button>}
                </div>

                {openRuns === a.id && (
                  <div className="af-runs">
                    {(runsByAgent[a.id] ?? []).length === 0 ? (
                      <div className="af-empty">Questo agente non ha ancora eseguito nulla.</div>
                    ) : (runsByAgent[a.id] ?? []).map((r) => (
                      <div className={`af-run ${r.status}`} key={r.id}>
                        <div className="af-run-top">
                          <span className={`af-run-dot ${r.status}`} />
                          <span className="af-run-state">{RUN_LABEL[r.status] ?? r.status}</span>
                          {r.task_id && <span className="af-run-task">task #{r.task_id}</span>}
                          <span className="af-run-cost">
                            {(r.tokens ?? 0).toLocaleString("it-IT")} tok · € {Number(r.cost_eur ?? 0).toFixed(4)}
                          </span>
                          <time>{new Date(r.started_at).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                        </div>
                        {r.summary && (
                          <div className="af-run-block">
                            <span className="af-run-lbl">OUTPUT</span>
                            <p>{r.summary}</p>
                          </div>
                        )}
                        {r.error && (
                          <div className="af-run-block err">
                            <span className="af-run-lbl">ERRORE REALE</span>
                            <p>{r.error}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {open && (
                  <div className="af-editor">
                    <textarea value={draft[a.id] ?? a.instructions} onChange={(e) => setDraft((d) => ({ ...d, [a.id]: e.target.value }))} />
                    {a.feedback_summary && <div className="af-memory"><strong>Memoria di training:</strong> {a.feedback_summary}</div>}
                    <div className="af-editor-actions">
                      <button className="af-btn" onClick={() => save(a)} disabled={busy === "save-" + a.id}>{busy === "save-" + a.id ? "Salvo…" : "Salva istruzioni"}</button>
                      {vers.length > 1 && (
                        <select className="af-select sm" defaultValue="" onChange={(e) => { if (e.target.value) rollback(a, Number(e.target.value)); }}>
                          <option value="">Rollback a…</option>
                          {vers.filter((v) => v.version < a.version).map((v) => <option key={v.version} value={v.version}>v{v.version}{v.note ? ` · ${v.note}` : ""}</option>)}
                        </select>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
