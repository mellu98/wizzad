"use client";

/**
 * Le card per comprare crediti.
 *
 * Una card dice tre cose, in quest'ordine: quanto paghi, **cosa ci fai**, e
 * quanto rende un euro. La seconda è quella che manca ovunque: «50 € di
 * generazione» non aiuta nessuno a decidere, «≈ 68 clip da 6-10 secondi» sì —
 * e quel numero viene dai costi MISURATI, non da una stima scritta a mano.
 *
 * Il bottone non è un link a Whop. Passa dal server, che **scrive l'intento**
 * prima di mandare via il cliente: senza quella riga, un checkout che non si
 * chiude non lascia niente, e dalla plancia non si distingue «nessuno compra»
 * da «il pagamento è rotto».
 */

import { useState } from "react";
import { resa, cosaCiFai, ilPiuConveniente, consiglia, plurale, type Pacchetto, type CostoTipo } from "@/lib/crediti-conti";

const eur = (v: number, d = 0) =>
  new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR", minimumFractionDigits: d, maximumFractionDigits: d }).format(v);

type Props = {
  packs: (Pacchetto & {
    whop: string | null;
    /** il prezzo di listino, quando il piano applica uno sconto */
    pieno?: number | null;
    risparmio?: number;
  })[];
  costi: CostoTipo[];
  /** media giornaliera di consumo: serve a consigliare la taglia giusta */
  ritmo: number;
  /** false quando l'account paga il fornitore con la sua chiave */
  acquistabile: boolean;
  /** lo sconto che il piano porta sui pacchetti, da 0 a 1 */
  sconto?: number;
  nomePiano?: string | null;
  /**
   * La riga sul piano superiore. Arriva gia' decisa dal server: conviene, non
   * conviene, o da quanto converrebbe. Se e' null non c'e' niente di onesto da
   * dire, e non si scrive niente — non si riempie con uno slogan.
   */
  riga?: string | null;
};

export default function CreditiPacchetti({
  packs, costi, ritmo, acquistabile, sconto = 0, nomePiano = null, riga = null,
}: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  const conveniente = ilPiuConveniente(packs);
  const consigliato = consiglia(packs, ritmo);

  async function compra(slug: string) {
    setBusy(slug); setErrore(null);
    try {
      const r = await fetch("/api/crediti", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ azione: "checkout", pack: slug }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non è partito"); return; }
      if (!j.url) {
        // L'intento è stato scritto lo stesso: si vede che ci hai provato, e
        // il pacchetto va collegato a Whop. Meglio dirlo che aprire una
        // pagina che non esiste.
        setErrore("Questo pacchetto non è ancora collegato al pagamento. La richiesta è registrata: lo attiviamo e ti scriviamo.");
        return;
      }
      window.location.href = j.url as string;
    } catch {
      setErrore("Il server non ha risposto");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {errore && <div className="crd-err">{errore}</div>}
      {/* Lo sconto del piano, dichiarato una volta sopra le card invece che
          ripetuto su ognuna. */}
      {sconto > 0 && (
        <p className="crd-sconto-testa">
          Il tuo piano{nomePiano ? ` ${nomePiano}` : ""} sconta <b>{Math.round(sconto * 100)}%</b> su
          ogni pacchetto: i prezzi qui sotto sono già quelli che paghi.
        </p>
      )}
      <div className="crd-packs">
        {packs.map((p) => {
          const r = resa(p);
          // Si mostrano i tipi PIÙ MISURATI, non i più scarsi. `cosaCiFai`
          // ordina dal più raro al più abbondante — che è l'ordine giusto per
          // leggere una lista intera — ma su due righe sole quell'ordine
          // buttava fuori le immagini, che sono la cosa che si genera di più.
          // Quello che serve qui è «cosa ci fai davvero», non «il caso peggiore».
          const fa = [...cosaCiFai(p.valore, costi)].sort((a, b) => b.su - a.su).slice(0, 2);
          return (
            <div key={p.slug} className={`crd-pack${consigliato === p.slug ? " crd-consigliato" : ""}`}>
              {consigliato === p.slug && <span className="crd-tag crd-tag-blu">per come generi tu</span>}
              {conveniente === p.slug && consigliato !== p.slug && <span className="crd-tag">rende di più</span>}

              <span className="crd-nome">{p.nome}</span>
              <b className="crd-prezzo">
                {eur(p.prezzo, p.pieno ? 2 : 0)}
                {/* Il listino barrato accanto: uno sconto che non fa vedere da
                    cosa sconta e' un prezzo, non uno sconto. */}
                {p.pieno != null && <s className="crd-pieno">{eur(p.pieno)}</s>}
              </b>
              <span className="crd-valore">{eur(p.valore)} di generazione</span>
              {p.pieno != null && (p.risparmio ?? 0) > 0 && (
                <span className="crd-sconto-riga">
                  −{eur(p.risparmio ?? 0, 2)} col piano{nomePiano ? ` ${nomePiano}` : ""}
                </span>
              )}

              {fa.length > 0 ? (
                <ul className="crd-fa">
                  {fa.map((x) => (
                    <li key={x.tipo}><b>≈ {x.quante.toLocaleString("it-IT", { useGrouping: true })}</b> {plurale(x.tipo)}</li>
                  ))}
                </ul>
              ) : (
                <p className="crd-fa-vuoto">
                  Quante clip siano non lo diciamo finché non l&apos;abbiamo misurato: un numero
                  inventato qui è una promessa che si scopre falsa a metà del mese.
                </p>
              )}

              <span className="crd-resa">
                {r.regalo > 0
                  ? <><b className="crd-good">+{eur(r.regalo)}</b> in regalo</>
                  : <>1 € vale {r.perEuro?.toFixed(2).replace(".", ",")} € di generazione</>}
              </span>

              <button type="button" className="crd-cta" disabled={!acquistabile || busy !== null}
                onClick={() => void compra(p.slug)}>
                {busy === p.slug ? "Ti porto al pagamento…" : acquistabile ? "Ricarica" : "Non attivo su questo account"}
              </button>
              {!p.whop && acquistabile && (
                <em className="crd-nota-pack">pagamento da collegare</em>
              )}
            </div>
          );
        })}
      </div>
      {/* Il confronto col piano superiore. Non e' uno slogan: e' il canone in
          piu' contro il risparmio sui crediti, al ritmo VERO di questo
          account. Se il ritmo non si conosce, questa riga non esiste. */}
      {riga && (
        <p className="crd-upsell">
          {riga.split("**").map((pezzo, i) => (i % 2 ? <b key={i}>{pezzo}</b> : <span key={i}>{pezzo}</span>))}
          {" "}
          <a href="/impostazioni">Vedi i piani →</a>
        </p>
      )}
      <p className="crd-nota">
        Le clip e le immagini indicate vengono dal <b>costo mediano misurato</b> sulle generazioni
        vere, non da un listino scritto a mano: se il fornitore alza i prezzi quel numero scende da
        solo. Il pagamento passa da Whop; il credito arriva sul saldo appena Whop conferma.
      </p>
    </>
  );
}
