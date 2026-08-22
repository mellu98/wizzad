"use client";

// Dock fluttuante sempre presente (in ogni pagina), z-index alto, in basso a
// destra. Tre tab: Note (scratchpad del CEO), Task in run (cosa fa Hermes ora),
// Chat (la STESSA conversazione della pagina /hermes). Si può comprimere ad
// accordion o attenuare al 30% per leggere i dati sotto.

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { sulSito } from "@/lib/sito/rotte";

type Tab = "note" | "task" | "chat";
type Msg = { role: string; content: string; err?: boolean };
type LiveTask = { id: number; title: string; status: string; agent: string | null; updated_at: string };
type LiveRun = {
  id: number; task_id: number | null; kind: string; model: string | null; route: string | null;
  status: string; total_tokens: number | null; cost_eur: number | null; error: string | null;
  started_at: string; finished_at: string | null;
};

const LS_OPEN = "hermes.dock.open.v1";
const LS_TAB = "hermes.dock.tab.v1";
const LS_NOTE = "hermes.dock.note.onyx.v1";

const STATUS_LABEL: Record<string, string> = {
  todo: "Da fare", in_progress: "In corso", review: "In revisione", blocked: "Bloccato", done: "Completato",
};
const RUN_LABEL: Record<string, string> = { running: "In corso", success: "Riuscito", error: "Errore" };

