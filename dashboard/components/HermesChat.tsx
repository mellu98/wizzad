"use client";

import { useEffect, useRef, useState } from "react";

type Msg = { role: string; content: string; err?: boolean };

export default function HermesChat({ initial }: { initial: Msg[] }) {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  async function send() {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true); setText("");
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
      setMsgs((m) => [...m, { role: "hermes", err: true,
        content: "Non riesco a rispondere: " + (e instanceof Error ? e.message : String(e)) }]);
    } finally { setBusy(false); }
  }

  return (
    <div className="hm-chat">
      <div className="hm-chat-scroll">
        {msgs.map((m, i) => (
          <div key={i} className={`hm-msg ${m.role === "ceo" ? "ceo" : ""} ${m.err ? "err" : ""}`}>
            <div className="hm-avatar">{m.role === "ceo" ? "L" : "◈"}</div>
            <div>
              <div className="hm-bubble">{m.content}</div>
            </div>
          </div>
        ))}
        {busy && (
          <div className="hm-msg">
            <div className="hm-avatar">◈</div>
            <div className="hm-bubble hm-typing"><span /><span /><span /></div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="hm-input">
        <input value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") send(); }}
          placeholder="Chiedi lo stato, approva un piano, correggi la rotta…" />
        <button className="hm-send" onClick={send} disabled={busy || !text.trim()}>Invia</button>
      </div>
    </div>
  );
}
