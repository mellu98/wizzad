import Link from "next/link";
import type { Percorso } from "@/lib/onboarding";

/**
 * Il sentiero: l'onboarding come una fila di tappe, in orizzontale.
 *
 * Tre stati per nodo, come in un corso di lingua: fatta (✓, si spegne),
 * CORRENTE (grande, con l'unica CTA della pagina), futura (visibile e
 * silenziosa — si vede la strada, non si salta la fila). Niente flag da
 * spuntare: ogni tappa si accende quando i dati la dicono fatta, e il
 * componente intero non viene nemmeno renderizzato a percorso completo.
 *
 * ── Perché orizzontale ────────────────────────────────────────────────────
 *
 * In verticale le sette tappe occupavano tutta la prima schermata, e la cosa
 * che si vedeva per prima aprendo lo Studio era un elenco di cose non fatte.
 * In orizzontale la strada si legge in un colpo — sette pallini, si vede dove
 * si è e quanto manca — e sotto resta **una sola scheda grande**: quella della
 * tappa corrente, con la sua ricompensa e il suo bottone.
 *
 * La regola che tiene in piedi il disegno: **una CTA sola**. Sette bottoni
 * allineati sono sette decisioni; uno è un'istruzione.
 *
 * Server component di proposito: lo stato È il database, e qui dentro non c'è
 * niente da cliccare se non i link.
 */
export default function OnboardingPercorso({ percorso }: { percorso: Percorso }) {
  if (percorso.completo) return null;
  const { tappe, fatte, totale, corrente } = percorso;
  const quota = Math.round((fatte / totale) * 100);

  return (
    <section className="onb" aria-label="Percorso di avvio">
      <div className="onb-testa">
        <b>Il tuo percorso</b>
        <span className="onb-conto">{fatte} di {totale}</span>
        <span className="onb-barra" role="progressbar" aria-valuenow={fatte} aria-valuemin={0} aria-valuemax={totale}>
          <i style={{ width: `${quota}%` }} />
        </span>
      </div>

      {/* La strada. Il filo passa DIETRO i nodi e si colora fino a dove sei:
          è la stessa informazione della barra sopra, ma nel posto in cui
          l'occhio la cerca — sotto i piedi. */}
      <ol className="onb-strada">
        {tappe.map((t, i) => {
          const stato = t.fatto ? "fatta" : t.id === corrente?.id ? "corrente" : "futura";
          // Il filo di una tappa copre la sua cella intera, quindi il tratto
          // FRA due nodi e' fatto di due meta': la destra della tappa prima e
          // la sinistra di questa. Senza questa classe il verde si fermava a
          // meta' strada, e sembrava che la strada percorsa non arrivasse al
          // punto in cui sei.
          const dopoFatta = i > 0 && tappe[i - 1].fatto;
          return (
            <li key={t.id} className={`onb-passo ${stato}${dopoFatta ? " dopo-fatta" : ""}`}>
              {/* Lo slot ha un'altezza FISSA e il nodo sta centrato dentro.
                  È quello che tiene allineati il filo e le etichette anche se
                  il nodo corrente è più grande degli altri: senza, il filo si
                  aggancia al bordo del nodo — e con due misure diverse arriva
                  a due altezze diverse — e le etichette scendono di dieci
                  pixel sotto la tappa in corso. */}
              <span className="onb-slot">
                <span className={`onb-filo ${i === 0 ? "primo" : ""} ${i === tappe.length - 1 ? "ultimo" : ""}`} aria-hidden />
                <span className="onb-nodo" aria-hidden>{t.fatto ? "✓" : t.emoji}</span>
              </span>
              <span className="onb-etichetta">{t.titolo}</span>
              {stato === "corrente" && <span className="onb-qui">sei qui</span>}
            </li>
          );
        })}
      </ol>

      {/* Una scheda sola, grande: la tappa corrente. Le altre sei si vedono
          nella strada e non chiedono niente. */}
      {corrente && (
        <div className="onb-scheda">
          <span className="onb-scheda-ic" aria-hidden>{corrente.emoji}</span>
          <div className="onb-scheda-corpo">
            <b className="onb-scheda-titolo">{corrente.titolo}</b>
            <p className="onb-premio">{corrente.premio}</p>
            <p className="onb-come">{corrente.come}</p>
          </div>
          <Link className="sb-all onb-cta" href={corrente.href}>{corrente.cta} →</Link>
        </div>
      )}
    </section>
  );
}
