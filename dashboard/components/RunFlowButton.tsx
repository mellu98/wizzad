"use client";

// Esegue il flusso di un task: chiama next-step in loop finché non finisce.
//
// Una chiamata = uno step. È il client a tenere il ritmo, quindi nessuna
// singola richiesta resta appesa: la sequenza può durare quanto vuole.

import { useRef, useState } from "react";

type StepInfo = { id: number; title: string; ok: boolean; error?: string | null };

export default function RunFlowButton({
  taskId, parallel = false, compact = false,
}: { taskId: number; parallel?: boolean; compact?: boolean }) {
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState<StepInfo[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const stop = useRef(false);

  async function run() {
    if (running) { stop.current = true; setMsg("Mi fermo dopo lo step in corso…"); return; }
    setRunning(true); setLog([]); setMsg(null); stop.current = false;

    try {
      // Massimo 25 giri: sicurezza contro un ciclo che non converge.
      for (let i = 0; i < 25; i += 1) {
        if (stop.current) { setMsg("Fermato."); break; }

        const r = await fetch("/api/hermes/tasks/next-step", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ parent_id: taskId, parallel }),
        });
        const raw = await r.text();
        let j: Record<string, unknown>;
        try { j = JSON.parse(raw); } catch {
          setMsg("Il server ha risposto in modo inatteso. Riprova: gli step già completati restano salvati.");
          break;
        }

        if (j.finished) { setMsg(String(j.message ?? "Flusso completato.")); break; }

        // esito degli step di questo giro
        const steps = (j.steps as StepInfo[] | undefined)
          ?? (j.step ? [{ ...(j.step as { id: number; title: string }), ok: Boolean(j.ok), error: j.error as string | null }] : []);
        if (steps.length > 0) setLog((cur) => [...cur, ...steps]);

        if (!j.ok && steps.length === 0) { setMsg(String(j.error ?? "Nessuno step eseguibile.")); break; }
        if (typeof j.remaining === "number" && j.remaining <= 0) { setMsg("Tutti gli step sono passati."); break; }
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
      // il DB è cambiato: ricarico per mostrare lo stato vero
      setTimeout(() => location.reload(), 1200);
    }
  }

  return (
    <div className={`rf ${compact ? "compact" : ""}`}>
      <button className={`rf-btn ${running ? "on" : ""}`} onClick={run}>
        {running ? "⏸ Ferma" : "▶ Esegui il flusso"}
      </button>
      {running && <span className="rf-spin" />}
      {log.length > 0 && (
        <div className="rf-log">
          {log.map((s, i) => (
            <div className={`rf-line ${s.ok ? "ok" : "ko"}`} key={`${s.id}-${i}`}>
              <span>{s.ok ? "✓" : "✕"}</span>
              <span className="rf-line-t">#{s.id} {s.title}</span>
              {s.error && <span className="rf-line-e">{s.error}</span>}
            </div>
          ))}
        </div>
      )}
      {msg && <div className="rf-msg">{msg}</div>}
    </div>
  );
}
