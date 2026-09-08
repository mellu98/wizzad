"use client";

// La barra dello Studio.
//
// Lo Studio non è una pagina della dashboard: è un posto in cui si entra e si
// lavora. Con la sidebar di Jarvis accanto lo era solo di nome — mentre scrivi
// un'ad hai davanti agli occhi ordini, giacenze e P&L, che qui non servono e
// distraggono. Qui c'è la sua navigazione e basta, e una porta per uscire.
//
// Le voci vengono da lib/studio/nav.ts, l'unica lista: prima erano scritte
// qui a mano e divergevano dalle altre tre superfici (rail, sidebar del
// piano completo, sidebar del piano solo-Studio) — Preset e Controllo non
// c'erano affatto.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { NAV_STUDIO, voceNavAttiva } from "@/lib/studio/nav";

export default function StudioNav() {
  const pathname = usePathname();
  const t = useT();

  // Dentro un progetto nessuna voce è attiva: si è un livello più in giù, e
  // accenderne una racconterebbe il falso.
  const dentroProgetto = /^\/studio\/\d+/.test(pathname ?? "");

  return (
    <header className="sn">
      {/* La porta d'uscita PRIMA del logo: una freccia che si capisce senza
          leggere — il link testuale a destra resta, ma è questa che si vede. */}
      <Link className="sn-back" href="/panoramica" title={t("Torna a Jarvis")} aria-label={t("Torna a Jarvis")}>
        ←
      </Link>
      <Link className="sn-brand" href="/studio">
        <span className="sn-logo">▶</span>
        <span className="sn-brand-copy">
          <b>Studio</b>
          <em>{t("fabbrica creativa")}</em>
        </span>
      </Link>

      <nav className="sn-nav" aria-label={t("Navigazione Studio")}>
        {NAV_STUDIO.map((v) => (
          <Link key={v.href} href={v.href}
            className={`sn-voce ${!dentroProgetto && voceNavAttiva(v, pathname ?? "") ? "on" : ""}`}>
            {t(v.etichetta)}
          </Link>
        ))}
      </nav>

      <Link className="sn-esci" href="/panoramica">{t("← Torna a Jarvis")}</Link>
    </header>
  );
}
