"use client";

import { useState } from "react";

export type TraceRun = {
  id: number;
  kind: string;
  route: string | null;
  model: string | null;
  status: string;
  input_summary: string | null;
  output_summary: string | null;
  error: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  cost_eur: number | null;
  started_at: string;
  finished_at: string | null;
};

export type TraceTask = {
  id: number;
  title: string;
  brief: string | null;
  status: string;
  area: string | null;
  plan_name: string | null;
  depends_on: number[];
  flow_kind: string | null;
  agent_id: string | null;
  delegation_chain?: string[];
  subtasks?: { id: number; title: string; status: string; agent: string | null; is_final: boolean }[];
  agent_name: string | null;
  agent_role: string | null;
  output: string | null;
  updated_at: string;
  runs: TraceRun[];
};

export type AgentStep = {
  id: number;
  step: string;
  area: string;
  status: string;
  detail: Record<string, unknown> | null;
  started_at: string;
  finished_at: string | null;
};

export type AgentExecution = {
  id: number;
  task_id: number | null;
  agent: string;
  status: string;
  summary: string | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
  steps: AgentStep[];
};

type Props = { traces: TraceTask[]; agentExecutions: AgentExecution[] };

const STATUS: Record<string, string> = {
  todo: "Da fare", in_progress: "In corso", blocked: "Bloccato", review: "In revisione",
  done: "Completato", running: "In corso", success: "Riuscito", error: "Errore",
};

function tone(status: string) {
  if (status === "error" || status === "blocked") return "bad";
  if (status === "success" || status === "done") return "good";
  if (status === "running" || status === "in_progress") return "live";
  return "idle";
}

