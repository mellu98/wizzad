"use client";

import { useEffect, useState } from "react";
import PlaygroundCanvas from "@/components/PlaygroundCanvas";
import SiaBoard from "@/components/SiaBoard";

type Source = { id: string; label: string; detail: string; active: boolean };
type AgentNode = { id: string; label: string; active: boolean };
type TaskNode = { id: number; label: string; status: string; agent: string | null };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TaskStats = Record<number, any>;

const LS = "hermes.playground.mode.v1";

export default function PlaygroundShell(props: { sources: Source[]; agents: AgentNode[]; tasks: TaskNode[]; taskStats: TaskStats }) {
  const [mode, setMode] = useState<"canvas" | "sia">("canvas");
  useEffect(() => { const m = localStorage.getItem(LS); if (m === "sia" || m === "canvas") setMode(m); }, []);
  function pick(m: "canvas" | "sia") { setMode(m); localStorage.setItem(LS, m); }

  return (
    <>
      {mode === "canvas" ? <PlaygroundCanvas {...props} /> : (
        <div style={{ position: "fixed", inset: 0, zIndex: 1, background: "radial-gradient(circle at 60% 20%, rgba(53,208,127,.06), transparent 55%), var(--bg, #07090d)", overflow: "hidden" }}>
          <SiaBoard />
        </div>
      )}
      {/* toggle vista */}
      <div className="pg-toggle">
        <button className={mode === "canvas" ? "on" : ""} onClick={() => pick("canvas")}>Lavagna</button>
        <button className={mode === "sia" ? "on" : ""} onClick={() => pick("sia")}>Flusso SIA</button>
      </div>
    </>
  );
}
