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
//
// In barra stanno SOLO le voci di ogni giorno, e il resto sta dietro «Tutto
// lo Studio». Diciassette pillole in fila su una riga non sono una nav: sono
// una lista che a ogni ricerca si rilegge da capo — e in più, essendo
// `flex-wrap`, andavano a capo e spingevano giù la pagina. Il menu che si
// apre mostra i quattro gruppi con la riga che dice cosa ci fai: è l'unico
// posto in cui lo Studio si guarda tutto insieme.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/LinguaProvider";
import { NAV_STUDIO, GRUPPI_NAV, ETICHETTA_GRUPPO, voceNavAttiva } from "@/lib/studio/nav";

export default function StudioNav() {
  const pathname = usePathname();
  const t = useT();
  const [aperto, setAperto] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  // Dentro un progetto nessuna voce è attiva: si è un livello più in giù, e
  // accenderne una racconterebbe il falso.
  const dentroProgetto = /^\/studio\/\d+/.test(pathname ?? "");
  const attiva = (v: (typeof NAV_STUDIO)[number]) => !dentroProgetto && voceNavAttiva(v, pathname ?? "");

  // Il menu si chiude cambiando pagina: restare aperto sopra la schermata
  // nuova è il modo più rapido di coprire la cosa appena aperta.
  useEffect(() => { setAperto(false); }, [pathname]);

  useEffect(() => {
    if (!aperto) return;
    const fuori = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node)) setAperto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAperto(false); };
    document.addEventListener("mousedown", fuori);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fuori); document.removeEventListener("keydown", esc); };
  }, [aperto]);

  const ognigiorno = NAV_STUDIO.filter((v) => v.gruppo === "lavoro");
  // Il menu porta TUTTO, comprese le tre di ogni giorno: un indice che salta
  // le voci già in barra costringe a guardare in due posti per sapere cosa
  // esiste.
  const altrove = !dentroProgetto && NAV_STUDIO.some((v) => v.gruppo !== "lavoro" && attiva(v));

  return (
    <header className="sn">
      {/* La porta d'uscita PRIMA del logo: una freccia che si capisce senza
          leggere — il link testuale a destra resta, ma è questa che si vede. */}
      <Link className="sn-back" href="/panoramica" title={t("Torna a wizzadd.ai")} aria-label={t("Torna a wizzadd.ai")}>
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
        {ognigiorno.map((v) => (
          <Link key={v.href} href={v.href} title={t(v.nota ?? v.etichetta)}
            className={`sn-voce ${attiva(v) ? "on" : ""}`}>
            {t(v.etichetta)}
          </Link>
        ))}

        <div className="sn-tutto" ref={menu}>
          <button type="button" className={`sn-voce sn-piu ${aperto || altrove ? "on" : ""}`}
            aria-expanded={aperto} aria-haspopup="true" onClick={() => setAperto((a) => !a)}>
            {t("Tutto lo Studio")} <span aria-hidden>{aperto ? "▴" : "▾"}</span>
          </button>
          {aperto && (
            <div className="sn-menu glass" role="menu">
              {GRUPPI_NAV.map((g) => (
                <div className="sn-menu-g" key={g}>
                  <h4>{t(ETICHETTA_GRUPPO[g])}</h4>
                  {NAV_STUDIO.filter((v) => v.gruppo === g).map((v) => (
                    <Link key={v.href} href={v.href} role="menuitem"
                      className={`sn-menu-v ${attiva(v) ? "on" : ""}`}>
                      <span className="sn-menu-ic" aria-hidden>{v.icona}</span>
                      <span className="sn-menu-txt">
                        <b>{t(v.etichetta)}</b>
                        {v.nota && <em>{t(v.nota)}</em>}
                      </span>
                    </Link>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </nav>

      <Link className="sn-esci" href="/panoramica">{t("← Torna a wizzadd.ai")}</Link>
    </header>
  );
}
