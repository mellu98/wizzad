"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const NEXT: Record<string, { to: string; label: string }[]> = {
  todo: [{ to: "in_progress", label: "Avvia" }],
  in_progress: [{ to: "review", label: "→ Review" }, { to: "blocked", label: "Blocca" }],
  review: [{ to: "done", label: "Approva ✓" }, { to: "in_progress", label: "Rimanda" }],
  blocked: [{ to: "todo", label: "Sblocca" }],
  done: [],
};

export function MoveButtons({ id, status }: { id: number; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function act(body: object) {
    setBusy(true);
    await fetch("/api/hermes/task", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...body }) });
    router.refresh(); setBusy(false);
  }
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
      {(NEXT[status] ?? []).map((n) => (
        <button key={n.to} className="btn" disabled={busy} onClick={() => act({ action: "move", status: n.to })} style={{ fontSize: 11.5, padding: "3px 8px" }}>{n.label}</button>
      ))}
      {(status === "done" || status === "cancelled") && (
        <button className="btn" disabled={busy} onClick={() => act({ action: "archive" })} style={{ fontSize: 11.5, padding: "3px 8px" }}>Archivia</button>
      )}
      {status !== "done" && status !== "cancelled" && (
        <button className="btn" disabled={busy}
          onClick={() => { if (confirm("Cestinare questo task? Uscirà dalla board operativa.")) act({ action: "cancel" }); }}
          title="Cestina il task (lo porta in 'cancelled')"
          style={{ fontSize: 11.5, padding: "3px 8px", marginLeft: "auto", color: "var(--bad)" }}>🗑 Cestina</button>
      )}
    </div>
  );
}

export function FeedbackBox({ id, rating, note }: { id: number; rating: string | null; note: string | null }) {
  const router = useRouter();
  const [text, setText] = useState(note ?? "");
  const [busy, setBusy] = useState(false);
  async function send(r: "ok" | "ko") {
    setBusy(true);
    await fetch("/api/hermes/task", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action: "feedback", rating: r, note: text || null }) });
    router.refresh(); setBusy(false);
  }
  if (rating) {
    return <div style={{ fontSize: 12.5, color: rating === "ok" ? "var(--good)" : "var(--bad)" }}>
      Feedback: {rating === "ok" ? "lavoro ok ✓" : "da migliorare ✗"} {note ? `— ${note}` : ""}
    </div>;
  }
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6 }}>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nota: cosa andava bene/male, cosa cambiare…"
        style={{ flex: 1, background: "var(--bg-deep, #0b0e14)", color: "var(--ink)", border: "1px solid var(--border)", borderRadius: 8, padding: "6px 9px", fontSize: 12.5 }} />
      <button className="btn" disabled={busy} onClick={() => send("ok")} style={{ fontSize: 11.5 }}>OK</button>
      <button className="btn" disabled={busy} onClick={() => send("ko")} style={{ fontSize: 11.5 }}>KO</button>
    </div>
  );
}
