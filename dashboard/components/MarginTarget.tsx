"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Lo slider del margine obiettivo. L'anteprima è calcolata con la stessa
// formula della view, così muovendo il cursore si vede subito dove finisce la
// soglia — ma il numero che conta resta quello che torna dal database.
export default function MarginTarget({
  margine, lookback, finestra, killMultiple, minOrdini,
  cpaTarget, cpaBreakeven, rAcq, cvarAcq, cfixAcq, aovLordo,
}: {
  margine: number; lookback: number; finestra: number; killMultiple: number; minOrdini: number;
  cpaTarget: number; cpaBreakeven: number; rAcq: number; cvarAcq: number; cfixAcq: number; aovLordo: number;
}) {
  const router = useRouter();
  const [m, setM] = useState(Math.round(margine * 100));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [avanzate, setAvanzate] = useState(false);
  const [win, setWin] = useState(finestra);
  const [look, setLook] = useState(lookback);
  const [kill, setKill] = useState(killMultiple);
  const [minO, setMinO] = useState(minOrdini);

  const eur = (v: number) => v.toFixed(2).replace(".", ",") + " €";
  const anteprima = rAcq * (1 - m / 100) - cvarAcq - cfixAcq;
  const roas = anteprima > 0 ? aovLordo / anteprima : null;
  const cambiato = m !== Math.round(margine * 100) || win !== finestra || look !== lookback
    || kill !== killMultiple || minO !== minOrdini;

  async function salva() {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/ads/soglie", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_net_margin: m / 100, lookback_days: look,
          decision_window_days: win, kill_multiple: kill, min_orders_for_verdict: minO,
        }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "errore");
      setMsg(`Salvato: CPA target ${eur(Number(j.soglie?.cpa_target ?? anteprima))}`);
      router.refresh();
    } catch (e) {
      setMsg("Fallito: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  }

  return (
    <div className="mt">
      <label className="mt-label">
        Margine netto che vuoi tenere
        <b className="mt-val">{m}%</b>
      </label>
      <input className="mt-slider" type="range" min={0} max={70} step={1}
        value={m} onChange={(e) => setM(Number(e.target.value))} />
      <div className="mt-scale"><span>0% (break-even)</span><span>35%</span><span>70%</span></div>

      <div className="mt-preview">
        <div>
          <span>CPA target</span>
          <b className={anteprima <= 0 ? "tk-bad" : ""}>{eur(anteprima)}</b>
        </div>
        <div>
          <span>ROAS su Meta</span>
          <b>{roas ? roas.toFixed(2).replace(".", ",") + "×" : "—"}</b>
        </div>
        <div>
          <span>Muro (break-even)</span>
          <b>{eur(cpaBreakeven)}</b>
        </div>
      </div>

      {anteprima <= 0 && (
        <p className="mt-warn">
          Con questo margine la soglia va sotto zero: nessuna inserzione può rientrarci.
          Prima va alzato il fatturato per ordine acquisito — cioè il tasso di consegna.
        </p>
      )}

      <button className="mt-more" type="button" onClick={() => setAvanzate((v) => !v)}>
        {avanzate ? "Nascondi" : "Mostra"} le regole di decisione
      </button>

      {avanzate && (
        <div className="mt-adv">
          <label>
            Finestra di analisi
            <input type="number" min={7} max={365} value={look} onChange={(e) => setLook(Number(e.target.value))} />
            <span>giorni di ordini su cui calcolare la soglia</span>
          </label>
          <label>
            Finestra di decisione
            <input type="number" min={1} max={90} value={win} onChange={(e) => setWin(Number(e.target.value))} />
            <span>giorni di ads su cui giudicare un&apos;inserzione</span>
          </label>
          <label>
            Stacca a zero ordini dopo
            <input type="number" min={1} max={10} step={0.5} value={kill} onChange={(e) => setKill(Number(e.target.value))} />
            <span>
              volte il CPA target. A {kill}× il rischio di spegnere un&apos;ad buona è{" "}
              {(100 * Math.exp(-kill)).toFixed(1).replace(".", ",")}%
            </span>
          </label>
          <label>
            Ordini minimi per dire “scala”
            <input type="number" min={1} max={50} value={minO} onChange={(e) => setMinO(Number(e.target.value))} />
            <span>sotto questa soglia un CPA basso è fortuna, non un segnale</span>
          </label>
        </div>
      )}

      <div className="mt-actions">
        {msg && <span className="tk-actions-msg">{msg}</span>}
        <button className="tk-btn" onClick={salva} disabled={busy || !cambiato} type="button">
          {busy ? "Salvo…" : cambiato ? "Salva obiettivi" : "Nessuna modifica"}
        </button>
      </div>

      <p className="mt-nota">
        Cambiare questi numeri ricalcola tutto: soglie, colori e verdetti nascono dalle view,
        non c&apos;è niente di salvato a valle da correggere. Il CPA target attuale è{" "}
        {eur(cpaTarget)}.
      </p>
    </div>
  );
}
