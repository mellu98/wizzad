"use client";

import { useState } from "react";

type Msg = { role: "user" | "ai"; content: string };

const SUGGESTIONS = [
  "Quanto ho guadagnato a maggio?",
  "Perché luglio è negativo?",
  "Dove sto perdendo soldi?",
];

export default function ChatPanel() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setMessages((m) => [...m, { role: "user", content: message }]);
    setInput("");
    setBusy(true);
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const json = await r.json();
      if (json.ok) {
        setMessages((m) => [...m, { role: "ai", content: json.reply }]);
      } else {
        setMessages((m) => [...m, { role: "ai", content: json.error ?? "Errore sconosciuto" }]);
      }
    } catch (e) {
      setMessages((m) => [
        ...m,
        { role: "ai", content: e instanceof Error ? e.message : String(e) },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h3>Chiedi ai dati</h3>
      </div>

      <div className="chat-box">
        {messages.length === 0 ? (
          <div style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
            Fai una domanda sui tuoi numeri: P&amp;L, COD, ads.
          </div>
        ) : (
          messages.map((m, i) => (
            <div key={i} className={`chat-msg ${m.role}`}>
              {m.content}
            </div>
          ))
        )}
        {busy && <div className="chat-msg ai">…</div>}
      </div>

      <div className="chips-row">
        {SUGGESTIONS.map((s) => (
          <button key={s} className="chip-sugg" onClick={() => send(s)} disabled={busy}>
            {s}
          </button>
        ))}
      </div>

      <div className="chat-input-row">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") send(input);
          }}
          placeholder="Chiedi ai dati…"
          disabled={busy}
        />
        <button className="btn primary" onClick={() => send(input)} disabled={busy || !input.trim()}>
          Invia
        </button>
      </div>
    </div>
  );
}
