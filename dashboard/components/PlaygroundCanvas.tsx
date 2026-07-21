"use client";

// Lavagna live stile node-editor: Fonti → HERMES → Agenti → Task.
// I collegamenti animati indicano cosa sta leggendo/usando l'orchestrator ORA
// (derivato da task in corso e freschezza fonti). Refresh dal server component.

type Source = { id: string; label: string; detail: string; active: boolean };
type AgentNode = { id: string; label: string; active: boolean };
type TaskNode = { id: number; label: string; status: string; agent: string | null };

export default function PlaygroundCanvas({ sources, agents, tasks }: {
  sources: Source[]; agents: AgentNode[]; tasks: TaskNode[];
}) {
  const W = 1060, H = 560;
  const cx = W / 2, cy = H / 2;
  const srcX = 130, agX = W - 230, taskY = H - 74;

  const srcPos = sources.map((s, i) => ({ ...s, x: srcX, y: 70 + i * ((H - 180) / Math.max(1, sources.length - 1 || 1)) }));
  const agPos = agents.map((a, i) => ({ ...a, x: agX, y: 70 + i * ((H - 180) / Math.max(1, agents.length - 1 || 1)) }));
  const taskPos = tasks.slice(0, 5).map((t, i) => ({ ...t, x: 150 + i * ((W - 320) / Math.max(1, Math.min(5, tasks.length) - 1 || 1)), y: taskY }));

  const edge = (x1: number, y1: number, x2: number, y2: number, active: boolean, key: string) => (
    <path key={key}
      d={`M ${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`}
      fill="none"
      stroke={active ? "var(--good, #35d07f)" : "var(--border, #232a36)"}
      strokeWidth={active ? 2 : 1.2}
      strokeDasharray={active ? "6 6" : undefined}
      style={active ? { animation: "dashmove 1.2s linear infinite" } : undefined}
      opacity={active ? 0.95 : 0.55}
    />
  );

  const box = (x: number, y: number, w: number, title: string, sub: string, active: boolean, key: string) => (
    <g key={key} transform={`translate(${x - w / 2}, ${y - 26})`}>
      <rect width={w} height={52} rx={12}
        fill="var(--bg-deep, #0d1017)"
        stroke={active ? "var(--good, #35d07f)" : "var(--border, #232a36)"}
        strokeWidth={active ? 1.6 : 1} />
      {active && <circle cx={w - 12} cy={12} r={3.5} fill="var(--good, #35d07f)" />}
      <text x={12} y={21} fill="var(--ink, #e6e9f0)" fontSize={12.5} fontWeight={600}>{title}</text>
      <text x={12} y={38} fill="var(--ink-muted, #7d8590)" fontSize={10.5}>{sub}</text>
    </g>
  );

  return (
    <div style={{ overflowX: "auto", border: "1px solid var(--border)", borderRadius: 14, background: "radial-gradient(circle at 50% 40%, rgba(53,208,127,.05), transparent 60%), var(--bg, #0a0d12)" }}>
      <style>{`@keyframes dashmove { to { stroke-dashoffset: -24; } }`}</style>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: "block", minWidth: 900, width: "100%" }}>
        {srcPos.map((s) => edge(s.x + 80, s.y, cx - 90, cy, s.active, "es" + s.id))}
        {agPos.map((a) => edge(cx + 90, cy, a.x - 85, a.y, a.active, "ea" + a.id))}
        {taskPos.map((t) => edge(cx, cy + 30, t.x, t.y - 26, t.status === "in_progress", "et" + t.id))}

        {srcPos.map((s) => box(s.x, s.y, 160, s.label, s.detail, s.active, "s" + s.id))}
        {agPos.map((a) => box(a.x, a.y, 170, a.label, a.active ? "al lavoro" : "in attesa", a.active, "a" + a.id))}
        {taskPos.map((t) => box(t.x, t.y, 190, t.label.slice(0, 26) + (t.label.length > 26 ? "…" : ""), t.agent ? "agente: " + t.agent : t.status, t.status === "in_progress", "t" + t.id))}

        <g transform={`translate(${cx - 90}, ${cy - 34})`}>
          <rect width={180} height={68} rx={16} fill="var(--bg-deep, #0d1017)" stroke="var(--good, #35d07f)" strokeWidth={1.8} />
          <text x={90} y={30} textAnchor="middle" fill="var(--ink, #e6e9f0)" fontSize={15} fontWeight={700}>HERMES</text>
          <text x={90} y={49} textAnchor="middle" fill="var(--ink-muted)" fontSize={10.5}>orchestrator · ciclo S-D-M-V-I-A-I</text>
        </g>
      </svg>
    </div>
  );
}
