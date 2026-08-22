import Link from "next/link";
import { notFound } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import LiveRefresh from "@/components/LiveRefresh";
import Markdown from "@/components/Markdown";
import RunFlowButton from "@/components/RunFlowButton";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

type Task = {
  id: number; title: string; brief: string | null; status: string; area: string | null;
  agent: string | null; assigned_agent_id: string | null; output: string | null; how: string | null;
  plan_id: number | null; parent_task_id: number | null; depends_on: number[] | null;
  metadata: Record<string, unknown> | null; created_at: string; updated_at: string; done_at: string | null;
};
type Run = {
  id: number; agent: string; status: string; summary: string | null; error: string | null;
  tokens: number | null; cost_eur: number | null; started_at: string; finished_at: string | null;
};
type HRun = {
  id: number; kind: string; route: string | null; model: string | null; status: string;
  input_tokens: number | null; output_tokens: number | null; total_tokens: number | null;
  cost_eur: number | null; input_summary: string | null; output_summary: string | null;
  error: string | null; started_at: string; finished_at: string | null;
};
type Step = { id: number; run_id: number; agent: string; step: string; status: string; detail: Record<string, unknown> | null; started_at: string; finished_at: string | null };

const STATUS: Record<string, string> = {
  todo: "Da fare", in_progress: "In corso", review: "In revisione",
  blocked: "Bloccato", done: "Completato", cancelled: "Cestinato", error: "Errore", success: "Riuscita", running: "In corso",
};

function dur(a: string, b: string | null): string {
  const ms = (b ? new Date(b).getTime() : Date.now()) - new Date(a).getTime();
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
}

