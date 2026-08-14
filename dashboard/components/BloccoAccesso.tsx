"use client";

// Il muro, quando l'abbonamento non copre più l'accesso.
//
// La decisione NON è presa qui: arriva dal layout, che l'ha chiesta a
// `statoAbbonamento` — la stessa funzione della pagina Impostazioni e della
// rotta. Qui si decide solo DOVE il muro non vale:
//
//   - la vetrina: è marketing, si mostra a chiunque;
//   - /accedi: bloccare l'ingresso a chi deve pagare è bloccare il pagamento;
//   - /impostazioni e /crediti: sono le stanze dove si sistema il problema.
//     Un muro senza porta non fa pagare nessuno — fa solo scrivere email
//     arrabbiate.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PREFISSI_SITO } from "@/lib/sito/rotte";
import { useT } from "@/components/LinguaProvider";

const PORTE = ["/impostazioni", "/crediti", "/accedi"];

export default function BloccoAccesso({
  titolo, spiegazione,
}: { titolo: string; spiegazione: string }) {
  const pathname = usePathname();
  const t = useT();

  const fuoriDalMuro =
    pathname === "/" ||
    PORTE.some((p) => pathname === p || pathname.startsWith(p + "/")) ||
    PREFISSI_SITO.some((p) => pathname === p || pathname.startsWith(p + "/"));

  if (fuoriDalMuro) return null;

  return (
    <div className="blk">
      <div className="blk-card">
        <span className="blk-ic">⏸</span>
        <h1>{t(titolo)}</h1>
        <p>{t(spiegazione)}</p>
        <div className="blk-azioni">
          <Link className="lp2-cta" href="/impostazioni">{t("Sistema da qui")}</Link>
          <Link className="skl-ghost" href="/crediti">{t("I miei crediti")}</Link>
        </div>
        <em>{t("I tuoi dati sono tutti al loro posto: ordini, creative, Bibbia e spesa non si toccano.")}</em>
      </div>
    </div>
  );
}
