"use client";

// La caccia agli angoli, nella Bibbia.
//
// Dice PRIMA del clic quante famiglie di angoli il banco copre e quali
// mancano (il conto viene dai tag, lib/bibbia/angoli-conti.ts), poi cerca:
// Bibbia intera + web, angoli nuovi taggati, i rapporti di prezzo ricontrollati
// a codice. Il risultato si scrive in coda alla sezione angoli, col backup.

import { useState } from "react";
import Link from "next/link";
import { leggiJson } from "@/lib/leggi-json";

type Esito = {
  esito: "scritta" | "proposta"; angoli: string; scartati: string; usato_web: boolean;
  famiglie_nuove: string[]; coperte: number; totali: number; ancora_mancanti: string[]; da_verificare: string[];
};

export default function BibbiaAngoli({ coperte, totali, mancanti }: { coperte: number; totali: number; mancanti: string[] }) {
  const [nota, setNota] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);

  async function cerca() {
    setBusy(true); setErr(null); setEsito(null);
    const r = await leggiJson(await fetch("/api/bibbia/angoli", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nota: nota.trim() || undefined }),
    }));
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setEsito(r as unknown as Esito);
  }

  const c = esito ? esito.coperte : coperte;
  const m = esito ? esito.ancora_mancanti : mancanti;

  return (
    <section className="ban">
      <div className="ban-testa">
        <div>
          <h2 className="sth-h">Angoli per le ads</h2>
          <p className="ban-sotto">
            {c} famiglie di angoli su {totali} coperte nel banco.
            {m.length > 0 && <> Mancano: {m.slice(0, 4).join(", ")}{m.length > 4 ? ` e altre ${m.length - 4}` : ""}.</>}
          </p>
        </div>
        <span className="ban-barra" role="progressbar" aria-valuenow={c} aria-valuemin={0} aria-valuemax={totali} aria-label={`${c} su ${totali}`}>
          <i style={{ width: `${Math.round((c / Math.max(1, totali)) * 100)}%` }} />
        </span>
      </div>
      <div className="ban-riga">
        <input className="stm-input" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={500}
          placeholder="Facoltativo: dove guardare (es. «il prezzo contro il dentista», «chi compra per il partner»)" aria-label="Indicazione per la ricerca" />
        <button className="btn primary" type="button" disabled={busy} onClick={() => void cerca()}>
          {busy ? "Cerco… (1-2 minuti)" : "Trova nuovi angoli"}
        </button>
      </div>
      <p className="pgd-nota">Legge tutta la Bibbia e il web, parte dalle famiglie che mancano, ricontrolla ogni «N volte meno» sugli importi. Scrive in coda alla sezione angoli, con il backup. Costa qualche centesimo.</p>
      {err && <p className="pgd-warn" role="alert">{err}</p>}
      {esito && (
        <div className="ban-esito">
          <p className="ban-ok">
            {esito.esito === "proposta" ? "La sezione è bloccata: gli angoli sono una proposta nel Centro Approvazioni." : "Scritti nella sezione angoli."}
            {esito.usato_web ? " Con ricerca web." : ""}
            {" "}<Link href="/bibbia/04-strategia">Apri la strategia →</Link>
          </p>
          {esito.da_verificare.length > 0 && (
            <div className="stm-blocco" role="alert">
              <b>Da verificare prima di usarli:</b>
              <ul>{esito.da_verificare.map((d) => <li key={d}>{d}</li>)}</ul>
            </div>
          )}
          <pre className="ban-testo">{esito.angoli}</pre>
          {esito.scartati && (
            <details className="stm-dettagli"><summary>Scartati e perché</summary><pre className="ban-testo">{esito.scartati}</pre></details>
          )}
        </div>
      )}
    </section>
  );
}