export default async function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const BRAND = await brandAttivo();
  const { id } = await params;
  const taskId = Number(id);
  if (!Number.isFinite(taskId)) notFound();

  const supabase = getServerSupabase();
  const tRes = await supabase.from("hermes_tasks").select("*").eq("id", taskId).eq("brand", BRAND).maybeSingle();
  const task = tRes.data as Task | null;
  if (!task) notFound();

  const [subsRes, runsRes, hrunsRes, agentsRes] = await Promise.all([
    supabase.from("hermes_tasks")
      .select("id, title, status, agent, output, metadata, depends_on, created_at, updated_at, done_at").eq("brand", BRAND)
      .eq("parent_task_id", taskId).order("priority"),
    supabase.from("agent_runs").select("id, agent, status, summary, error, tokens, cost_eur, started_at, finished_at").eq("brand", BRAND)
      .eq("task_id", taskId).order("started_at", { ascending: false }),
    supabase.from("hermes_runs")
      .select("id, kind, route, model, status, input_tokens, output_tokens, total_tokens, cost_eur, input_summary, output_summary, error, started_at, finished_at").eq("brand", BRAND)
      .eq("task_id", taskId).order("started_at", { ascending: false }),
    supabase.from("agent_registry").select("id, display_name"),
  ]);

  const subs = (subsRes.data as (Task & { done_at: string | null })[] | null) ?? [];
  const runs = (runsRes.data as Run[] | null) ?? [];
  const hruns = (hrunsRes.data as HRun[] | null) ?? [];
  const agentName = new Map(((agentsRes.data as { id: string; display_name: string }[] | null) ?? []).map((a) => [a.id, a.display_name]));

  // step dettagliati delle run agente
  let steps: Step[] = [];
  if (runs.length > 0) {
    const stRes = await supabase.from("agent_run_steps")
      .select("id, run_id, agent, step, status, detail, started_at, finished_at")
      .in("run_id", runs.map((r) => r.id)).order("started_at");
    steps = (stRes.data as Step[] | null) ?? [];
  }

  // totali: sommo entrambi i registri (esecuzione agente + telemetria LLM)
  const tokAgent = runs.reduce((a, r) => a + Number(r.tokens ?? 0), 0);
  const tokLLM = hruns.reduce((a, r) => a + Number(r.total_tokens ?? 0), 0);
  const costAgent = runs.reduce((a, r) => a + Number(r.cost_eur ?? 0), 0);
  const costLLM = hruns.reduce((a, r) => a + Number(r.cost_eur ?? 0), 0);
  const totalTokens = Math.max(tokAgent, tokLLM);
  const totalCost = Math.max(costAgent, costLLM);
  const runtimeMs = [...runs, ...hruns].reduce((a, r) => {
    const end = r.finished_at ? new Date(r.finished_at).getTime() : Date.now();
    return a + Math.max(0, end - new Date(r.started_at).getTime());
  }, 0);

  // consumo per agente
  const perAgent = new Map<string, { runs: number; tokens: number; cost: number; ms: number; errors: number }>();
  for (const r of runs) {
    const cur = perAgent.get(r.agent) ?? { runs: 0, tokens: 0, cost: 0, ms: 0, errors: 0 };
    cur.runs += 1;
    cur.tokens += Number(r.tokens ?? 0);
    cur.cost += Number(r.cost_eur ?? 0);
    cur.ms += Math.max(0, (r.finished_at ? new Date(r.finished_at).getTime() : Date.now()) - new Date(r.started_at).getTime());
    if (r.status === "error") cur.errors += 1;
    perAgent.set(r.agent, cur);
  }

  return (
    <div className="shell">
      <Sidebar active="Task" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><Link href="/hermes/tasks">Task</Link><span>/</span><span className="cur">#{task.id}</span>
          </div>
          <LiveRefresh intervalMs={15000} />
        </div>

        <div className="td-head">
          <div className="tc-kicker">TASK #{task.id} · {STATUS[task.status] ?? task.status}</div>
          <h1 className="tc-title">{task.title}</h1>
          {task.parent_task_id && (
            <Link className="td-parent" href={`/hermes/tasks/${task.parent_task_id}`}>↑ sottotask di #{task.parent_task_id}</Link>
          )}
          {subs.length > 0 && (
            <div className="td-actions">
              <RunFlowButton taskId={task.id} />
              <span className="td-actions-hint">
                Uno step per chiamata: la sequenza puo durare quanto serve, nessuna richiesta resta appesa.
              </span>
            </div>
          )}
        </div>

        {/* runtime, token, costo: i numeri veri di questo task */}
        <section className="kpis" style={{ marginBottom: 18 }}>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
            <div className="head"><span className="label">Runtime totale</span></div>
            <div className="value">{runtimeMs < 1000 ? "0 s" : dur(new Date(Date.now() - runtimeMs).toISOString(), new Date().toISOString())}</div>
            <div className="detail">{runs.length + hruns.length} esecuzioni registrate</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
            <div className="head"><span className="label">Token</span></div>
            <div className="value">{totalTokens.toLocaleString("it-IT", { useGrouping: true })}</div>
            <div className="detail">input + output</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
            <div className="head"><span className="label">Costo stimato</span></div>
            <div className="value">€ {totalCost.toFixed(4)}</div>
            <div className="detail">prezzi del modello usato</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: subs.length ? "var(--good)" : "var(--ink-muted)" }}>
            <div className="head"><span className="label">Sottotask creati</span></div>
            <div className="value">{subs.length}</div>
            <div className="detail">{subs.filter((s) => s.status === "done").length} completati</div>
          </div>
        </section>

        <div className="td-cols">
          <div className="td-main">
            {task.brief && (
              <section className="ws-card">
                <div className="ws-card-h">Brief · input</div>
                <p className="cr-brief">{task.brief}</p>
              </section>
            )}

            {subs.length > 0 && (
              <section className="ws-card">
                <div className="ws-card-h">Sottotask ({subs.length}) · cosa ha creato</div>
                <div className="td-subs">
                  {subs.map((st, i) => (
                    <div className={`td-sub ${st.status}`} key={st.id}>
                      <span className="td-sub-n">{i + 1}</span>
                      <div className="td-sub-body">
                        <Link className="td-sub-title" href={`/hermes/tasks/${st.id}`}>{st.title}</Link>
                        <div className="td-sub-meta">
                          <span>{agentName.get(st.agent ?? "") ?? st.agent ?? "nessun agente"}</span>
                          <span>· {STATUS[st.status] ?? st.status}</span>
                          {(st.depends_on?.length ?? 0) > 0 && <span>· aspetta #{st.depends_on!.join(", #")}</span>}
                          {st.metadata?.is_final === true && <span className="td-final">· sintesi</span>}
                        </div>
                        {st.output && <div className="td-sub-out">{st.output.slice(0, 240)}{st.output.length > 240 ? "…" : ""}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Chi passa cosa a chi: la delega come dialogo, con input e output */}
            {(subs.length > 0 || runs.length > 0) && (
              <section className="ws-card">
                <div className="ws-card-h">Conversazione tra agenti · chi passa cosa a chi</div>
                <div className="td-talk">
                  <div className="td-turn hermes">
                    <span className="td-who">Hermes</span>
                    <div className="td-bubble">
                      <span className="td-lbl">assegna</span>
                      <p>{task.title}</p>
                      {task.brief && <p className="td-quote">{task.brief.slice(0, 400)}{task.brief.length > 400 ? "…" : ""}</p>}
                    </div>
                  </div>

                  {subs.map((st, i) => {
                    const stRun = runs.find((r) => r.agent === st.agent);
                    return (
                      <div key={st.id}>
                        <div className="td-turn manager">
                          <span className="td-who">{st.metadata?.is_final === true ? "Manager" : "Manager di area"}</span>
                          <div className="td-bubble">
                            <span className="td-lbl">delega step {i + 1} a {agentName.get(st.agent ?? "") ?? st.agent ?? "—"}</span>
                            <p>{st.title}</p>
                            {st.brief && <p className="td-quote">{String(st.brief).slice(0, 300)}{String(st.brief).length > 300 ? "…" : ""}</p>}
                          </div>
                        </div>
                        <div className={`td-turn agent ${st.status}`}>
                          <span className="td-who">{agentName.get(st.agent ?? "") ?? st.agent ?? "—"}</span>
                          <div className="td-bubble">
                            <span className="td-lbl">
                              risponde · {STATUS[st.status] ?? st.status}
                              {stRun && ` · ${(stRun.tokens ?? 0).toLocaleString("it-IT", { useGrouping: true })} tok · € ${Number(stRun.cost_eur ?? 0).toFixed(4)}`}
                            </span>
                            {st.output
                              ? <p>{st.output.slice(0, 700)}{st.output.length > 700 ? "…" : ""}</p>
                              : <p className="td-pending">Non ha ancora consegnato.</p>}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {task.output && (
                    <div className="td-turn hermes final">
                      <span className="td-who">→ Hermes</span>
                      <div className="td-bubble">
                        <span className="td-lbl">risposta completa ricomposta</span>
                        <p>{task.output.slice(0, 600)}{task.output.length > 600 ? "…" : ""}</p>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {task.output && (
              <section className="ws-card">
                <div className="ws-card-h">Output · risultato consegnato</div>
                <Markdown className="td-output">{task.output}</Markdown>
              </section>
            )}

            <section className="ws-card">
              <div className="ws-card-h">Esecuzioni ({runs.length + hruns.length})</div>
              {runs.length === 0 && hruns.length === 0 && (
                <p className="cr-brief">Nessuna esecuzione registrata per questo task.</p>
              )}
              {runs.map((r) => {
                const rSteps = steps.filter((s) => s.run_id === r.id);
                return (
                  <div className={`td-run ${r.status}`} key={`a${r.id}`}>
                    <div className="td-run-top">
                      <span className={`af-run-dot ${r.status}`} />
                      <strong>{agentName.get(r.agent) ?? r.agent}</strong>
                      <span className="td-run-kind">esecuzione agente</span>
                      <span className="td-run-state">{STATUS[r.status] ?? r.status}</span>
                      <span className="td-run-num">{dur(r.started_at, r.finished_at)} · {(r.tokens ?? 0).toLocaleString("it-IT", { useGrouping: true })} tok · € {Number(r.cost_eur ?? 0).toFixed(4)}</span>
                    </div>
                    {r.summary && <div className="td-run-block"><span className="af-run-lbl">OUTPUT</span><p>{r.summary}</p></div>}
                    {r.error && <div className="td-run-block err"><span className="af-run-lbl">ERRORE REALE</span><p>{r.error}</p></div>}
                    {rSteps.length > 0 && (
                      <div className="td-steps">
                        {rSteps.map((s) => (
                          <div className="td-step" key={s.id}>
                            <i className={`cr-dot ${s.status === "done" ? "good" : s.status === "error" ? "bad" : "live"}`} />
                            <span>{s.step}</span>
                            <span className="td-step-state">{STATUS[s.status] ?? s.status}</span>
                            <span className="td-step-dur">{dur(s.started_at, s.finished_at)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {hruns.map((r) => (
                <div className={`td-run ${r.status}`} key={`h${r.id}`}>
                  <div className="td-run-top">
                    <span className={`af-run-dot ${r.status === "success" ? "done" : r.status}`} />
                    <strong>{r.kind}</strong>
                    <span className="td-run-kind">{r.model ?? "modello n/d"}</span>
                    <span className="td-run-state">{STATUS[r.status] ?? r.status}</span>
                    <span className="td-run-num">
                      {dur(r.started_at, r.finished_at)} · in {r.input_tokens ?? 0} / out {r.output_tokens ?? 0} · € {Number(r.cost_eur ?? 0).toFixed(4)}
                    </span>
                  </div>
                  {r.input_summary && <div className="td-run-block"><span className="af-run-lbl">INPUT</span><p>{r.input_summary}</p></div>}
                  {r.output_summary && <div className="td-run-block"><span className="af-run-lbl">OUTPUT</span><p>{r.output_summary}</p></div>}
                  {r.error && <div className="td-run-block err"><span className="af-run-lbl">ERRORE</span><p>{r.error}</p></div>}
                </div>
              ))}
            </section>
          </div>

          <aside className="td-side">
            <section className="ws-card">
              <div className="ws-card-h">Consumo per agente</div>
              {perAgent.size === 0 ? (
                <p className="cr-brief">Nessun agente ha ancora lavorato su questo task.</p>
              ) : [...perAgent.entries()].map(([aid, v]) => (
                <div className="td-agent" key={aid}>
                  <div className="td-agent-name">{agentName.get(aid) ?? aid}</div>
                  <div className="td-agent-nums">
                    <span>{v.runs} run</span>
                    <span>{dur(new Date(Date.now() - v.ms).toISOString(), new Date().toISOString())}</span>
                    <span>{v.tokens.toLocaleString("it-IT", { useGrouping: true })} tok</span>
                    <span>€ {v.cost.toFixed(4)}</span>
                  </div>
                  {v.errors > 0 && <div className="td-agent-err">{v.errors} fallite</div>}
                </div>
              ))}
            </section>

            <section className="ws-card">
              <div className="ws-card-h">Dettagli</div>
              <div className="td-meta">
                <div><span>Area</span><strong>{task.area ?? "—"}</strong></div>
                <div><span>Agente</span><strong>{agentName.get(task.assigned_agent_id ?? task.agent ?? "") ?? task.agent ?? "—"}</strong></div>
                <div><span>Creato</span><strong>{new Date(task.created_at).toLocaleString("it-IT")}</strong></div>
                <div><span>Aggiornato</span><strong>{new Date(task.updated_at).toLocaleString("it-IT")}</strong></div>
                {task.done_at && <div><span>Completato</span><strong>{new Date(task.done_at).toLocaleString("it-IT")}</strong></div>}
                {Array.isArray(task.metadata?.delegation_chain) && (
                  <div><span>Delega</span><strong>{(task.metadata.delegation_chain as string[]).join(" → ")}</strong></div>
                )}
              </div>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
