"use client";

// Lavagna infinita full-screen (stile node-editor): pan col drag sullo sfondo,
// zoom con la rotella, nodi trascinabili (posizioni salvate in localStorage).
// Si estende sotto la nav: il canvas e' fixed su tutto il viewport.

import { useEffect, useRef, useState } from "react";

type Source = { id: string; label: string; detail: string; active: boolean };
type AgentNode = { id: string; label: string; active: boolean };
type TaskNode = { id: number; label: string; status: string; agent: string | null };
type Pos = { x: number; y: number };

const LS_KEY = "hermes.playground.pos.v1";
const LS_VIEW = "hermes.playground.view.v1";

export default function PlaygroundCanvas({ sources, agents, tasks }: {
  sources: Source[]; agents: AgentNode[]; tasks: TaskNode[];
}) {
  // ---- nodi e posizioni di default (coordinate mondo) ----
  const nodes: { id: string; kind: "source" | "hermes" | "agent" | "task"; title: string; sub: string; active: boolean; w: number }[] = [
    ...sources.map((s) => ({ id: "src:" + s.id, kind: "source" as const, title: s.label, sub: s.detail, active: s.active, w: 200 })),
    { id: "hermes", kind: "hermes" as const, title: "HERMES", sub: "orchestrator · S-D-M-V-I-A-I", active: true, w: 230 },
    ...agents.map((a) => ({ id: "ag:" + a.id, kind: "agent" as const, title: a.label, sub: a.active ? "al lavoro" : "in attesa", active: a.active, w: 200 })),
    ...tasks.map((t) => ({ id: "task:" + t.id, kind: "task" as const, title: t.label, sub: (t.agent ? "agente: " + t.agent + " · " : "") + t.status, active: t.status === "in_progress", w: 240 })),
  ];

  const defaults: Record<string, Pos> = {};
  sources.forEach((s, i) => { defaults["src:" + s.id] = { x: 260, y: 180 + i * 150 }; });
  defaults["hermes"] = { x: 900, y: 380 };
  agents.forEach((a, i) => { defaults["ag:" + a.id] = { x: 1540, y: 160 + i * 130 }; });
  tasks.forEach((t, i) => { defaults["task:" + t.id] = { x: 380 + i * 300, y: 800 }; });

  const [pos, setPos] = useState<Record<string, Pos>>(defaults);
  const [view, setView] = useState({ x: 0, y: 0, k: 0.9 });
  const containerRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "pan" | "node"; id?: string; startX: number; startY: number; orig: Pos | { x: number; y: number } } | null>(null);

  // ripristina layout salvato
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEY) ?? "{}");
      setPos((p) => ({ ...p, ...saved }));
      const v = JSON.parse(localStorage.getItem(LS_VIEW) ?? "null");
      if (v && typeof v.k === "number") setView(v);
    } catch { /* layout di default */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // zoom con rotella (listener non-passive per poter bloccare lo scroll pagina)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      setView((v) => {
        const k = Math.min(2.2, Math.max(0.35, v.k * (e.deltaY < 0 ? 1.1 : 0.9)));
        const wx = (mx - v.x) / v.k, wy = (my - v.y) / v.k;
        const next = { k, x: mx - wx * k, y: my - wy * k };
        localStorage.setItem(LS_VIEW, JSON.stringify(next));
        return next;
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  function onPointerDown(e: React.PointerEvent) {
    const target = (e.target as Element).closest("[data-node]");
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    if (target) {
      const id = target.getAttribute("data-node")!;
      drag.current = { mode: "node", id, startX: e.clientX, startY: e.clientY, orig: { ...(pos[id] ?? defaults[id]) } };
    } else {
      drag.current = { mode: "pan", startX: e.clientX, startY: e.clientY, orig: { x: view.x, y: view.y } };
    }
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
    if (d.mode === "pan") {
      setView((v) => ({ ...v, x: (d.orig as Pos).x + dx, y: (d.orig as Pos).y + dy }));
    } else if (d.id) {
      setPos((p) => ({ ...p, [d.id!]: { x: (d.orig as Pos).x + dx / view.k, y: (d.orig as Pos).y + dy / view.k } }));
    }
  }
  function onPointerUp() {
    if (drag.current?.mode === "node") {
      setPos((p) => { localStorage.setItem(LS_KEY, JSON.stringify(p)); return p; });
    } else {
      setView((v) => { localStorage.setItem(LS_VIEW, JSON.stringify(v)); return v; });
    }
    drag.current = null;
  }
  function fit() {
    const el = containerRef.current;
    if (!el) return;
    const xs = nodes.map((n) => (pos[n.id] ?? defaults[n.id]).x);
    const ys = nodes.map((n) => (pos[n.id] ?? defaults[n.id]).y);
    const minX = Math.min(...xs) - 180, maxX = Math.max(...xs) + 180;
    const minY = Math.min(...ys) - 120, maxY = Math.max(...ys) + 120;
    const k = Math.min(1.4, Math.min(el.clientWidth / (maxX - minX), el.clientHeight / (maxY - minY)));
    const next = { k, x: (el.clientWidth - (maxX + minX) * k) / 2, y: (el.clientHeight - (maxY + minY) * k) / 2 };
    setView(next);
    localStorage.setItem(LS_VIEW, JSON.stringify(next));
  }

  const P = (id: string) => pos[id] ?? defaults[id] ?? { x: 0, y: 0 };
  const edge = (a: string, b: string, active: boolean, key: string) => {
    const p1 = P(a), p2 = P(b);
    return (
      <path key={key}
        d={`M ${p1.x} ${p1.y} C ${(p1.x + p2.x) / 2} ${p1.y}, ${(p1.x + p2.x) / 2} ${p2.y}, ${p2.x} ${p2.y}`}
        fill="none"
        stroke={active ? "var(--good, #35d07f)" : "rgba(125,133,144,.35)"}
        strokeWidth={active ? 2.2 : 1.2}
        strokeDasharray={active ? "7 7" : undefined}
        style={active ? { animation: "dashmove 1.1s linear infinite" } : undefined}
      />
    );
  };

  return (
    <div ref={containerRef}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
      style={{
        position: "fixed", inset: 0, zIndex: 1, cursor: drag.current ? "grabbing" : "grab",
        background: "radial-gradient(circle at 55% 35%, rgba(53,208,127,.06), transparent 55%), var(--bg, #07090d)",
        touchAction: "none", overflow: "hidden", userSelect: "none",
      }}>
      <style>{`@keyframes dashmove { to { stroke-dashoffset: -28; } }`}</style>
      <svg width="100%" height="100%" style={{ display: "block" }}>
        <defs>
          <pattern id="dots" width={26} height={26} patternUnits="userSpaceOnUse">
            <circle cx={1.2} cy={1.2} r={1.2} fill="rgba(125,133,144,.18)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#dots)" />
        <g transform={`translate(${view.x}, ${view.y}) scale(${view.k})`}>
          {sources.map((s) => edge("src:" + s.id, "hermes", s.active, "e1" + s.id))}
          {agents.map((a) => edge("hermes", "ag:" + a.id, a.active, "e2" + a.id))}
          {tasks.map((t) => edge("hermes", "task:" + t.id, t.status === "in_progress", "e3" + t.id))}

          {nodes.map((n) => {
            const p = P(n.id);
            const h = n.kind === "hermes" ? 74 : 58;
            return (
              <g key={n.id} data-node={n.id} transform={`translate(${p.x - n.w / 2}, ${p.y - h / 2})`} style={{ cursor: "move" }}>
                <rect width={n.w} height={h} rx={14}
                  fill="var(--bg-deep, #0d1017)"
                  stroke={n.active ? "var(--good, #35d07f)" : "var(--border, #232a36)"}
                  strokeWidth={n.kind === "hermes" ? 2 : n.active ? 1.6 : 1} />
                {n.active && n.kind !== "hermes" && <circle cx={n.w - 13} cy={13} r={3.6} fill="var(--good, #35d07f)" />}
                <text x={n.kind === "hermes" ? n.w / 2 : 14} y={n.kind === "hermes" ? 32 : 24}
                  textAnchor={n.kind === "hermes" ? "middle" : "start"}
                  fill="var(--ink, #e6e9f0)" fontSize={n.kind === "hermes" ? 17 : 13} fontWeight={700}>
                  {n.title.length > 30 ? n.title.slice(0, 29) + "…" : n.title}
                </text>
                <text x={n.kind === "hermes" ? n.w / 2 : 14} y={n.kind === "hermes" ? 52 : 42}
                  textAnchor={n.kind === "hermes" ? "middle" : "start"}
                  fill="var(--ink-muted, #7d8590)" fontSize={10.5}>
                  {n.sub.length > 36 ? n.sub.slice(0, 35) + "…" : n.sub}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* controlli flottanti */}
      <div style={{ position: "absolute", right: 18, bottom: 18, display: "flex", gap: 8, zIndex: 2 }}>
        <button className="btn" onClick={() => setView((v) => ({ ...v, k: Math.min(2.2, v.k * 1.15) }))}>+</button>
        <button className="btn" onClick={() => setView((v) => ({ ...v, k: Math.max(0.35, v.k * 0.87) }))}>−</button>
        <button className="btn" onClick={fit}>Adatta</button>
        <button className="btn" onClick={() => { localStorage.removeItem(LS_KEY); setPos(defaults); }}>Reset layout</button>
      </div>
    </div>
  );
}
