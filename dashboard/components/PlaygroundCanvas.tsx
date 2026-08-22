"use client";

// Lavagna infinita full-screen (stile node-editor): pan col drag sullo sfondo,
// zoom con la rotella, nodi trascinabili (posizioni salvate in localStorage).
// Si estende sotto la nav: il canvas e' fixed su tutto il viewport.

import { useEffect, useRef, useState } from "react";

type Source = { id: string; label: string; detail: string; active: boolean };
type TeamMember = { id: string; label: string; role: string; active: boolean; tasks: { id: number; label: string; status: string }[] };
type AgentNode = {
  id: string; label: string; active: boolean;
  isManager?: boolean; team?: TeamMember[]; tasks?: { id: number; label: string; status: string }[];
};
type SubNode = { id: number; label: string; status: string; agent: string | null };
type TaskNode = { id: number; label: string; status: string; agent: string | null; subtasks?: SubNode[] };
type Pos = { x: number; y: number };

type Run = {
  id: number; task_id: number | null; kind: string; route: string | null; model: string | null;
  status: string; input_tokens: number | null; output_tokens: number | null; total_tokens: number | null;
  cost_eur: number | null; error: string | null; output_summary: string | null; started_at: string;
};
type TaskStat = { title: string; status: string; agent: string | null; runs: Run[]; tokens: number; cost: number; output?: string | null; how?: string | null };

const LS_KEY = "hermes.playground.pos.v1";
const LS_VIEW = "hermes.playground.view.v1";

const STATUS_LABEL: Record<string, string> = {
  todo: "Da fare", in_progress: "In corso", review: "In revisione", blocked: "Bloccato", done: "Completato",
};
const RUN_LABEL: Record<string, string> = { running: "In corso", success: "Riuscito", error: "Errore" };