function duration(start: string, finish: string | null) {
  const ms = Math.max(0, new Date(finish ?? Date.now()).getTime() - new Date(start).getTime());
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`;
  return `${Math.round(ms / 60_000)}m`;
}

function latestRun(task: TraceTask, kind?: string) {
  return task.runs.find((run) => !kind || run.kind === kind) ?? null;
}

// nomi brevi per la catena di delega mostrata nella tappa 3
const AGENT_SHORT: Record<string, string> = {
  orchestratore: "Hermes",
  "marketing-manager": "Marketing Mgr",
  "commerce-manager": "Commerce Mgr",
  "knowledge-manager": "Knowledge Mgr",
  "finance-manager": "Finance Mgr",
  "ops-manager": "Ops Mgr",
};

export default function PlaygroundControlRoom({ traces, agentExecutions }: Props) {
  const [openTask, setOpenTask] = useState<number | null>(traces[0]?.id ?? null);
  const running = traces.filter((task) => task.status === "in_progress").length;
  const blocked = traces.filter((task) => task.status === "blocked").length;
  const errors = traces.filter((task) => task.runs.some((run) => run.status === "error")).length;

  const gaps = traces.flatMap((task) => {
    const found: { key: string; severity: "bad" | "warn"; title: string; detail: string }[] = [];
    const run = latestRun(task, "agent-run");
    if (!task.agent_id && task.depends_on.length === 0) found.push({ key: `${task.id}-agent`, severity: "bad", title: `#${task.id} senza agente`, detail: "Hermes non può delegare finché non assegna un agente reale e abilitato." });
    if (!task.agent_id && task.depends_on.length > 0) found.push({ key: `${task.id}-agent-flow`, severity: "warn", title: `Agente in creazione per #${task.id}`, detail: `Agent Smith sta lavorando tramite task ${task.depends_on.map((id) => `#${id}`).join(", ")}.` });
    if (task.status === "blocked") found.push({ key: `${task.id}-blocked`, severity: "bad", title: `#${task.id} bloccato`, detail: run?.error ?? "Manca una causa registrata: questo è già un buco di osservabilità." });
    if (run?.status === "error") found.push({ key: `${task.id}-error`, severity: "bad", title: `Run fallita su #${task.id}`, detail: run.error ?? "Errore senza dettaglio." });
    if (task.status === "in_progress" && !run) found.push({ key: `${task.id}-run`, severity: "warn", title: `#${task.id} in corso senza agent-run`, detail: "Lo stato è attivo ma non esiste ancora una run dell'agente: possibile stallo o routing incompleto." });
    if (task.status === "done" && !task.output?.trim()) found.push({ key: `${task.id}-output`, severity: "warn", title: `#${task.id} done senza output`, detail: "Il database dichiara completato il task, ma manca il deliverable verificabile." });
    return found;
  });

  return (
    <main className="cr-root">
      <style>{`
        .cr-root{position:fixed;inset:0;z-index:1;padding:72px 24px 28px 368px;overflow:auto;background:radial-gradient(circle at 65% 0,rgba(53,208,127,.07),transparent 42%),var(--bg,#07090d);color:var(--ink,#e6e9f0)}
        .cr-head{display:flex;justify-content:space-between;gap:16px;align-items:end;margin-bottom:16px}.cr-head h1{font-size:24px;margin:0}.cr-head p{margin:4px 0 0;color:var(--ink-muted,#7d8590);font-size:12px}
        .cr-live{display:flex;align-items:center;gap:7px;font-size:12px;color:var(--good,#35d07f)}.cr-live i{width:8px;height:8px;border-radius:50%;background:currentColor;box-shadow:0 0 14px currentColor;animation:crpulse 1.3s infinite}
        .cr-metrics{display:grid;grid-template-columns:repeat(4,minmax(110px,1fr));gap:10px;margin-bottom:14px}.cr-metric,.cr-card,.cr-gaps,.cr-exec{border:1px solid var(--border,#232a36);background:color-mix(in srgb,var(--bg-deep,#0d1017) 94%,transparent);border-radius:14px}
        .cr-metric{padding:12px 14px}.cr-metric span{font-size:10px;color:var(--ink-muted,#7d8590);text-transform:uppercase;letter-spacing:.08em}.cr-metric strong{display:block;font-size:22px;margin-top:3px}
        .cr-grid{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(280px,.8fr);gap:14px;align-items:start}.cr-list{display:grid;gap:10px}.cr-card{overflow:hidden}.cr-card>button{width:100%;border:0;background:transparent;color:inherit;text-align:left;padding:14px;cursor:pointer}
        .cr-title{display:flex;gap:10px;align-items:center}.cr-id{font:11px ui-monospace,SFMono-Regular,monospace;color:var(--ink-muted,#7d8590)}.cr-title strong{font-size:14px}.cr-plan{margin-left:auto;font-size:10px;color:var(--ink-muted,#7d8590)}
        .cr-flow{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-top:12px}.cr-stage{position:relative;padding:9px;border:1px solid var(--border,#232a36);border-radius:10px;min-height:60px}.cr-stage:not(:last-child):after{content:"→";position:absolute;right:-9px;top:20px;color:var(--ink-muted,#7d8590);z-index:2}.cr-stage small{display:block;color:var(--ink-muted,#7d8590);font-size:9px;text-transform:uppercase;letter-spacing:.07em}.cr-stage b{display:block;font-size:11px;margin-top:5px;line-height:1.3}.cr-stage em{font-style:normal;font-size:9px;color:var(--ink-muted,#7d8590)}
        .cr-stage.good{border-color:color-mix(in srgb,var(--good,#35d07f) 50%,var(--border,#232a36))}.cr-stage.bad{border-color:color-mix(in srgb,var(--bad,#ff6b6b) 65%,var(--border,#232a36));background:color-mix(in srgb,var(--bad,#ff6b6b) 7%,transparent)}.cr-stage.live{border-color:var(--good,#35d07f);box-shadow:0 0 18px rgba(53,208,127,.08)}
        .cr-detail{border-top:1px solid var(--border,#232a36);padding:14px;background:rgba(0,0,0,.14)}.cr-brief{font-size:11px;line-height:1.55;color:var(--ink-muted,#a6adb8);white-space:pre-wrap}.cr-run{display:grid;grid-template-columns:9px minmax(0,1fr) auto;gap:8px;padding:9px 0;border-top:1px solid rgba(125,133,144,.15)}.cr-dot{width:8px;height:8px;border-radius:50%;margin-top:4px;background:var(--ink-muted,#7d8590)}.cr-dot.good{background:var(--good,#35d07f)}.cr-dot.bad{background:var(--bad,#ff6b6b)}.cr-dot.live{background:var(--warn,#f5b74e)}.cr-run strong{font-size:11px}.cr-run p{font-size:10px;color:var(--ink-muted,#7d8590);margin:3px 0;white-space:pre-wrap}.cr-run time{font-size:9px;color:var(--ink-muted,#7d8590)}
        .cr-side{display:grid;gap:12px;position:sticky;top:72px}.cr-gaps,.cr-exec{padding:14px}.cr-side h2{font-size:13px;margin:0 0 10px}.cr-gap{padding:10px;border-radius:10px;background:rgba(255,255,255,.025);border-left:3px solid var(--warn,#f5b74e);margin-top:8px}.cr-gap.bad{border-left-color:var(--bad,#ff6b6b)}.cr-gap strong{font-size:11px}.cr-gap p{font-size:10px;line-height:1.4;color:var(--ink-muted,#7d8590);margin:3px 0 0}
        .cr-agent-run{padding:9px 0;border-top:1px solid rgba(125,133,144,.15)}.cr-agent-run strong{font-size:11px}.cr-step{display:flex;gap:7px;margin-top:6px;font-size:10px;color:var(--ink-muted,#7d8590)}.cr-step i{width:6px;height:6px;border-radius:50%;background:var(--ink-muted,#7d8590);margin-top:4px}.cr-step i.good{background:var(--good,#35d07f)}.cr-step i.bad{background:var(--bad,#ff6b6b)}.cr-step i.live{background:var(--warn,#f5b74e)}
        @keyframes crpulse{50%{opacity:.35}}@media(max-width:1100px){.cr-root{padding-left:92px}.cr-grid{grid-template-columns:1fr}.cr-side{position:static}.cr-flow{grid-template-columns:1fr 1fr}.cr-stage:after{display:none}}@media(max-width:700px){.cr-root{padding:70px 12px 20px}.cr-metrics{grid-template-columns:1fr 1fr}.cr-flow{grid-template-columns:1fr}}
      `}</style>
      <header className="cr-head">
        <div><h1>Hermes Control Room</h1><p>Dal piano al risultato: agente scelto, attività reale, costi, errori e buchi da migliorare.</p></div>
        <div className="cr-live"><i /> aggiornamento live ogni 15s</div>
      </header>
      <section className="cr-metrics" aria-label="Riepilogo operativo">
        {[["Task visibili", traces.length], ["In esecuzione", running], ["Bloccati", blocked], ["Buchi rilevati", gaps.length]].map(([label, value]) => <div className="cr-metric" key={label}><span>{label}</span><strong>{value}</strong></div>)}
      </section>
      <div className="cr-grid">
        <section className="cr-list" aria-label="Flussi task">
          {traces.length === 0 && (
            <div className="cr-empty">
              <h3>Nessun task in pipeline</h3>
              <p>
                Dai un obiettivo a Hermes dalla chat: costruisce il piano, delega al manager di area
                e qui vedi il flusso passo per passo, con agente, costi ed errori reali.
              </p>
            </div>
          )}
          {traces.map((task) => {
            const route = latestRun(task, "agent-route");
            const run = latestRun(task, "agent-run");
            const verify = task.output?.trim() ? "Output salvato" : task.status === "done" ? "Output mancante" : "In attesa";
            const isWorking = task.status === "in_progress" || run?.status === "running";
            return (
              <article className={`cr-card ${isWorking ? "working" : ""}`} key={task.id}>
                <button type="button" onClick={() => setOpenTask((id) => id === task.id ? null : task.id)} aria-expanded={openTask === task.id}>
                  <div className="cr-title"><span className={`cr-plus ${openTask === task.id ? "open" : ""}`}>{openTask === task.id ? "−" : "+"}</span><a className="cr-id cr-id-link" href={`/hermes/tasks/${task.id}`} onClick={(e) => e.stopPropagation()}>#{task.id}</a><strong>{task.title}</strong>{isWorking && <span className="cr-working-tag">● sta lavorando</span>}<span className="cr-plan">{task.plan_name ?? "Task diretto"}</span></div>
                  <div className="cr-flow">
                    <div className="cr-stage good"><small>1 · Orchestrator</small><b>Hermes</b><em>ha creato/delegato</em></div>
                    <div className={`cr-stage ${tone(task.status)}`}><small>2 · Task</small><b>{STATUS[task.status] ?? task.status}</b><em>{task.depends_on.length ? `dipende da ${task.depends_on.map((id) => `#${id}`).join(", ")}` : `area ${task.area ?? "—"}`}</em></div>
                    <div className={`cr-stage ${task.agent_id ? "good" : task.depends_on.length ? "live" : "bad"}`}><small>3 · Chi lo esegue</small><b>{task.agent_name ?? task.agent_id ?? (task.depends_on.length ? "AGENT SMITH" : "NESSUN AGENTE")}</b><em>{task.agent_role ?? (task.depends_on.length ? "sta creando lo specialista" : "assegnazione mancante")}</em>{(task.delegation_chain?.length ?? 0) > 1 && (<span className="cr-chain">{task.delegation_chain!.map((step, i) => (<span key={step + i} className={`cr-chain-node ${i === task.delegation_chain!.length - 1 ? "last" : ""}`}>{AGENT_SHORT[step] ?? step}</span>))}</span>)}</div>
                    <div className={`cr-stage ${tone(run?.status ?? route?.status ?? "idle")}`}><small>4 · Esecuzione</small><b>{run ? STATUS[run.status] ?? run.status : route ? "Routing completato" : "Mai avviata"}</b><em>{run?.model ?? route?.model ?? "nessun modello"}</em></div>
                    <div className={`cr-stage ${task.output?.trim() ? "good" : task.status === "done" ? "bad" : "idle"}`}><small>5 · Verifica</small><b>{verify}</b><em>{task.output?.trim() ? "deliverable disponibile" : "nessuna prova finale"}</em></div>
                  </div>
                </button>
                {openTask === task.id && <div className="cr-detail">
                  {task.brief && <p className="cr-brief">{task.brief}</p>}
                  {(task.subtasks?.length ?? 0) > 0 && (
                    <div className="cr-subs">
                      <div className="cr-subs-h">Sottotask ({task.subtasks!.length}) — lavori stretti, una chiamata breve ciascuno</div>
                      {task.subtasks!.map((st) => (
                        <div className={`cr-sub ${st.status} ${st.is_final ? "final" : ""}`} key={st.id}>
                          <i className={`cr-dot ${tone(st.status)}`} />
                          <span className="cr-sub-title">{st.title}</span>
                          <span className="cr-sub-agent">{st.agent ?? "nessun agente"}</span>
                          <span className="cr-sub-state">{STATUS[st.status] ?? st.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {task.runs.length === 0 ? <p className="cr-brief">Nessuna route o esecuzione registrata.</p> : task.runs.map((item) => (
                    <div className="cr-run" key={item.id}>
                      <i className={`cr-dot ${tone(item.status)}`} />
                      <div><strong>{item.kind} · {STATUS[item.status] ?? item.status}</strong><p>{item.error ?? item.output_summary ?? item.input_summary ?? "Nessun dettaglio registrato."}</p><p>{item.route ?? "route non registrata"} · {item.model || "modello non registrato"} · {item.total_tokens ?? 0} token · € {Number(item.cost_eur ?? 0).toFixed(4)}</p></div>
                      <time>{duration(item.started_at, item.finished_at)}</time>
                    </div>
                  ))}
                </div>}
              </article>
            );
          })}
        </section>
        <aside className="cr-side">
          <section className="cr-gaps"><h2>Buchi da migliorare ({gaps.length})</h2>{gaps.length === 0 ? <p className="cr-brief">Nessun buco evidente nei task visibili.</p> : gaps.map((gap) => <div className={`cr-gap ${gap.severity}`} key={gap.key}><strong>{gap.title}</strong><p>{gap.detail}</p></div>)}</section>
          <section className="cr-exec"><h2>Step operativi degli agenti</h2>{agentExecutions.length === 0 ? <p className="cr-brief">I runner precedenti non registravano step granulari. Le nuove esecuzioni li mostreranno qui.</p> : agentExecutions.slice(0, 6).map((execution) => <div className="cr-agent-run" key={execution.id}><strong>{execution.agent} · {STATUS[execution.status] ?? execution.status}</strong>{execution.error && <p className="cr-brief">{execution.error}</p>}{execution.steps.map((step) => <div className="cr-step" key={step.id}><i className={tone(step.status)} /><span>{step.step} · {STATUS[step.status] ?? step.status}</span></div>)}</div>)}</section>
        </aside>
      </div>
    </main>
  );
}
