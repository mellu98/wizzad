"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Manda un evento di prova lungo la strada vera e riporta i due esiti
// separati: scrittura e inoltro a Meta. Se qualcosa non va, si vede subito
// quale dei due pezzi è rotto.
export default function TrackemSelfTest() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ ok: boolean; scrittura?: string; meta?: string; meta_ok?: boolean; error?: string; step?: string } | null>(null);

  async function prova() {
    if (busy) return;
    setBusy(true); setOut(null);
    try {
      const r = await fetch("/api/trackem/test", { method: "POST" });
      const raw = await r.text();
      try { setOut(JSON.parse(raw)); }
      catch { setOut({ ok: false, error: `Risposta non valida (${r.status})` }); }
      router.refresh();
    } catch (e) {
      setOut({ ok: false, error: e instanceof Error ? e.message : String(e) });
    } finally { setBusy(false); }
  }

  return (
    <div className="tk-actions">
      {out && (
        <span className="tk-actions-msg">
          {out.ok
            ? <>Scrittura: <b className="tk-good">ok</b> · Meta: <b className={out.meta_ok ? "tk-good" : "tk-bad"}>{out.meta}</b></>
            : <span className="tk-bad">{out.step ? `${out.step}: ` : ""}{out.error}</span>}
        </span>
      )}
      <button className="tk-btn" onClick={prova} disabled={busy} type="button">
        {busy ? "Provo…" : "Manda evento di prova"}
      </button>
    </div>
  );
}
