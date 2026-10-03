"use client";

/**
 * L'imbuto degli acquisti e le richieste aperte, nella plancia.
 *
 * La prima casella dell'imbuto è l'**intento**, non il pagamento: senza,
 * «zero acquisti» e «tutti ci provano e il pagamento è rotto» sono lo stesso
 * numero, e sono due problemi diversi — uno è un prezzo da rivedere, l'altro
 * è fatturato che si perde ogni giorno.
 *
 * La colonna «per ipotesi» dice quanti pagamenti sono stati agganciati al loro
 * intento per indizio invece che per prova. Se cresce, vuol dire che il
 * riferimento non torna indietro da Whop: è un bug, non un dettaglio.
 */

import { useState } from "react";

const eur = (v: number | null | undefined) =>
  v == null ? "—" : new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" }).format(v);

export type Imbuto = {
  pack_slug: string; nome_pacchetto: string | null;
  prezzo: number | null; valore: number | null;
  aperti: number; pagati: number; abbandonati: number;
  incassato: number | null; valore_venduto: number | null;
  chiusi_per_ipotesi: number; ultimo: string | null;
};

export type Richiesta = {
  id: number; brand: string; tipo: string; stato: string;
  nota: string | null; chiesto_da: string | null; chiesto_il: string;
};

const NOME_RICHIESTA: Record<string, string> = {
  passa_a_jarvis: "Vuole passare ai crediti wizzadd.ai",
  torna_a_chiave: "Vuole tornare alla propria chiave KIE",
  ricarica_manuale: "Chiede una ricarica a mano",
};

const CONSEGUENZA: Record<string, string> = {
  passa_a_jarvis: "Accogliere mette l'account in modo «jarvis»: da quel momento le sue generazioni girano sul nostro pool e scalano il suo saldo.",
  torna_a_chiave: "Accogliere rimette l'account su «chiave tua»: torna a pagare il fornitore da sé, e il saldo residuo resta fermo dov'è.",
  ricarica_manuale: "Accogliere non accredita niente da solo: l'accredito si fa dal pannello dei conti, così resta esplicito quanto hai deciso di dare.",
};

export default function CreditiPlancia({ imbuto, richieste }: { imbuto: Imbuto[]; richieste: Richiesta[] }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  async function evadi(id: number, esito: "accolta" | "rifiutata") {
    setBusy(id); setErrore(null);
    try {
      const r = await fetch("/api/admin/pagamenti", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ azione: "richiesta_evadi", id, esito }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "non fatto"); return; }
      location.reload();
    } catch { setErrore("il server non ha risposto"); }
    finally { setBusy(null); }
  }

  const totAperti = imbuto.reduce((s, r) => s + r.aperti + r.pagati + r.abbandonati, 0);

  return (
    <>
      {richieste.length > 0 && (
        <div className="panel cpl-panel">
          <div className="panel-head">
            <h3>Richieste dei clienti</h3>
            <span className="tk-muted">{richieste.length} aperte</span>
          </div>
          {errore && <div className="cpl-err">{errore}</div>}
          <div className="cpl-rich">
            {richieste.map((r) => (
              <div className="cpl-r" key={r.id}>
                <div>
                  <b>{r.brand}</b>
                  <span>{NOME_RICHIESTA[r.tipo] ?? r.tipo}</span>
                  {r.nota && <em>«{r.nota}»</em>}
                  <i>
                    {r.chiesto_da ?? "—"} · {new Date(r.chiesto_il).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </i>
                  <p>{CONSEGUENZA[r.tipo] ?? ""}</p>
                </div>
                <div className="cpl-azioni">
                  <button type="button" className="cpl-si" disabled={busy === r.id} onClick={() => void evadi(r.id, "accolta")}>
                    Accogli
                  </button>
                  <button type="button" disabled={busy === r.id} onClick={() => void evadi(r.id, "rifiutata")}>
                    Rifiuta
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="panel cpl-panel">
        <div className="panel-head">
          <h3>Chi apre il checkout, e chi paga</h3>
          <span className="tk-muted">{totAperti === 0 ? "nessun tentativo ancora" : `${totAperti} tentativi`}</span>
        </div>
        {imbuto.length === 0 ? (
          <p className="tk-muted" style={{ fontSize: 12.5, lineHeight: 1.6, margin: 0 }}>
            Nessuno ha ancora aperto il checkout. Da qui in poi ogni pressione del bottone
            «Ricarica» lascia una riga <b>prima</b> di mandare il cliente su Whop: così «nessuno
            compra» e «il pagamento è rotto» smettono di essere lo stesso numero.
          </p>
        ) : (
          <>
            <div className="cst-scroll">
              <table className="tbl cst-tbl">
                <thead>
                  <tr>
                    <th>Pacchetto</th><th className="r">Prezzo</th><th className="r">Aperti</th>
                    <th className="r">Pagati</th><th className="r">Conversione</th>
                    <th className="r">Incassato</th><th className="r">Per ipotesi</th><th>Ultimo</th>
                  </tr>
                </thead>
                <tbody>
                  {imbuto.map((r) => {
                    const tentativi = r.aperti + r.pagati + r.abbandonati;
                    const conv = tentativi > 0 ? r.pagati / tentativi : null;
                    return (
                      <tr key={r.pack_slug}>
                        <td><b>{r.nome_pacchetto ?? r.pack_slug}</b></td>
                        <td className="r">{eur(r.prezzo)}</td>
                        <td className="r">{r.aperti}</td>
                        <td className="r">{r.pagati}</td>
                        <td className={`r ${conv != null && conv < 0.3 ? "cst-warn" : ""}`}>
                          {conv == null ? "—" : `${Math.round(conv * 100)}%`}
                        </td>
                        <td className="r">{eur(r.incassato)}</td>
                        <td className={`r ${r.chiusi_per_ipotesi > 0 ? "cst-warn" : ""}`}>
                          {r.chiusi_per_ipotesi || "—"}
                        </td>
                        <td className="cst-sub">
                          {r.ultimo ? new Date(r.ultimo).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="cst-nota">
              <b>Per ipotesi</b> conta i pagamenti agganciati al loro intento per indizio — stesso
              brand, stesso pacchetto, poche ore prima — invece che per prova. Se quel numero cresce
              vuol dire che Whop non ci rimanda il riferimento che gli passiamo nell&apos;URL, ed è
              un bug da chiudere: senza riferimento, due ricariche vicine dello stesso cliente si
              possono scambiare di posto.
            </p>
          </>
        )}
      </div>
    </>
  );
}
