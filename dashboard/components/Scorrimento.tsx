"use client";

// Una riga a scorrimento con il suo titolo: le «parti divise» della home.
//
// Le card arrivano già disegnate dal server (children): qui c'è solo il
// gesto — le frecce, che si spengono al bordo, e lo scroll-snap. Senza
// JavaScript la riga scorre lo stesso col dito o col trackpad; le frecce
// servono a chi usa il mouse, che su una riga orizzontale non ha una rotella
// che vada di lato.
//
// Una riga che non ha niente da scorrere non mostra le frecce: due bottoni
// spenti accanto a un titolo sembrano un comando rotto.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export default function Scorrimento({ titolo, nota, azione, children, etichetta }: {
  titolo: ReactNode; nota?: ReactNode; azione?: ReactNode; children: ReactNode; etichetta: string;
}) {
  const pista = useRef<HTMLDivElement>(null);
  const [bordi, setBordi] = useState({ inizio: true, fine: true });

  const misura = useCallback(() => {
    const el = pista.current;
    if (!el) return;
    setBordi({ inizio: el.scrollLeft <= 2, fine: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
  }, []);

  useEffect(() => {
    misura();
    const el = pista.current;
    if (!el) return;
    el.addEventListener("scroll", misura, { passive: true });
    const ro = new ResizeObserver(misura);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", misura); ro.disconnect(); };
  }, [misura]);

  const sposta = (verso: 1 | -1) => {
    const el = pista.current;
    if (!el) return;
    const lenta = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: verso * Math.max(240, el.clientWidth * 0.8), behavior: lenta ? "auto" : "smooth" });
  };

  const scorre = !(bordi.inizio && bordi.fine);

  return (
    <section className="sth-riga-sez" aria-label={etichetta}>
      <div className="sth-sez-testa">
        <div className="sth-sez-titoli">
          <h2 className="sth-h">{titolo}</h2>
          {nota && <p className="sth-sez-nota">{nota}</p>}
        </div>
        <div className="sth-sez-comandi">
          {azione}
          {scorre && (
            <>
              <button type="button" className="sth-freccia" onClick={() => sposta(-1)} disabled={bordi.inizio} aria-label="Indietro">‹</button>
              <button type="button" className="sth-freccia" onClick={() => sposta(1)} disabled={bordi.fine} aria-label="Avanti">›</button>
            </>
          )}
        </div>
      </div>
      <div className="sth-pista" ref={pista} tabIndex={0} role="list" aria-label={etichetta}>
        {children}
      </div>
    </section>
  );
}
