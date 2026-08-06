"use client";

// La fila dei tool forti, in prima pagina.
//
// Non è una vetrina: è la risposta a «da dove comincio». Le pagine di Jarvis
// sono decine e la sidebar le elenca tutte con lo stesso peso — così il tool
// che ti fa guadagnare e la pagina che guardi una volta al mese sembrano la
// stessa cosa. Qui i pochi che contano stanno davanti, grandi, in ordine di
// quanto rendono.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type ToolForte = {
  href: string;
  icon: string;
  kicker: string;
  titolo: string;
  sub: string;
  badge?: string;
  /** riga di stato reale, calcolata server-side: senza, la card è solo un bottone */
  stato?: string;
};

export default function HomeSlider({ tools }: { tools: ToolForte[] }) {
  const pista = useRef<HTMLDivElement>(null);
  const [puo, setPuo] = useState({ sx: false, dx: false });

  // Le frecce esistono solo quando servono davvero: su uno schermo largo le
  // card ci stanno tutte e due bottoni morti sono rumore.
  function misura() {
    const el = pista.current;
    if (!el) return;
    setPuo({
      sx: el.scrollLeft > 8,
      dx: el.scrollLeft + el.clientWidth < el.scrollWidth - 8,
    });
  }

  useEffect(() => {
    misura();
    const el = pista.current;
    if (!el) return;
    el.addEventListener("scroll", misura, { passive: true });
    window.addEventListener("resize", misura);
    return () => {
      el.removeEventListener("scroll", misura);
      window.removeEventListener("resize", misura);
    };
  }, []);

  function scorri(verso: -1 | 1) {
    const el = pista.current;
    if (!el) return;
    el.scrollBy({ left: verso * Math.max(el.clientWidth * 0.8, 280), behavior: "smooth" });
  }

  return (
    <div className="hs">
      <div className="hs-head">
        <h2 className="hs-titolo">Da dove si comincia</h2>
        <div className="hs-frecce">
          <button type="button" className="hs-freccia" onClick={() => scorri(-1)}
            disabled={!puo.sx} aria-label="Indietro">‹</button>
          <button type="button" className="hs-freccia" onClick={() => scorri(1)}
            disabled={!puo.dx} aria-label="Avanti">›</button>
        </div>
      </div>

      <div className="hs-pista" ref={pista}>
        {tools.map((t) => (
          <Link className="hs-card" key={t.href} href={t.href}>
            <div className="hs-card-top">
              <span className="hs-ic">{t.icon}</span>
              {t.badge && <span className="hs-badge">{t.badge}</span>}
            </div>
            <span className="hs-kicker">{t.kicker}</span>
            <b className="hs-nome">{t.titolo}</b>
            <p className="hs-sub">{t.sub}</p>
            {t.stato && <span className="hs-stato">{t.stato}</span>}
            <span className="hs-apri">Apri →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
