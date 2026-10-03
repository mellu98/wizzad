"use client";

// Il bottone in basso a destra, alla Starpop: apre un pannello di contatto.
// Niente finto operatore online: due strade vere — scrivere, o entrare.

import { useState } from "react";
import Link from "next/link";

export default function SitoChat() {
  const [aperto, setAperto] = useState(false);

  return (
    <>
      {aperto && (
        <div className="lpc-panel">
          <div className="lpc-head">
            <b>Parliamone</b>
            <button type="button" className="lpc-x" onClick={() => setAperto(false)} aria-label="Chiudi">×</button>
          </div>
          <p>
            wizzadd.ai si attiva con un onboarding guidato: colleghi Meta e lo store,
            e i numeri veri arrivano da soli. Dimmi del tuo brand e ti dico cosa
            vedresti dal primo giorno.
          </p>
          <a className="lp-cta lpc-btn" href="mailto:ciao@jarvis-os.it?subject=Voglio%20wizzadd.ai%20per%20il%20mio%20brand">
            ✉ Scrivici del tuo brand
          </a>
          <Link className="lp-cta ghost lpc-btn" href="/accedi">Ho già un account →</Link>
        </div>
      )}
      <button type="button" className="lpc-bubble" onClick={() => setAperto((a) => !a)}
        aria-label={aperto ? "Chiudi il pannello di contatto" : "Apri il pannello di contatto"}>
        {aperto ? "×" : "💬"}
      </button>
    </>
  );
}
