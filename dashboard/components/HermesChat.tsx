"use client";

import { useEffect, useRef, useState } from "react";

type Msg = { role: string; content: string; created_at?: string };

export default function HermesChat({ initial }: { initial: Msg[] }) {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  async function send() {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true); setError(null); setText("");
    setMsgs((m) => [...m, { role: "ceo", content: message }]);
    try {
      const r = await fetch("/api/hermes/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const json = await r.json();
      if (!json.ok) throw new Error(json.error ?? "Errore sconosciuto");
      setMsgs((m) => [...m, { role: "hermes", content: json.reply }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: 480 }}>
      <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, paddingRight: 6 }}>
        {msgs.map((m, i) => (
          <div key={i} style={{
            alignSelf: m.role === "ceo" ? "flex-end" : "flex-start",
            maxWidth: "85%", padding: "9px 12px", borderRadius: 12, fontSize: 13.5, lineHeight: 1.5,
            whiteSpace: "pre-wrap",
            background: m.role === "ceo" ? "var(--accent-2, #2d4a7a)" : "var(--bg-deep, #10131a)",
            border: "1px solid var(--border)",
          }}>
            {m.content}
          </div>
        ))}
        {busy && <div style={{ color: "var(--ink-muted)", fontSize: 12.5 }}>Hermes sta leggendo lo stato…</div>}
        <div ref={endRef} />
      </div>
      {error && <div className="error-box" style={{ marginTop: 8 }}><strong>Errore:</strong> {error}</div>}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <input value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") send(); }}
          placeholder="Chiedi lo stato, approva, correggi la rotta…"
          style={{ flex: 1, background: "var(--bg-deep, #0b0e14)", color: "var(--ink, #e6e9f0)",
                   border: "1px solid var(--border)", borderRadius: 10, padding: "10px 12px", fontSize: 13.5 }} />
        <button className="btn" onClick={send} disabled={busy || !text.trim()}>Invia</button>
      </div>
    </div>
  );
}
