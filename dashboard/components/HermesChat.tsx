"use client";

import { useEffect, useRef, useState } from "react";
import RunFlowButton from "@/components/RunFlowButton";
import Markdown from "@/components/Markdown";

type Plan = { id: number | null; name: string; steps: { title: string }[] };
type TaskFlow = {
  task_id: number; title: string; needed: boolean;
  steps: { id: number; title: string; agent: string | null; is_final: boolean }[];
};
type Msg = { role: string; content: string; err?: boolean; plan?: Plan; done?: boolean; flow?: TaskFlow };

const MAX_ITERS = 12;
const eur4 = (n: number) => "€ " + (n ?? 0).toFixed(4);

export default function HermesChat({ initial, conversationId }: { initial: Msg[]; conversationId: number | null }) {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [convId, setConvId] = useState<number | null>(conversationId);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [executing, setExecuting] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMsgs(initial); setConvId(conversationId); }, [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  // La piattaforma, quando una funzione supera il tempo massimo, risponde con
  // una pagina di errore in testo: r.json() esplodeva con "Unexpected token 'A'".
  // Qui l'errore diventa un messaggio comprensibile invece di un crash.
  async function post(url: string, body: unknown) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const raw = await r.text();
    try {
      return JSON.parse(raw);
    } catch {
      const timeout = r.status === 504 || /timeout|timed out|an error occurred/i.test(raw);
      return {
        ok: false,
        error: timeout
          ? "La richiesta ha superato il tempo massimo. Dammi un obiettivo piu circoscritto: Hermes lo spezza in sottotask piu piccoli."
          : `Risposta non valida dal server (${r.status}).`,
      };
    }
  }

  async function send() {
    const message = text.trim();
    if (!message || busy || executing) return;
    setBusy(true); setText("");
    setMsgs((m) => [...m, { role: "ceo", content: message }]);
    try {
      const j = await post("/api/hermes/chat", { message, conversation_id: convId ?? undefined });
      if (!j.ok) throw new Error(j.error ?? "Errore sconosciuto");
      setMsgs((m) => [...m, { role: "hermes", content: j.reply, plan: j.plan && j.plan.id ? j.plan : undefined, flow: j.task_flow ?? undefined }]);
      if (!convId && j.conversation_id) {
        setConvId(j.conversation_id);
        window.history.replaceState(null, "", "/hermes?c=" + j.conversation_id);
      }
      // conferma dalla chat: Hermes ha deciso di AVVIARE un piano → esegui subito
      if (j.execute_plan_id) {
        setBusy(false);
        await execute({ id: j.execute_plan_id, name: "", steps: [] }, -1);
        return;
      }
    } catch (e) {
      setMsgs((m) => [...m, { role: "hermes", err: true, content: "Non riesco a rispondere: " + (e instanceof Error ? e.message : String(e)) }]);
    } finally { setBusy(false); }
  }

  // aggiorna il contenuto di un messaggio per indice
  function patch(idx: number, content: string, done = false) {
    setMsgs((m) => m.map((x, i) => (i === idx ? { ...x, content, done } : x)));
  }

  async function execute(plan: Plan, planMsgIdx: number) {
    if (!plan.id || executing) return;
    setExecuting(true);
    // marca la proposta come avviata (nasconde i bottoni)
    setMsgs((m) => m.map((x, i) => (i === planMsgIdx ? { ...x, plan: { ...plan, id: null } } : x)));
    let idx = -1;
    setMsgs((m) => { idx = m.length; return [...m, { role: "hermes", content: "▶ Avvio l'esecuzione in autonomia… (segui i task nel Playground)" }]; });
    // ritenta eventuali task rimasti bloccati da run precedenti
    await post("/api/hermes/orchestrate/reset", { plan_id: plan.id });
    const lines = ["▶ Esecuzione in corso — apri il Playground per vedere i task e gli agenti:"];
    for (let i = 0; i < MAX_ITERS; i++) {
      const j = await post("/api/hermes/orchestrate/step", { plan_id: plan.id });
      if (j.task_id) {
        if (j.created_agent) lines.push(`🆕 nuovo agente creato: ${j.created_agent}`);
        lines.push(j.ok
          ? `✓ ${j.task_title} → ${j.agent_id} · ${eur4(Number(j.task_cost_eur ?? 0))}`
          : `✗ ${j.task_title}: ${j.error}`);
        patch(idx, lines.join("\n"));
      }
      if (j.done || j.remaining === 0) break;
      if (!j.ok && !j.task_id) { lines.push("Interrotto: " + (j.error ?? "errore")); patch(idx, lines.join("\n")); break; }
    }
    // report finale
    lines.push("Scrivo il report…"); patch(idx, lines.join("\n"));
    try {
      const rep = await post("/api/hermes/orchestrate/report", { plan_id: plan.id });
      if (rep.ok) {
        patch(idx, lines.slice(0, -1).join("\n"), true);
        setMsgs((m) => [...m, { role: "hermes", content: `**Report**\n\n${rep.report}\n\n_Costo totale piano: ${eur4(Number(rep.cost_eur ?? 0))} · ${Number(rep.tokens ?? 0).toLocaleString("it-IT", { useGrouping: true })} token._`, done: true }]);
      } else {
        patch(idx, lines.join("\n") + "\n(report non disponibile: " + (rep.error ?? "") + ")", true);
      }
    } catch { patch(idx, lines.join("\n"), true); }
    setExecuting(false);
  }

  return (
    <div className="hm-chat">
      <div className="hm-chat-scroll">
        {msgs.length === 0 && !busy && (
          <div style={{ margin: "auto", textAlign: "center", color: "var(--ink-muted)", fontSize: 13 }}>
            <div style={{ fontSize: 26, marginBottom: 6 }}>◈</div>
            Dai un obiettivo a Hermes.<br />Lui propone un piano, tu confermi, e parte in autonomia.
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`hm-msg ${m.role === "ceo" ? "ceo" : ""} ${m.err ? "err" : ""}`}>
            <div className="hm-avatar">{m.role === "ceo" ? "L" : "◈"}</div>
            <div>
              <div className="hm-bubble">
                {m.role === "ceo" || m.err ? m.content : <Markdown>{m.content}</Markdown>}
              </div>
              {m.flow && (
                <div className="hm-flow">
                  <div className="hm-flow-head">
                    Come organizzo il lavoro · task #{m.flow.task_id}
                  </div>
                  <div className="hm-flow-title">{m.flow.title}</div>
                  {m.flow.steps.length > 0 ? (
                    <ol className="hm-flow-steps">
                      {m.flow.steps.map((st) => (
                        <li key={st.id} className={st.is_final ? "final" : ""}>
                          <span className="hm-flow-st">{st.title}</span>
                          <span className="hm-flow-ag">{st.agent ?? "agente da creare"}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <div className="hm-flow-single">
                      Lavoro breve: un solo passaggio, nessuna suddivisione necessaria.
                    </div>
                  )}
                  <div className="hm-flow-actions">
                    <RunFlowButton taskId={m.flow.task_id} compact />
                    <a className="hm-flow-open" href={`/hermes/tasks/${m.flow.task_id}`}>Apri il task →</a>
                  </div>
                </div>
              )}
              {m.plan && m.plan.id && (
                <div className="hm-plan">
                  <div className="hm-plan-head">{m.plan.name ? m.plan.name : "Piano pronto"}{m.plan.steps.length ? ` · ${m.plan.steps.length} step` : ""}</div>
                  {m.plan.steps.length > 0 && <ol className="hm-plan-steps">{m.plan.steps.map((s, k) => <li key={k}>{s.title}</li>)}</ol>}
                  <div className="hm-plan-actions">
                    <button className="hm-plan-go" disabled={executing} onClick={() => execute(m.plan!, i)}>
                      {executing ? "In esecuzione…" : "Approva ed esegui"}
                    </button>
                    <span className="hm-plan-hint">…oppure scrivi cosa cambiare</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
        {(busy || executing) && (
          <div className="hm-msg">
            <div className="hm-avatar">◈</div>
            <div className="hm-bubble hm-typing"><span /><span /><span /></div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="hm-input">
        <input value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") send(); }}
          disabled={executing}
          placeholder={executing ? "Hermes sta lavorando…" : "Dai un obiettivo, chiedi lo stato, correggi la rotta…"} />
        <button className="hm-send" onClick={send} disabled={busy || executing || !text.trim()}>Invia</button>
      </div>
    </div>
  );
}
