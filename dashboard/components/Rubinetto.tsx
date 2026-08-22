"use client";

/**
 * Il rubinetto: la tabella di marcia della settimana, e cosa si perde.
 *
 * Due cose che una barra di saldo non dice e questa sì:
 *
 * 1. **quanto scade, e quando**. «Hai 4,20 € che scadono fra 2 giorni» cambia
 *    quello che fai oggi; scoprirlo dopo è solo un dispiacere;
 * 2. **quando arriva la prossima quota**, e quanto sarà. La settimana grossa è
 *    la prima del ciclo: saperlo evita di comprare crediti il giorno prima che
 *    il rubinetto si riapra da solo.
 *
 * I crediti erogati e quelli comprati stanno in due barre separate perché sono
 * due cose diverse: i primi scadono, i secondi no. Un numero solo li
 * mescolerebbe, e il cliente non saprebbe mai quale parte sta per perdere.
 */

const eur = (v: number) =>
  new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" }).format(v);

export type Stato = {
  settimane: number[];
  attivo: boolean;
  posizione: { settimana: number; ciclo: number; inizioCiclo: string; fineSettimana: string } | null;
  erogatoResiduo: number;
  compratoResiduo: number;
  saldo: number;
  scadutoTotale: number;
};

const giorniA = (data: string, oggi: string) =>
  Math.round((new Date(data + "T00:00:00Z").getTime() - new Date(oggi + "T00:00:00Z").getTime()) / 86_400_000);

const dataIt = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("it-IT", { day: "numeric", month: "long" });

export default function Rubinetto({ stato, oggi }: { stato: Stato; oggi: string }) {
  if (!stato.attivo) return null;

  const p = stato.posizione;
  const quotaOra = p && p.settimana <= stato.settimane.length ? Number(stato.settimane[p.settimana - 1]) : 0;
  const prossima = p ? Number(stato.settimane[p.settimana % stato.settimane.length]) : 0;
  const giorni = p ? giorniA(p.fineSettimana, oggi) : null;
  const usato = quotaOra > 0 ? Math.max(0, Math.min(1, 1 - stato.erogatoResiduo / quotaOra)) : 0;

  return (
    <div className="rub">
      <div className="rub-testa">
        <div>
          <span className="rub-occhio">
            {p ? `settimana ${p.settimana} di ${stato.settimane.length}` : "il ciclo non è partito"}
          </span>
          <h3>Il rubinetto</h3>
        </div>
        {p && giorni != null && (
          <span className={`rub-scade ${giorni <= 1 ? "rub-urgente" : ""}`}>
            {stato.erogatoResiduo > 0
              ? <><b>{eur(stato.erogatoResiduo)}</b> scadono {giorni <= 0 ? "oggi" : giorni === 1 ? "domani" : `fra ${giorni} giorni`}</>
              : <>quota della settimana finita</>}
          </span>
        )}
      </div>

      {/* La tabella di marcia: quattro colonne, quella corrente accesa. */}
      <div className="rub-marcia">
        {stato.settimane.map((q, i) => {
          const n = i + 1;
          const stato_ = !p ? "futura" : n < p.settimana ? "passata" : n === p.settimana ? "corrente" : "futura";
          return (
            <div key={n} className={`rub-sett rub-${stato_}`}>
              <span>sett. {n}</span>
              <b>{eur(Number(q))}</b>
            </div>
          );
        })}
      </div>

      {/* I due secchi, separati perché uno scade e l'altro no. */}
      <div className="rub-secchi">
        <div>
          <div className="rub-etichetta">
            <span>Erogati questa settimana</span>
            <b>{eur(stato.erogatoResiduo)}<em> / {eur(quotaOra)}</em></b>
          </div>
          <div className="rub-barra"><i style={{ width: `${Math.round((1 - usato) * 100)}%` }} /></div>
        </div>
        <div>
          <div className="rub-etichetta">
            <span>Comprati (non scadono)</span>
            <b>{eur(stato.compratoResiduo)}</b>
          </div>
          <div className="rub-barra rub-barra-fissa">
            <i style={{ width: stato.compratoResiduo > 0 ? "100%" : "0%" }} />
          </div>
        </div>
      </div>

      <p className="rub-nota">
        I crediti erogati <b>non si accumulano</b>: quello che non usi entro
        {p ? ` ${dataIt(p.fineSettimana)}` : " la fine della settimana"} sparisce, e la settimana dopo
        ne arrivano <b>{eur(prossima)}</b>. Non è una penale — è ciò che tiene il prezzo dove sta:
        un credito che si accumula è un debito che cresce senza tetto, e prima o poi lo paga il
        prezzo dell&apos;abbonamento. I crediti <b>comprati</b> non scadono mai e si consumano solo
        quando quelli della settimana sono finiti.
        {stato.scadutoTotale > 0 && (
          <> Da quando sei qui sono scaduti <b>{eur(stato.scadutoTotale)}</b> non usati.</>
        )}
      </p>
    </div>
  );
}
