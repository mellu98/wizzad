"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Scarica da Meta anagrafica e insights per inserzione, poi ricalcola
// l'attribuzione: i due pezzi vanno insieme, il CPA reale nasce dal loro
// incrocio. L'esito mostrato è quello vero, errore compreso.
export default function AdsSyncButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ko, setKo] = useState(false);

  async function aggiorna() {
    if (busy) return;
    setBusy(true); setMsg(null); setKo(false);
    try {
      const r = await fetch("/api/ads/sync", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: 14 }),
      });
      const raw = await r.text();
      let j: { ok?: boolean; meta?: { detail?: string }; attribuzione?: { attribuiti?: number; esaminati?: number } };
      try { j = JSON.parse(raw); } catch { throw new Error(`Risposta non valida (${r.status})`); }
      if (!j.ok) { setKo(true); setMsg(j.meta?.detail ?? "Aggiornamento fallito"); return; }
      const a = j.attribuzione;
      setMsg(`${j.meta?.detail ?? "aggiornato"}${a ? ` · ${a.attribuiti}/${a.esaminati} ordini agganciati` : ""}`);
      router.refresh();
    } catch (e) {
      setKo(true);
      setMsg(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  return (
    <div className="tk-actions">
      {msg && <span className={`tk-actions-msg ${ko ? "tk-bad" : ""}`}>{msg}</span>}
      <button className="tk-btn" onClick={aggiorna} disabled={busy} type="button">
        {busy ? "Aggiorno…" : "Aggiorna da Meta"}
      </button>
    </div>
  );
}
