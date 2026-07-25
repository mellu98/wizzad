"use client";

import { useEffect, useState } from "react";
import PlaygroundCanvas from "@/components/PlaygroundCanvas";
import PlaygroundControlRoom, { type AgentExecution, type TraceTask } from "@/components/PlaygroundControlRoom";
import SiaBoard from "@/components/SiaBoard";

type Source = { id: string; label: string; detail: string; active: boolean };
type AgentNode = { id: string; label: string; active: boolean };
type SubNode = { id: number; label: string; status: string; agent: string | null };
type TaskNode = { id: number; label: string; status: string; agent: string | null; subtasks?: SubNode[] };
type CanvasRun = {
  id: number; task_id: number | null; kind: string; route: string | null; model: string | null;
  status: string; input_tokens: number | null; output_tokens: number | null; total_tokens: number | null;
  cost_eur: number | null; error: string | null; output_summary: string | null; started_at: string;
};
type TaskStats = Record<number, {
  title: string; status: string; agent: string | null; runs: CanvasRun[]; tokens: number;
  cost: number; output: string | null; how: string | null;
}>;

type Props = {
  sources: Source[];
  agents: AgentNode[];
  tasks: TaskNode[];
  taskStats: TaskStats;
  traces: TraceTask[];
  agentExecutions: AgentExecution[];
};

type Mode = "control" | "canvas" | "sia";
const LS = "hermes.playground.mode.v2";

export default function PlaygroundShell({ traces, agentExecutions, ...canvasProps }: Props) {
  const [mode, setMode] = useState<Mode>("control");

  useEffect(() => {
    const saved = localStorage.getItem(LS);
    if (saved === "control" || saved === "canvas" || saved === "sia") setMode(saved);
  }, []);

  function pick(next: Mode) {
    setMode(next);
    localStorage.setItem(LS, next);
  }

  return (
    <>
      {mode === "control" && <PlaygroundControlRoom traces={traces} agentExecutions={agentExecutions} />}
      {mode === "canvas" && <PlaygroundCanvas {...canvasProps} />}
      {mode === "sia" && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1, background: "radial-gradient(circle at 60% 20%, rgba(53,208,127,.06), transparent 55%), var(--bg, #07090d)", overflow: "hidden" }}>
          <SiaBoard />
        </div>
      )}
      <nav className="pg-toggle" aria-label="Vista Playground">
        <button className={mode === "control" ? "on" : ""} onClick={() => pick("control")}>Control room</button>
        <button className={mode === "canvas" ? "on" : ""} onClick={() => pick("canvas")}>Lavagna</button>
        <button className={mode === "sia" ? "on" : ""} onClick={() => pick("sia")}>Flusso SIA</button>
      </nav>
    </>
  );
}
