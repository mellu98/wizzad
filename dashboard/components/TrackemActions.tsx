"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Rilancia l'attribuzione a mano. Il risultato mostrato è quello reale
// riletto dal database, non un "fatto" di cortesia.
export default function TrackemActions() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function riattribuisci() {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/trackem/attribute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const raw = await r.text();
      let j: { ok?: boolean; error?: string; esaminati?: number; attribuiti?: number; non_attribuiti?: number };
      try { j = JSON.parse(raw); } catch { throw new Error(`Risposta non valida (${r.status})`); }
      if (!j.ok) throw new Error(j.error ?? "errore sconosciuto");
      setMsg(`${j.attribuiti} ordini agganciati su ${j.esaminati} esaminati · ${j.non_attribuiti} senza sorgente`);
      router.refresh();
    } catch (e) {
      setMsg("Fallito: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  }

  return (
    <div className="tk-actions">
      {msg && <span className="tk-actions-msg">{msg}</span>}
      <button className="tk-btn" onClick={riattribuisci} disabled={busy}>
        {busy ? "Attribuisco…" : "Ricalcola attribuzione"}
      </button>
    </div>
  );
}