export default function PlaygroundCanvas({ sources, agents, tasks, taskStats }: {
  sources: Source[]; agents: AgentNode[]; tasks: TaskNode[]; taskStats?: Record<number, TaskStat>;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  // manager aperto: mostra il suo spazio di lavoro (squadra + lavori in corso)
  const [openMgr, setOpenMgr] = useState<string | null>(null);
  const [openRuns, setOpenRuns] = useState<Record<number, boolean>>({});
  const [openDeliv, setOpenDeliv] = useState(true);
  const agentIds = new Set(agents.map((a) => a.id));
  // ---- nodi e posizioni di default (coordinate mondo) ----
  const nodes: { id: string; kind: "source" | "hermes" | "agent" | "task" | "sub"; title: string; sub: string; active: boolean; w: number }[] = [
    ...sources.map((s) => ({ id: "src:" + s.id, kind: "source" as const, title: s.label, sub: s.detail, active: s.active, w: 200 })),
    { id: "hermes", kind: "hermes" as const, title: "HERMES", sub: "orchestrator · S-D-M-V-I-A-I", active: true, w: 230 },
    ...agents.map((a) => ({ id: "ag:" + a.id, kind: "agent" as const, title: a.label, sub: a.active ? "al lavoro" : "in attesa", active: a.active, w: 200 })),
    ...tasks.map((t) => ({ id: "task:" + t.id, kind: "task" as const, title: t.label, sub: (t.agent ? "agente: " + t.agent + " · " : "") + t.status, active: t.status === "in_progress", w: 240 })),
    ...tasks.flatMap((t) => (t.subtasks ?? []).map((st, j) => ({
      id: "sub:" + st.id, kind: "sub" as const,
      title: `${j + 1}. ${st.label}`,
      sub: (st.agent ? st.agent + " · " : "") + (STATUS_LABEL[st.status] ?? st.status),
      active: st.status === "in_progress", w: 250,
    }))),
  ];

  const defaults: Record<string, Pos> = {};
  sources.forEach((s, i) => { defaults["src:" + s.id] = { x: 260, y: 180 + i * 150 }; });
  defaults["hermes"] = { x: 900, y: 380 };
  agents.forEach((a, i) => { defaults["ag:" + a.id] = { x: 1540, y: 160 + i * 130 }; });
  // I task con sottotask diventano GRUPPI: il padre in cima, i figli sotto,
  // dentro un contorno che li separa visivamente dal resto della lavagna.
  const GROUP_W = 300, SUB_H = 62, GROUP_GAP = 60;
  let groupX = 300;
  const groupBox: Record<number, { x: number; y: number; w: number; h: number }> = {};
  tasks.forEach((t) => {
    const subs = t.subtasks ?? [];
    const topY = 820;
    defaults["task:" + t.id] = { x: groupX + GROUP_W / 2, y: topY };
    subs.forEach((st, j) => {
      defaults["sub:" + st.id] = { x: groupX + GROUP_W / 2, y: topY + 92 + j * SUB_H };
    });
    if (subs.length > 0) {
      groupBox[t.id] = {
        x: groupX - 22, y: topY - 58,
        w: GROUP_W + 44, h: 92 + subs.length * SUB_H + 34,
      };
    }
    groupX += GROUP_W + GROUP_GAP + (subs.length > 0 ? 20 : 0);
  });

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
      // se la rotella è sopra un pannello scrollabile (popup task), lascia
      // scrollare quello invece di zoomare il canvas.
      if ((e.target as Element).closest?.("[data-scroll]")) return;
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

  const [runningFlow, setRunningFlow] = useState<number | null>(null);
  const [busyNode, setBusyNode] = useState<string | null>(null);

  async function post(url: string, body: unknown) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const raw = await r.text();
    try { return JSON.parse(raw); } catch { return { ok: false, error: "Risposta non valida dal server." }; }
  }

  // Nuovo task direttamente dalla lavagna.
  async function newTask() {
    const title = prompt("Titolo del task (Hermes lo spezza da solo se e troppo largo):");
    if (!title?.trim()) return;
    setBusyNode("new");
    const j = await post("/api/hermes/task", { action: "create", title });
    setBusyNode(null);
    if (j.ok) location.reload(); else alert(j.error ?? "Creazione fallita");
  }

  // Spezza il task in sottotask senza uscire dalla lavagna.
  async function splitTask(tid: number) {
    setBusyNode("split:" + tid);
    const j = await post("/api/hermes/tasks/decompose", { task_id: tid });
    setBusyNode(null);
    if (j.ok && j.needed) location.reload();
    else alert(j.ok ? (j.reason || "Il task e gia abbastanza piccolo: eseguilo direttamente.") : (j.error ?? "Decomposizione fallita"));
  }

  // Esegue UN solo step (o un task singolo).
  async function runOne(tid: number) {
    setBusyNode("run:" + tid);
    const j = await post("/api/hermes/agents/run", { task_id: tid });
    setBusyNode(null);
    if (!j.ok) alert(j.error ?? "Esecuzione fallita");
    location.reload();
  }

  // Accende/spegne un agente.
  async function toggleAgent(aid: string, enabled: boolean) {
    setBusyNode("ag:" + aid);
    await post("/api/hermes/agents/update", { id: aid, action: "toggle", enabled: !enabled });
    setBusyNode(null);
    location.reload();
  }

  // Esegue il flusso: uno step per chiamata, finche' non finisce.
  async function runFlow(tid: number) {
    if (runningFlow) return;
    setRunningFlow(tid);
    try {
      for (let i = 0; i < 25; i += 1) {
        const r = await fetch("/api/hermes/tasks/next-step", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ parent_id: tid }),
        });
        const raw = await r.text();
        let j: Record<string, unknown>;
        try { j = JSON.parse(raw); } catch { break; }
        if (j.finished) break;
        if (!j.ok && !j.step && !j.steps) break;
        if (typeof j.remaining === "number" && j.remaining <= 0) break;
      }
    } catch { /* lo stato reale si vede al reload */ }
    finally { setRunningFlow(null); location.reload(); }
  }

  async function flowAction(tid: number, action: "pause_flow" | "resume_flow" | "delete_flow") {
    const msg = action === "delete_flow"
      ? "Eliminare tutto il flusso (task padre e sottotask)? Restano come storico."
      : null;
    if (msg && !confirm(msg)) return;
    try {
      await fetch("/api/hermes/task", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: tid, action }),
      });
      location.reload();
    } catch { /* ignora */ }
  }

  async function trashTask(tid: number) {
    if (!confirm("Fermare questo task? Non verrà più eseguito (resta tracciato negli eventi).")) return;
    try {
      await fetch("/api/hermes/tasks/control", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task_id: tid, action: "cancel" }) });
      location.reload();
    } catch { /* ignora */ }
  }

  function onPointerDown(e: React.PointerEvent) {
    // Il pannello di dettaglio vive dentro il canvas: senza questa uscita il
    // pan cattura il puntatore (setPointerCapture) e il click sui suoi bottoni
    // non viene mai emesso ("mostra tutto" risultava non cliccabile).
    if ((e.target as Element).closest("[data-ui]")) return;
    // spezza in sottotask
    const split = (e.target as Element).closest("[data-split]");
    if (split) { splitTask(Number(split.getAttribute("data-split"))); return; }
    // esegui un singolo step
    const one = (e.target as Element).closest("[data-runone]");
    if (one) { runOne(Number(one.getAttribute("data-runone"))); return; }
    // accendi/spegni agente
    const pow = (e.target as Element).closest("[data-power]");
    if (pow) {
      const [aid, en] = (pow.getAttribute("data-power") ?? "").split(":");
      if (aid) toggleAgent(aid, en === "1");
      return;
    }
    // esegui il flusso
    const play = (e.target as Element).closest("[data-run]");
    if (play) { runFlow(Number(play.getAttribute("data-run"))); return; }
    // controlli del gruppo: pausa / riprendi / elimina flusso
    const flow = (e.target as Element).closest("[data-flow]");
    if (flow) {
      const [act, id] = (flow.getAttribute("data-flow") ?? "").split(":");
      if (act && id) flowAction(Number(id), act as "pause_flow" | "resume_flow" | "delete_flow");
      return;
    }
    // click sul manager -> apre/chiude il suo spazio di lavoro
    const mgr = (e.target as Element).closest("[data-mgr]");
    if (mgr) {
      const mid = mgr.getAttribute("data-mgr")!;
      setOpenMgr((cur) => (cur === mid ? null : mid));
      return;
    }
    // click sul cestino di un task -> ferma il task
    const trash = (e.target as Element).closest("[data-trash]");
    if (trash) { trashTask(Number(trash.getAttribute("data-trash"))); return; }
    // click sul "+" di un task -> apri il popup delle stats (niente drag/pan)
    const plus = (e.target as Element).closest("[data-plus]");
    if (plus) {
      const tid = Number(plus.getAttribute("data-plus"));
      setSelected((cur) => (cur === tid ? null : tid));
      return;
    }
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
          {/* l'agente che lavora sul task: collegamento task → agente */}
          {tasks.map((t) => (t.agent && agentIds.has(t.agent))
            ? edge("task:" + t.id, "ag:" + t.agent, t.status === "in_progress", "e4" + t.id) : null)}

          {/* Gruppi: ogni task con sottotask ha il suo contorno, separato dal
              resto della lavagna, con i controlli del flusso in alto. */}
          {tasks.map((t) => {
            const box = groupBox[t.id];
            if (!box) return null;
            const anchor = P("task:" + t.id);
            const dx = anchor.x - (defaults["task:" + t.id]?.x ?? anchor.x);
            const dy = anchor.y - (defaults["task:" + t.id]?.y ?? anchor.y);
            const paused = t.status === "blocked";
            const working = t.subtasks?.some((st) => st.status === "in_progress");
            const doneN = (t.subtasks ?? []).filter((st) => st.status === "done").length;
            return (
              <g key={"grp" + t.id} transform={`translate(${box.x + dx}, ${box.y + dy})`}>
                <rect width={box.w} height={box.h} rx={18}
                  fill="rgba(124,108,240,.035)"
                  stroke={working ? "var(--good, #35d07f)" : paused ? "#f5b74e" : "rgba(124,108,240,.42)"}
                  strokeWidth={1.4} strokeDasharray={paused ? "7 5" : "0"} />
                <text x={16} y={22} fontSize={10.5} letterSpacing="1.2"
                  fill={paused ? "#f5b74e" : "var(--accent, #7c6cf0)"}>
                  {paused ? "FLUSSO IN PAUSA" : working ? "FLUSSO ATTIVO" : "FLUSSO"} · {doneN}/{t.subtasks?.length ?? 0}
                </text>

                {/* esegui il flusso */}
                <g data-run={t.id} transform={`translate(${box.w - 90}, 8)`} style={{ cursor: "pointer" }}>
                  <rect width={24} height={22} rx={7} fill="var(--bg, #07090d)"
                    stroke="var(--good, #35d07f)" strokeWidth={1.1} />
                  <text x={12} y={16} textAnchor="middle" fontSize={10} fill="var(--good, #35d07f)"
                    style={{ pointerEvents: "none" }}>
                    {runningFlow === t.id ? "•••" : "▶"}
                  </text>
                </g>
                {/* pausa / riprendi */}
                <g data-flow={`${paused ? "resume_flow" : "pause_flow"}:${t.id}`}
                   transform={`translate(${box.w - 62}, 8)`} style={{ cursor: "pointer" }}>
                  <rect width={24} height={22} rx={7} fill="var(--bg, #07090d)"
                    stroke={paused ? "var(--good, #35d07f)" : "#f5b74e"} strokeWidth={1.1} />
                  <text x={12} y={16} textAnchor="middle" fontSize={11}
                    fill={paused ? "var(--good, #35d07f)" : "#f5b74e"} style={{ pointerEvents: "none" }}>
                    {paused ? "▶" : "❚❚"}
                  </text>
                </g>
                {/* elimina tutto il flusso */}
                <g data-flow={`delete_flow:${t.id}`} transform={`translate(${box.w - 34}, 8)`} style={{ cursor: "pointer" }}>
                  <rect width={24} height={22} rx={7} fill="var(--bg, #07090d)"
                    stroke="var(--bad, #ff6b6b)" strokeWidth={1.1} />
                  <text x={12} y={16} textAnchor="middle" fontSize={11} fill="var(--bad, #ff6b6b)"
                    style={{ pointerEvents: "none" }}>✕</text>
                </g>
              </g>
            );
          })}

          {/* collegamenti interni al gruppo: padre → step → step */}
          {tasks.flatMap((t) => (t.subtasks ?? []).map((st, j) => {
            const from = j === 0 ? "task:" + t.id : "sub:" + (t.subtasks ?? [])[j - 1].id;
            return edge(from, "sub:" + st.id, st.status === "in_progress", `se${st.id}`);
          }))}

          {nodes.map((n) => {
            const p = P(n.id);
            const h = n.kind === "hermes" ? 74 : n.kind === "sub" ? 48 : 58;
            return (
              <g key={n.id} data-node={n.id} transform={`translate(${p.x - n.w / 2}, ${p.y - h / 2})`} style={{ cursor: "move" }}>
                {n.kind === "agent" && (() => {
                  const aid = n.id.slice(3);
                  const ag = agents.find((a) => a.id === aid);
                  return (
                    <g data-power={`${aid}:${ag?.active ? 1 : 0}`} transform={`translate(10, ${h - 16})`} style={{ cursor: "pointer" }}>
                      <rect width={26} height={12} rx={6} fill={ag?.active ? "rgba(53,208,127,.22)" : "rgba(255,255,255,.06)"}
                        stroke={ag?.active ? "var(--good, #35d07f)" : "rgba(255,255,255,.16)"} strokeWidth={1} />
                      <circle cx={ag?.active ? 19 : 7} cy={6} r={4}
                        fill={ag?.active ? "var(--good, #35d07f)" : "var(--ink-muted, #7d8590)"} style={{ pointerEvents: "none" }} />
                    </g>
                  );
                })()}
                {n.kind === "agent" && (() => {
                  const aid = n.id.slice(3);
                  const ag = agents.find((a) => a.id === aid);
                  if (!ag?.isManager) return null;
                  const open = openMgr === aid;
                  return (
                    <g data-mgr={aid} transform={`translate(${n.w - 26}, ${h / 2 - 11})`} style={{ cursor: "pointer" }}>
                      <circle cx={11} cy={11} r={11} fill={open ? "var(--accent, #7c6cf0)" : "var(--bg, #07090d)"}
                        stroke="var(--accent, #7c6cf0)" strokeWidth={1.3} />
                      <text x={11} y={15.5} textAnchor="middle" fontSize={13} fontWeight={700}
                        fill={open ? "#fff" : "var(--accent, #7c6cf0)"} style={{ pointerEvents: "none" }}>
                        {open ? "−" : "+"}
                      </text>
                    </g>
                  );
                })()}
                <rect width={n.w} height={h} rx={14}
                  fill="var(--bg-deep, #0d1017)"
                  stroke={n.active ? "var(--good, #35d07f)" : n.kind === "sub" ? "rgba(255,255,255,.14)" : "var(--border, #232a36)"}
                  strokeWidth={n.kind === "hermes" ? 2 : n.active ? 1.6 : 1} />
                {n.active && n.kind !== "hermes" && <circle cx={n.w - 13} cy={13} r={3.6} fill="var(--good, #35d07f)" />}
                <text x={n.kind === "hermes" ? n.w / 2 : 14} y={n.kind === "hermes" ? 32 : 24}
                  textAnchor={n.kind === "hermes" ? "middle" : "start"}
                  fill="var(--ink, #e6e9f0)" fontSize={n.kind === "hermes" ? 17 : n.kind === "sub" ? 11.5 : 13} fontWeight={n.kind === "sub" ? 600 : 700}>
                  {n.title.length > (n.kind === "sub" ? 34 : 30) ? n.title.slice(0, n.kind === "sub" ? 33 : 29) + "…" : n.title}
                </text>
                <text x={n.kind === "hermes" ? n.w / 2 : 14} y={n.kind === "hermes" ? 52 : n.kind === "sub" ? 36 : 42}
                  textAnchor={n.kind === "hermes" ? "middle" : "start"}
                  fill="var(--ink-muted, #7d8590)" fontSize={10.5}>
                  {n.sub.length > 36 ? n.sub.slice(0, 35) + "…" : n.sub}
                </text>
                {n.kind === "sub" && (() => {
                  const sid = Number(n.id.slice(4));
                  return (
                    <g data-runone={sid} transform={`translate(${n.w - 28}, ${h / 2 - 10})`} style={{ cursor: "pointer" }}>
                      <circle cx={10} cy={10} r={10} fill="var(--bg, #07090d)"
                        stroke="var(--good, #35d07f)" strokeWidth={1.1} />
                      <text x={10} y={14} textAnchor="middle" fontSize={9} fill="var(--good, #35d07f)"
                        style={{ pointerEvents: "none" }}>
                        {busyNode === "run:" + sid ? "•" : "▶"}
                      </text>
                    </g>
                  );
                })()}
                {n.kind === "task" && (() => {
                  const tid = Number(n.id.slice(5));
                  const open = selected === tid;
                  return (
                    <g>
                      <g data-plus={tid} transform={`translate(${n.w - 30}, ${h - 30})`} style={{ cursor: "pointer" }}>
                        <circle cx={11} cy={11} r={12}
                          fill={open ? "var(--good, #35d07f)" : "var(--bg, #07090d)"}
                          stroke="var(--good, #35d07f)" strokeWidth={1.4} />
                        <text x={11} y={16} textAnchor="middle" fontSize={17} fontWeight={700}
                          fill={open ? "#07090d" : "var(--good, #35d07f)"} style={{ pointerEvents: "none" }}>
                          {open ? "×" : "+"}
                        </text>
                      </g>
                      {/* spezza in sottotask */}
                      <g data-split={tid} transform={`translate(${n.w - 58}, 6)`} style={{ cursor: "pointer" }}>
                        <circle cx={11} cy={11} r={11} fill="var(--bg, #07090d)"
                          stroke="var(--accent, #7c6cf0)" strokeWidth={1.2} opacity={0.9} />
                        <text x={11} y={15.5} textAnchor="middle" fontSize={11} fill="var(--accent, #7c6cf0)"
                          style={{ pointerEvents: "none" }}>
                          {busyNode === "split:" + tid ? "•" : "⑂"}
                        </text>
                      </g>
                      {/* cestino: ferma il task */}
                      <g data-trash={tid} transform={`translate(${n.w - 30}, 6)`} style={{ cursor: "pointer" }}>
                        <circle cx={11} cy={11} r={11} fill="var(--bg, #07090d)" stroke="var(--bad, #ff6b6b)" strokeWidth={1.2} opacity={0.85} />
                        <text x={11} y={15.5} textAnchor="middle" fontSize={12} fill="var(--bad, #ff6b6b)" style={{ pointerEvents: "none" }}>🗑</text>
                      </g>
                    </g>
                  );
                })()}
              </g>
            );
          })}

          {/* Spazio di lavoro del manager aperto: la sua squadra e i lavori in
              corso, dentro un contorno proprio accanto a lui. */}
          {(() => {
            if (!openMgr) return null;
            const ag = agents.find((a) => a.id === openMgr);
            if (!ag?.team?.length) return null;
            const anchor = P("ag:" + openMgr);
            const X = anchor.x + 150, Y = anchor.y - 40;
            const CARD_H = 66, PAD = 18;
            let cursorY = 46;
            const rows = ag.team.map((m) => {
              const y = cursorY;
              cursorY += CARD_H + (m.tasks.length ? m.tasks.length * 26 + 8 : 0) + 10;
              return { m, y };
            });
            const boxH = cursorY + PAD;
            return (
              <g transform={`translate(${X}, ${Y})`}>
                <path d={`M -40 ${anchor.y - Y} L 0 ${anchor.y - Y}`} stroke="var(--accent, #7c6cf0)" strokeWidth={1.6} fill="none" />
                <rect width={340} height={boxH} rx={18}
                  fill="rgba(10,10,16,.96)" stroke="var(--accent, #7c6cf0)" strokeWidth={1.5} />
                <text x={PAD} y={26} fontSize={11} letterSpacing="1.1" fill="var(--accent, #7c6cf0)">
                  SQUADRA · {ag.label.toUpperCase()}
                </text>
                <g data-mgr={openMgr} transform={`translate(${340 - 32}, 12)`} style={{ cursor: "pointer" }}>
                  <rect width={22} height={20} rx={6} fill="transparent" stroke="rgba(255,255,255,.18)" />
                  <text x={11} y={14.5} textAnchor="middle" fontSize={11} fill="var(--ink-muted, #7d8590)"
                    style={{ pointerEvents: "none" }}>×</text>
                </g>

                {rows.map(({ m, y }) => (
                  <g key={m.id} transform={`translate(${PAD}, ${y})`}>
                    <rect width={340 - PAD * 2} height={CARD_H} rx={12}
                      fill="rgba(255,255,255,.035)"
                      stroke={m.active ? "var(--good, #35d07f)" : "rgba(255,255,255,.12)"} strokeWidth={1.1} />
                    {m.active && <circle cx={340 - PAD * 2 - 14} cy={14} r={3.6} fill="var(--good, #35d07f)" />}
                    <text x={12} y={22} fontSize={12.5} fontWeight={700} fill="var(--ink, #e6e9f0)">
                      {m.label.length > 26 ? m.label.slice(0, 25) + "…" : m.label}
                    </text>
                    <text x={12} y={38} fontSize={10} fill="var(--ink-muted, #7d8590)">
                      {m.role.length > 38 ? m.role.slice(0, 37) + "…" : m.role}
                    </text>
                    <text x={12} y={54} fontSize={10} fill={m.active ? "var(--good, #35d07f)" : "var(--ink-muted, #7d8590)"}>
                      {m.active ? "al lavoro" : m.tasks.length ? `${m.tasks.length} in coda` : "in attesa"}
                    </text>

                    {m.tasks.map((t, k) => (
                      <g key={t.id} data-plus={t.id} transform={`translate(14, ${CARD_H + 4 + k * 26})`} style={{ cursor: "pointer" }}>
                        <rect width={340 - PAD * 2 - 28} height={22} rx={7}
                          fill="rgba(255,255,255,.02)"
                          stroke={t.status === "in_progress" ? "var(--good, #35d07f)" : "rgba(255,255,255,.09)"} strokeWidth={1} />
                        <text x={9} y={15} fontSize={10.5} fill="var(--ink-secondary, #a6adb8)" style={{ pointerEvents: "none" }}>
                          #{t.id} {t.label.length > 30 ? t.label.slice(0, 29) + "…" : t.label}
                        </text>
                      </g>
                    ))}
                  </g>
                ))}
              </g>
            );
          })()}
        </g>
      </svg>

      {/* popup stats del task (si apre col "+") */}
      {selected != null && (() => {
        const st = taskStats?.[selected];
        return (
          <div data-scroll data-ui style={{
            position: "fixed", top: 70, right: 18, bottom: 18, width: 380, maxWidth: "calc(100vw - 36px)", zIndex: 35,
            display: "flex", flexDirection: "column",
            background: "color-mix(in srgb, var(--bg-deep, #0d1017) 94%, transparent)",
            border: "1px solid var(--border, #232a36)", borderRadius: 16, boxShadow: "0 18px 60px rgba(0,0,0,.5)",
            overflow: "hidden",
          }}>
            <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border, #232a36)", display: "flex", alignItems: "flex-start", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 10.5, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--ink-muted, #7d8590)" }}>Task #{selected}</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ink, #e6e9f0)", marginTop: 3 }}>{st?.title ?? "Task"}</div>
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 11, padding: "2px 9px", borderRadius: 999, background: "color-mix(in srgb, var(--good, #35d07f) 16%, transparent)", color: "var(--good, #35d07f)" }}>
                    {STATUS_LABEL[st?.status ?? ""] ?? st?.status ?? "—"}
                  </span>
                  {st?.agent && <span style={{ fontSize: 11, padding: "2px 9px", borderRadius: 999, background: "var(--bg, #07090d)", border: "1px solid var(--border, #232a36)", color: "var(--ink-muted, #7d8590)" }}>agente: {st.agent}</span>}
                </div>
              </div>
              <button className="btn" onClick={() => setSelected(null)} aria-label="Chiudi" style={{ padding: "2px 10px" }}>×</button>
            </div>

            <div style={{ display: "flex", gap: 8, padding: "12px 16px", borderBottom: "1px solid var(--border, #232a36)" }}>
              {[
                { k: "Esecuzioni", v: st?.runs.length ?? 0 },
                { k: "Token", v: (st?.tokens ?? 0).toLocaleString("it-IT", { useGrouping: true }) },
                { k: "Costo", v: "€ " + (st?.cost ?? 0).toFixed(4) },
              ].map((m) => (
                <div key={m.k} style={{ flex: 1, background: "var(--bg, #07090d)", border: "1px solid var(--border, #232a36)", borderRadius: 10, padding: "8px 10px" }}>
                  <div style={{ fontSize: 10, color: "var(--ink-muted, #7d8590)" }}>{m.k}</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ink, #e6e9f0)", marginTop: 2 }}>{m.v}</div>
                </div>
              ))}
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: "10px 16px 16px" }}>
              {/* Deliverable = cosa ha effettivamente prodotto l'agente (accordion) */}
              {st?.output && st.output.trim() && (
                <div style={{ background: "var(--bg, #07090d)", border: "1px solid color-mix(in srgb, var(--good, #35d07f) 30%, var(--border, #232a36))", borderRadius: 12, marginBottom: 10, overflow: "hidden" }}>
                  <button onClick={() => setOpenDeliv((v) => !v)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, background: "transparent", border: "none", cursor: "pointer", padding: "10px 12px", color: "var(--ink, #e6e9f0)" }}>
                    <span style={{ color: "var(--good, #35d07f)", fontSize: 12 }}>{openDeliv ? "▾" : "▸"}</span>
                    <span style={{ fontSize: 12.5, fontWeight: 700 }}>Cosa ha prodotto l&apos;agente</span>
                    <span style={{ marginLeft: "auto", fontSize: 10, color: "var(--ink-muted, #7d8590)" }}>{st.output.length.toLocaleString("it-IT", { useGrouping: true })} car.</span>
                  </button>
                  {openDeliv && (
                    <div style={{ fontSize: 11.5, color: "var(--ink, #cfd4dd)", padding: "0 12px 12px", whiteSpace: "pre-wrap", lineHeight: 1.5, maxHeight: 320, overflowY: "auto" }}>
                      {st.output}
                    </div>
                  )}
                </div>
              )}

              {!st || st.runs.length === 0 ? (
                <div style={{ color: "var(--ink-muted, #7d8590)", fontSize: 12.5, padding: "24px 0", textAlign: "center" }}>
                  Nessuna esecuzione registrata per questo task.
                </div>
              ) : (
                <>
                  <div style={{ fontSize: 10, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--ink-muted, #7d8590)", margin: "2px 0 6px" }}>Attività (route ed esecuzioni)</div>
                  {st.runs.map((r) => {
                    const col = r.status === "error" ? "var(--bad, #ff6b6b)" : r.status === "success" ? "var(--good, #35d07f)" : "var(--warn, #f5b74e)";
                    const expanded = !!openRuns[r.id];
                    const long = (r.output_summary?.length ?? 0) > 240;
                    return (
                      <div key={r.id} style={{ background: "var(--bg, #07090d)", border: "1px solid var(--border, #232a36)", borderRadius: 12, padding: "10px 12px", marginTop: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ width: 7, height: 7, borderRadius: 999, background: col }} />
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink, #e6e9f0)" }}>{r.kind}</span>
                          <span style={{ marginLeft: "auto", fontSize: 11, color: col }}>{RUN_LABEL[r.status] ?? r.status}</span>
                        </div>
                        <div style={{ fontSize: 10.5, color: "var(--ink-muted, #7d8590)", marginTop: 5, display: "flex", flexWrap: "wrap", gap: "2px 10px" }}>
                          {r.model && <span>modello: {r.model}</span>}
                          {r.route && <span>route: {r.route}</span>}
                          <span>{new Date(r.started_at).toLocaleString("it-IT")}</span>
                        </div>
                        {(r.input_tokens != null || r.output_tokens != null) && (
                          <div style={{ fontSize: 10.5, color: "var(--ink-muted, #7d8590)", marginTop: 4 }}>
                            token in {r.input_tokens ?? 0} · out {r.output_tokens ?? 0}
                            {r.cost_eur != null && <> · € {Number(r.cost_eur).toFixed(4)}</>}
                          </div>
                        )}
                        {r.error && (
                          <div style={{ fontSize: 11, color: "var(--bad, #ff6b6b)", marginTop: 6, background: "color-mix(in srgb, var(--bad, #ff6b6b) 10%, transparent)", borderRadius: 8, padding: "6px 8px" }}>
                            {r.error}
                          </div>
                        )}
                        {r.output_summary && (
                          <>
                            <div style={{ fontSize: 11, color: "var(--ink-muted, #a6adb8)", marginTop: 6, whiteSpace: "pre-wrap", lineHeight: 1.5, maxHeight: expanded ? "none" : 84, overflow: "hidden" }}>
                              {r.output_summary}
                            </div>
                            {long && (
                              <button onClick={() => setOpenRuns((o) => ({ ...o, [r.id]: !expanded }))}
                                style={{ marginTop: 4, background: "transparent", border: "none", color: "var(--good, #35d07f)", fontSize: 11, cursor: "pointer", padding: 0 }}>
                                {expanded ? "mostra meno" : "mostra tutto ▾"}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* barra di lavoro: si crea e si opera senza uscire dalla lavagna */}
      <div className="pg-tools" data-ui>
        <button className="pg-tool primary" onClick={newTask} disabled={busyNode === "new"}>
          {busyNode === "new" ? "Creo…" : "+ Nuovo task"}
        </button>
        <span className="pg-tools-hint">
          ⑂ spezza · ▶ esegui · ❚❚ pausa · ✕ elimina · + dettagli
        </span>
      </div>

      {/* controlli flottanti (a sinistra: il dock Hermes sta in basso a destra) */}
      <div style={{ position: "absolute", left: 18, bottom: 18, display: "flex", gap: 8, zIndex: 2 }}>
        <button className="btn" onClick={() => setView((v) => ({ ...v, k: Math.min(2.2, v.k * 1.15) }))}>+</button>
        <button className="btn" onClick={() => setView((v) => ({ ...v, k: Math.max(0.35, v.k * 0.87) }))}>−</button>
        <button className="btn" onClick={fit}>Adatta</button>
        <button className="btn" onClick={() => { localStorage.removeItem(LS_KEY); setPos(defaults); }}>Reset layout</button>
      </div>
    </div>
  );
}
