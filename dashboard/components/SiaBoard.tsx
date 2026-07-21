"use client";

// Vista "Flusso SIA": il ciclo di auto-miglioramento a colonne, dal vivo.
// Meta Agent (Officina) → Agente specifico → Esecuzione → Consegna → Miglioramento.

import { useEffect, useRef, useState } from "react";

type Plan = { id: number; name: string; status: string; total: number; done: number };
type Agent = { id: string; display_name: string; role: string; enabled: boolean; created_by: string; version: number; updated_at: string };
type Task = { id: number; title: string; status: string; agent: string | null; out: string | null };
type Evt = { kind: string; title: string; body: string | null; created_at: string };

const ST: Record<string, string> = { todo: "in coda", in_progress: "in corso", review: "in revisione", blocked: "bloccato", done: "fatto" };

export default function SiaBoard() {
  const [d, setD] = useState<{ plans: Plan[]; agents: Agent[]; tasks: Task[]; improvements: Evt[] }>({ plans: [], agents: [], tasks: [], improvements: [] });
  const [loading, setLoading] = useState(true);
  const scRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);
  function onDown(e: React.PointerEvent) {
    if ((e.target as Element).closest("a,button,textarea,input")) return;
    const el = scRef.current; if (!el) return;
    drag.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop };
    el.setPointerCapture(e.pointerId);
  }
  function onMove(e: React.PointerEvent) {
    const dd = drag.current, el = scRef.current; if (!dd || !el) return;
    el.scrollLeft = dd.sl - (e.clientX - dd.x); el.scrollTop = dd.st - (e.clientY - dd.y);
  }
  function onUp() { drag.current = null; }

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try { const r = await fetch("/api/hermes/sia"); const j = await r.json(); if (alive && j.ok) setD(j); } catch { /* ignora */ } finally { if (alive) setLoading(false); }
    };
    load(); const iv = setInterval(load, 8000);
    return () => { alive = false; clearInterval(iv); };
  }, []);

  const running = d.tasks.filter((t) => t.status === "in_progress" || t.status === "todo" || t.status === "blocked");
  const delivered = d.tasks.filter((t) => t.status === "done" || t.status === "review");
  const recentAgent = (a: Agent) => a.created_by !== "ceo";
  const workingOf = (id: string) => d.tasks.find((t) => t.agent === id && t.status === "in_progress");

  const Col = ({ n, title, sub, children }: { n: number; title: string; sub: string; children: React.ReactNode }) => (
    <div className="sia-col">
      <div className="sia-col-head"><span className="sia-num">{n}</span><div><div className="sia-col-title">{title}</div><div className="sia-col-sub">{sub}</div></div></div>
      <div className="sia-col-body">{children}</div>
    </div>
  );

  return (
    <div className="sia" ref={scRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      {loading && d.tasks.length === 0 && <div className="sia-loading">Carico il flusso…</div>}
      <div className="sia-cols">
        <Col n={1} title="Obiettivo" sub="i piani attivi">
          {d.plans.length === 0 && <div className="sia-empty">Nessun piano attivo. Dai un obiettivo dalla chat o dall'Autopilot.</div>}
          {d.plans.map((p) => (
            <div key={p.id} className="sia-card plan">
              <div className="sia-card-title">{p.name}</div>
              <div className="sia-prog"><div className="sia-prog-bar" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} /></div>
              <div className="sia-card-meta">{p.done}/{p.total} task · {p.status}</div>
            </div>
          ))}
        </Col>

        <Col n={2} title="Meta Agent · Officina" sub="crea/sceglie gli agenti">
          {d.agents.filter((a) => a.enabled).length === 0 && <div className="sia-empty">Nessun agente attivo.</div>}
          {d.agents.filter((a) => a.enabled).map((a) => {
            const w = workingOf(a.id);
            return (
              <div key={a.id} className={`sia-card agent ${w ? "working" : ""}`}>
                <div className="sia-card-title">{a.display_name} <span className="sia-ver">v{a.version}</span></div>
                <div className="sia-card-meta">{a.role}{recentAgent(a) ? " · 🆕 creato da Hermes" : ""}</div>
                {w && <div className="sia-working"><span className="sia-pulse" /> sta lavorando: {w.title}</div>}
              </div>
            );
          })}
        </Col>

        <Col n={3} title="Esecuzione" sub="task affidati agli agenti">
          {running.length === 0 && <div className="sia-empty">Niente in esecuzione.</div>}
          {running.map((t) => (
            <div key={t.id} className={`sia-card task ${t.status}`}>
              <div className="sia-card-title">{t.title}</div>
              <div className="sia-card-meta">{t.agent ? `→ ${t.agent}` : "in assegnazione"} · {ST[t.status] ?? t.status}</div>
            </div>
          ))}
        </Col>

        <Col n={4} title="Consegne" sub="output prodotti">
          {delivered.length === 0 && <div className="sia-empty">Ancora nessuna consegna.</div>}
          {delivered.map((t) => (
            <div key={t.id} className="sia-card done">
              <div className="sia-card-title">{t.title}</div>
              {t.out && <div className="sia-card-out">{t.out}…</div>}
              <div className="sia-card-meta">{t.agent ? `da ${t.agent}` : ""} · {ST[t.status] ?? t.status}</div>
            </div>
          ))}
        </Col>

        <Col n={5} title="Miglioramento" sub="il sistema impara">
          {d.improvements.length === 0 && <div className="sia-empty">Nessun miglioramento recente.</div>}
          {d.improvements.map((e, i) => (
            <div key={i} className="sia-card imp">
              <div className="sia-card-title">{e.title}</div>
              {e.body && <div className="sia-card-out">{e.body.slice(0, 120)}</div>}
              <div className="sia-card-meta">{new Date(e.created_at).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div>
            </div>
          ))}
        </Col>
      </div>
      <div className="sia-loop">↻ il ciclo si ripete: ogni fallimento migliora l&apos;agente, ogni consegna arricchisce la Bibbia</div>
    </div>
  );
}
