import Link from "next/link";
import type { Percorso } from "@/lib/onboarding";

/**
 * Il sentiero: l'onboarding disegnato come un percorso a tappe.
 *
 * Tre stati per nodo, come in un corso di lingua: fatta (✓, si spegne),
 * CORRENTE (grande, con l'unica CTA della pagina), futura (visibile e
 * silenziosa — si vede la strada, non si salta la fila). Niente flag da
 * spuntare: ogni tappa si accende quando i dati la dicono fatta, e il
 * componente intero non viene nemmeno renderizzato a percorso completo.
 *
 * Server component di proposito: lo stato È il database, non c'è niente da
 * cliccare qui dentro se non i link.
 */
export default function OnboardingPercorso({ percorso }: { percorso: Percorso }) {
  if (percorso.completo) return null;
  const { tappe, fatte, totale, corrente } = percorso;

  return (
    <section className="onb" aria-label="Percorso di avvio">
      <div className="onb-testa">
        <b>Il tuo percorso</b>
        <span className="onb-conto">{fatte} di {totale}</span>
        <span className="onb-barra" role="progressbar" aria-valuenow={fatte} aria-valuemin={0} aria-valuemax={totale}>
          <i style={{ width: `${Math.round((fatte / totale) * 100)}%` }} />
        </span>
      </div>

      <ol className="onb-sentiero">
        {tappe.map((t) => {
          const stato = t.fatto ? "fatta" : t.id === corrente?.id ? "corrente" : "futura";
          return (
            <li key={t.id} className={`onb-tappa ${stato}`}>
              <span className="onb-nodo" aria-hidden>
                {t.fatto ? "✓" : t.emoji}
              </span>
              <div className="onb-corpo">
                <span className="onb-titolo">{t.titolo}</span>
                {stato === "corrente" && (
                  <>
                    <p className="onb-premio">{t.premio}</p>
                    <p className="onb-come">{t.come}</p>
                    <Link className="sb-all onb-cta" href={t.href}>{t.cta} →</Link>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
