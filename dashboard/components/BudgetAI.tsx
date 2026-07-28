"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Il tetto giornaliero del lavoro AI. Zero significa fermo, ed è il default:
// un sistema che può spendere da solo non deve poterlo fare per distrazione.
export default function BudgetAI({
  cap, autonomous, prenotato, speso, residuo, operazioni,
}: {
  cap: number; autonomous: boolean; prenotato: number; speso: number; residuo: number; operazioni: number;
}) {
  const router = useRouter();
  const [valore, setValore] = useState(cap);
  const [auto, setAuto] = useState(autonomous);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const eur = (v: number) => v.toFixed(2).replace(".", ",") + " €";
  const cambiato = valore !== cap || auto !== autonomous;
  const usato = cap > 0 ? Math.min(100, (100 * (speso + prenotato)) / cap) : 0;

  async function salva() {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/studio/budget", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ daily_cap: valore, autonomous: auto }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "errore");
      setMsg(`Salvato: tetto ${eur(valore)}/giorno`);
      router.refresh();
    } catch (e) {
      setMsg("Fallito: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  }

  return (
    <div className="bg-ai">
      <div className="bg-bar"><div className="bg-fill" style={{ width: `${usato}%` }} /></div>
      <div className="bg-legend">
        <span>Speso {eur(speso)}</span>
        <span>Prenotato {eur(prenotato)}</span>
        <span>Residuo <b>{eur(residuo)}</b></span>
      </div>

      <label className="bg-field">
        Tetto giornaliero
        <div className="bg-input">
          <input type="number" min={0} max={10000} step={1} value={valore}
            onChange={(e) => setValore(Number(e.target.value))} />
          <span>€ / giorno</span>
        </div>
      </label>

      <label className="bg-check">
        <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
        <span>
          <b>Modalità autonoma</b>
          <em>Il sistema può lavorare da solo dentro il tetto. Spenta, ogni generazione parte da te o dal tuo Claude.</em>
        </span>
      </label>

      <div className="mt-actions">
        {msg && <span className="tk-actions-msg">{msg}</span>}
        <button className="tk-btn" onClick={salva} disabled={busy || !cambiato} type="button">
          {busy ? "Salvo…" : cambiato ? "Salva" : "Nessuna modifica"}
        </button>
      </div>

      <p className="mt-nota">
        Oggi {operazioni} operazioni completate. Il costo reale arriva dal provider a generazione
        finita: fino a quel momento vale la stima, prenotata.
      </p>
    </div>
  );
}
