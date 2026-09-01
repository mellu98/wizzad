"use client";

// Una scheda per abbonamento: il prodotto Whop che lo vende, il link di
// checkout pronto da copiare, e cosa è successo davvero su quel prodotto.
//
// I numeri vengono dagli eventi registrati e dagli account — non da un
// contatore scritto a parte. Un piano senza prodotto mappato è dichiarato
// come tale: è il caso in cui i pagamenti arrivano e finiscono «da abbinare».

import { useState } from "react";
import type { PianoWhop } from "@/lib/pagamenti";

const eur = (v: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v);
const giorno = (v: string) => new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function AbbonamentiWhop({ piani }: { piani: PianoWhop[] }) {
  const [copiato, setCopiato] = useState<string | null>(null);
  const visibili = piani.filter((p) => p.attivo);
  if (visibili.length === 0) return null;

  const copia = async (slug: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiato(slug);
      setTimeout(() => setCopiato(null), 1600);
    } catch { /* clipboard negata: il link resta selezionabile dal bottone Apri */ }
  };

  return (
    <div className="panel" style={{ marginTop: 18 }}>
      <div className="panel-head">
        <h3>Abbonamenti — un piano, un prodotto</h3>
        <span className="tk-muted">chi lo vende su Whop, con quale link, e cosa è arrivato davvero</span>
      </div>
      <div className="abw-griglia">
        {visibili.map((p) => (
          <div className="abw-card" key={p.slug}>
            <div className="abw-testa">
              <b>{p.nome}</b>
              <span className="tk-muted">
                {p.gratuito ? "gratuito" : `${eur(p.prezzo_mese)}/mese`}
                {p.tetto_ai != null && ` · tetto AI ${eur(p.tetto_ai)}/sett`}
              </span>
            </div>
            <div className="abw-riga">
              <span className="tk-muted">Abbonati attivi</span>
              <b>{p.abbonati}</b>
              <span className="tk-muted">{p.via_whop} via Whop</span>
            </div>
            {p.whop_id ? (
              <>
                <div className="abw-riga">
                  <span className="tk-muted">Prodotto</span>
                  <code>{p.whop_id}</code>
                </div>
                <div className="abw-riga">
                  <span className="tk-muted">Eventi</span>
                  <b>{p.eventi}</b>
                  <span className="tk-muted">
                    {p.eventi_30g} negli ultimi 30g
                    {p.errori > 0 && <span className="tk-bad"> · {p.errori} da guardare</span>}
                    {p.ultimo_evento && ` · ultimo ${giorno(p.ultimo_evento)}`}
                  </span>
                </div>
                {p.checkout_url ? (
                  <div className="abw-azioni">
                    <a className="skl-ghost" href={p.checkout_url} target="_blank" rel="noreferrer">Apri checkout ↗</a>
                    <button className="skl-ghost" type="button" onClick={() => void copia(p.slug, p.checkout_url as string)}>
                      {copiato === p.slug ? "Copiato ✓" : "Copia link"}
                    </button>
                  </div>
                ) : (
                  <p className="tk-muted abw-nota">Nessun link di checkout: aggiungilo nella mappa qui sotto e resta a portata di copia.</p>
                )}
              </>
            ) : (
              <p className="tk-muted abw-nota">
                <span className="tk-bad">Nessun prodotto Whop mappato.</span> Un pagamento per questo
                piano arriverebbe «da abbinare»: mappalo nella sezione Prodotti Whop qui sotto.
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
