"use client";

// Il selettore di lingua sulla vetrina.
//
// La vetrina è statica: il testo lungo di vendita è servito dalla cache ed è
// in italiano. Questo selettore quindi **non finge di tradurre la pagina** —
// dice cosa fa davvero: sceglie la lingua con cui entrerai nel pannello, e la
// ricorda su questo browser.
//
// Metterlo qui e non solo dentro l'app è la differenza fra un tedesco che
// entra e trova tutto in italiano, e uno che entra già a casa sua. La scelta
// viaggia nello stesso cookie che legge il layout dell'applicazione.

import { useEffect, useState } from "react";
import { LINGUE } from "@/lib/lingue";

const COOKIE = "jarvis_lingua";

function leggiCookie(): string {
  if (typeof document === "undefined") return "it";
  const m = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : "it";
}

export default function SelettoreLingua({ compatto = false }: { compatto?: boolean }) {
  const [aperto, setAperto] = useState(false);
  const [scelta, setScelta] = useState("it");

  // Si legge dopo il montaggio: il server rende la pagina una volta sola per
  // tutti, e leggere il cookie durante il render darebbe due HTML diversi per
  // la stessa pagina in cache.
  useEffect(() => { setScelta(leggiCookie()); }, []);

  const attuale = LINGUE.find((l) => l.id === scelta) ?? LINGUE[0];

  function scegli(id: string) {
    document.cookie = `${COOKIE}=${id}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setScelta(id);
    setAperto(false);
    // Ricarica: le pagine dell'app leggono il cookie sul server, e senza un
    // giro nuovo resterebbero nella lingua di prima fino al click successivo.
    window.location.reload();
  }

  return (
    <div className={`sl${compatto ? " compatto" : ""}`}>
      <button className="sl-bottone" onClick={() => setAperto(!aperto)}
        aria-expanded={aperto} aria-label="Scegli la lingua">
        <span>{attuale.bandiera}</span>
        {!compatto && <em>{attuale.id.toUpperCase()}</em>}
      </button>

      {aperto && (
        <>
          <div className="sl-velo" onClick={() => setAperto(false)} />
          <div className="sl-menu">
            <div className="sl-nota">
              La lingua del pannello. Questa pagina resta in italiano.
            </div>
            {LINGUE.map((l) => (
              <button key={l.id} className={l.id === scelta ? "on" : ""} onClick={() => scegli(l.id)}>
                <span>{l.bandiera}</span> {l.nativo}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
