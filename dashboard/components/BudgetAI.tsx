"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";

// Il tetto SETTIMANALE del lavoro AI. Zero significa fermo, ed è il default:
// un sistema che può spendere da solo non deve poterlo fare per distrazione.
//
// La settimana e non il giorno perché un'ad si genera in un pomeriggio: un
// tetto giornaliero ferma a metà lavoro chi monta venti clip in un giorno, e
// butta via 28 tetti su 30 a chi lavora due giorni al mese.
export default function BudgetAI({
  cap, autonomous, prenotato, speso, residuo, operazioni,
  inizio = null, ancorata = false, morde = "tetto", saldo = null,
}: {
  cap: number; autonomous: boolean; prenotato: number; speso: number; residuo: number; operazioni: number;
  inizio?: string | null; ancorata?: boolean; morde?: "tetto" | "saldo"; saldo?: number | null;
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
        body: JSON.stringify({ weekly_cap: valore, autonomous: auto }),
      });
      const j = await leggiJson(r);
      if (!j.ok) throw new Error(j.error ?? "errore");
      setMsg(`Salvato: tetto ${eur(valore)}/settimana`);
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
        {inizio && (
          <span className="tk-muted">
            settimana dal {inizio} {ancorata ? "(ciclo del tuo abbonamento)" : "(ultimi 7 giorni)"}
          </span>
        )}
      </div>
      {/* Quale dei due vincoli sta mordendo. Senza, «non puoi generare» manda
          ad alzare il tetto chi doveva ricaricare. */}
      {morde === "saldo" && saldo != null && (
        <p className="bg-morde">
          Il limite adesso non è il tetto: sono i <b>crediti</b>, ne restano {eur(Math.max(saldo, 0))}.
          Alzare questo numero non cambia niente.
        </p>
      )}

      <label className="bg-field">
        Tetto settimanale
        <div className="bg-input">
          <input type="number" min={0} max={70000} step={5} value={valore}
            onChange={(e) => setValore(Number(e.target.value))} />
          <span>€ / settimana</span>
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
