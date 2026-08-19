"use client";

// La chat dell'assistenza, alla Gorgias: bolle, domande rapide per partire,
// e il bottone che passa a un umano — sempre visibile, mai nascosto dietro
// tre menu. La conversazione è persistita: si torna e si riprende.

import { useEffect, useRef, useState } from "react";

type Msg = { id?: number; role: "user" | "assistant"; content: string };

const RAPIDE = [
  "Come creo la mia prima ad?",
  "Perché la generazione non parte?",
  "Quanto costa generare un'ad?",
  "Come uso la mia faccia come avatar?",
];

export default function AssistenzaChat({ iniziali }: { iniziali: Msg[] }) {
  const [messaggi, setMessaggi] = useState<Msg[]>(iniziali);
  const [testo, setTesto] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fondoRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { fondoRef.current?.scrollIntoView({ block: "end" }); }, [messaggi.length, busy]);

  async function invia(contenuto?: string) {
    const msg = (contenuto ?? testo).trim();
    if (!msg || busy) return;
    setTesto(""); setErr(null); setBusy(true);
    setMessaggi((m) => [...m, { role: "user", content: msg }]);
    try {
      const r = await fetch("/api/assistenza", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testo: msg }),
      });
      const j = await r.json();
      if (!j.ok) { setErr(j.error ?? "errore"); return; }
      setMessaggi((m) => [...m, { role: "assistant", content: j.risposta }]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  async function umano() {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/assistenza", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "umano" }),
      });
      const j = await r.json();
      if (!j.ok) { setErr(j.error ?? "errore"); return; }
      setMessaggi((m) => [...m, { role: "assistant", content: j.risposta }]);
    } finally { setBusy(false); }
  }

  return (
    <div className="asx">
      <div className="asx-filo">
        {messaggi.length === 0 && (
          <div className="asx-benvenuto">
            <b>Ciao! Sono l&apos;assistenza di Jarvis.</b>
            <p>Rispondo su come si usa lo Studio, i costi, gli avatar, le integrazioni. Se non so una cosa te lo dico — e c&apos;è sempre il bottone per parlare con una persona.</p>
            <div className="asx-rapide">
              {RAPIDE.map((q) => (
                <button key={q} type="button" onClick={() => void invia(q)} disabled={busy}>{q}</button>
              ))}
            </div>
          </div>
        )}
        {messaggi.map((m, i) => (
          <div key={m.id ?? `n${i}`} className={`asx-msg ${m.role}`}>
            {m.role === "assistant" && <span className="asx-chi" aria-hidden>◈</span>}
            <div className="asx-bolla">{m.content}</div>
          </div>
        ))}
        {busy && (
          <div className="asx-msg assistant">
            <span className="asx-chi" aria-hidden>◈</span>
            <div className="asx-bolla asx-scrive"><i /><i /><i /></div>
          </div>
        )}
        {err && <p className="tk-bad" style={{ fontSize: 12.5 }}>{err}</p>}
        <div ref={fondoRef} />
      </div>

      <div className="asx-barra">
        <input
          value={testo} onChange={(e) => setTesto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void invia(); } }}
          placeholder="Scrivi la tua domanda…" disabled={busy}
        />
        <button className="sb-all" type="button" onClick={() => void invia()} disabled={busy || !testo.trim()}>
          {busy ? "…" : "Invia"}
        </button>
        <button className="tk-btn" type="button" onClick={() => void umano()} disabled={busy}
          title="La conversazione passa a una persona: ti rispondiamo all'email dell'account">
          👤 Chiedi a un umano
        </button>
      </div>
    </div>
  );
}