export default function HermesDock() {
  const pathname = usePathname();
  const inVetrina = sulSito(pathname);
  // Chiuso per difetto: aperto copriva il contenuto della pagina sotto.
  // Resta una pastiglia in basso a destra, e lo apri quando ti serve.
  const [open, setOpen] = useState(false);
  const [dim, setDim] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");

  // --- Note (localStorage) ---
  const [note, setNote] = useState("");

  // --- Task live ---
  const [live, setLive] = useState<{ tasks: LiveTask[]; runs: LiveRun[] }>({ tasks: [], runs: [] });

  // --- Chat (stessa conversazione della pagina) ---
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [convId, setConvId] = useState<number | null>(null);
  const [chatLoaded, setChatLoaded] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // ripristina stato dock
  useEffect(() => {
    setOpen(localStorage.getItem(LS_OPEN) === "1");
    const t = localStorage.getItem(LS_TAB) as Tab | null;
    if (t === "note" || t === "task" || t === "chat") setTab(t);
    setNote(localStorage.getItem(LS_NOTE) ?? "");
  }, []);

  function toggleOpen() {
    setOpen((o) => { localStorage.setItem(LS_OPEN, o ? "0" : "1"); return !o; });
  }
  function pickTab(t: Tab) {
    setTab(t); localStorage.setItem(LS_TAB, t);
    if (t !== "chat") setDim(false);
  }
  function onNote(v: string) { setNote(v); localStorage.setItem(LS_NOTE, v); }

  // carica la chat più recente quando serve
  useEffect(() => {
    if (!open || tab !== "chat" || chatLoaded) return;
    (async () => {
      try {
        const r = await fetch("/api/hermes/chat/latest");
        const j = await r.json();
        if (j.ok) {
          setConvId(j.conversation_id ?? null);
          setMsgs(((j.messages as Msg[]) ?? []).map((m) => ({ role: m.role, content: m.content })));
        }
      } catch { /* offline: chat vuota */ }
      finally { setChatLoaded(true); }
    })();
  }, [open, tab, chatLoaded]);

  // polling dei task live mentre il dock è aperto sulla tab task
  useEffect(() => {
    if (!open || tab !== "task") return;
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch("/api/hermes/live");
        const j = await r.json();
        if (alive && j.ok) setLive({ tasks: j.tasks ?? [], runs: j.runs ?? [] });
      } catch { /* ignora */ }
    };
    load();
    const iv = setInterval(load, 8000);
    return () => { alive = false; clearInterval(iv); };
  }, [open, tab]);

  useEffect(() => { if (tab === "chat") endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy, tab]);

  async function send() {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true); setText("");
    setMsgs((m) => [...m, { role: "ceo", content: message }]);
    try {
      const r = await fetch("/api/hermes/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, conversation_id: convId ?? undefined }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Errore sconosciuto");
      setMsgs((m) => [...m, { role: "hermes", content: j.reply }]);
      if (!convId && j.conversation_id) setConvId(j.conversation_id);
    } catch (e) {
      setMsgs((m) => [...m, { role: "hermes", err: true, content: "Non riesco a rispondere: " + (e instanceof Error ? e.message : String(e)) }]);
    } finally { setBusy(false); }
  }

  // Nella pagina della chat di Hermes il dock duplicherebbe la conversazione:
  // li non si mostra (gli hook restano invariati, l'uscita e solo sul render).
  const hidden = pathname === "/hermes";

  const runsByTask = (id: number) => live.runs.filter((r) => r.task_id === id);
  const activeCount = live.tasks.filter((t) => t.status === "in_progress").length;

  if (hidden || inVetrina) return null;

  return (
    <>
      {dim && <button className="hd-restore" onClick={() => setDim(false)} title="Ripristina il dock">◐ mostra dock</button>}
    <div className={`hd ${open ? "open" : "closed"} ${dim ? "dim" : ""}`} data-tab={tab}>
      {/* header sempre interattivo */}
      <div className="hd-head">
        <button className="hd-collapse" onClick={toggleOpen} aria-label={open ? "Comprimi" : "Espandi"}>
          {open ? "⌄" : "⌃"}
        </button>
        <span className="hd-title">
          {tab === "note" ? "Le tue note" : tab === "task" ? "Task in run" : "Hermes"}
        </span>
        <div className="hd-tabs">
          <button className={tab === "note" ? "on" : ""} onClick={() => pickTab("note")}>Note</button>
          <button className={tab === "task" ? "on" : ""} onClick={() => pickTab("task")}>
            Task{activeCount > 0 && <span className="hd-badge">{activeCount}</span>}
          </button>
          <button className={tab === "chat" ? "on" : ""} onClick={() => pickTab("chat")}>Chat</button>
        </div>
        <button className="hd-eye" onClick={() => setDim((d) => !d)} title={dim ? "Ripristina" : "Attenua per leggere sotto"}>
          {dim ? "◐" : "○"}
        </button>
      </div>

      {open && (
        <div className="hd-body">
          {/* NOTE */}
          {tab === "note" && (
            <textarea className="hd-note" value={note} onChange={(e) => onNote(e.target.value)}
              placeholder="Appunti veloci, idee, promemoria… (salvati su questo dispositivo)" />
          )}

          {/* TASK IN RUN */}
          {tab === "task" && (
            <div className="hd-scroll">
              {live.tasks.length === 0 ? (
                <div className="hd-empty">Nessun task attivo. Hermes è in attesa.</div>
              ) : live.tasks.map((t) => {
                const rs = runsByTask(t.id);
                const cost = rs.reduce((a, r) => a + Number(r.cost_eur ?? 0), 0);
                const tok = rs.reduce((a, r) => a + Number(r.total_tokens ?? 0), 0);
                return (
                  <div key={t.id} className="hd-task">
                    <div className="hd-task-top">
                      <span className={`hd-dot ${t.status}`} />
                      <span className="hd-task-title">{t.title}</span>
                      <span className={`hd-chip ${t.status}`}>{STATUS_LABEL[t.status] ?? t.status}</span>
                    </div>
                    <div className="hd-task-meta">
                      {t.agent && <span>agente: {t.agent}</span>}
                      {rs.length > 0 && <span>{rs.length} run · {tok.toLocaleString("it-IT", { useGrouping: true })} tok · € {cost.toFixed(4)}</span>}
                    </div>
                    {rs.slice(0, 3).map((r) => (
                      <div key={r.id} className="hd-run">
                        <span className={`hd-run-dot ${r.status}`} />
                        <span className="hd-run-kind">{r.kind}</span>
                        <span className="hd-run-state">{RUN_LABEL[r.status] ?? r.status}</span>
                        {r.model && <span className="hd-run-model">{r.model}</span>}
                        {r.error && <span className="hd-run-err">{r.error.slice(0, 60)}</span>}
                      </div>
                    ))}
                  </div>
                );
              })}
              <a className="hd-more" href="/hermes/playground">Apri il playground →</a>
            </div>
          )}

          {/* CHAT (stessa della pagina Hermes) */}
          {tab === "chat" && (
            <div className="hd-chat">
              <div className="hd-chat-scroll">
                {!chatLoaded && <div className="hd-empty">Carico la conversazione…</div>}
                {chatLoaded && msgs.length === 0 && !busy && (
                  <div className="hd-empty">Scrivi a Hermes. È la stessa chat della pagina Hermes.</div>
                )}
                {msgs.map((m, i) => (
                  <div key={i} className={`hd-msg ${m.role === "ceo" ? "ceo" : ""} ${m.err ? "err" : ""}`}>
                    <div className="hd-av">{m.role === "ceo" ? "L" : "◈"}</div>
                    <div className="hd-bubble">{m.content}</div>
                  </div>
                ))}
                {busy && (
                  <div className="hd-msg">
                    <div className="hd-av">◈</div>
                    <div className="hd-bubble hd-typing"><span /><span /><span /></div>
                  </div>
                )}
                <div ref={endRef} />
              </div>
              <div className="hd-input">
                <input value={text} onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") send(); }}
                  placeholder="Chiedi lo stato, dai una direzione…" />
                <button onClick={send} disabled={busy || !text.trim()}>Invia</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
    </>
  );
}
