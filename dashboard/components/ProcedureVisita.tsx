"use client";

// Il cronometro di una visita.
//
// Conta solo i secondi in cui la scheda è VISIBILE. È la differenza fra un
// numero e un numero gonfiato: una scheda lasciata aperta in secondo piano
// per tre ore non è tre ore di lettura, e su un dato del genere qualcuno
// prima o poi decide qualcosa.
//
// Il battito è ogni quindici secondi e manda solo l'incremento, non il
// totale: se una richiesta si perde si perdono quindici secondi, non tutta
// la visita.

import { useEffect, useRef } from "react";

const BATTITO_MS = 15_000;

export default function ProcedureVisita({ spazio, paginaId }: { spazio: string; paginaId?: number }) {
  const visita = useRef<number | null>(null);
  const accumulati = useRef(0);

  useEffect(() => {
    let vivo = true;
    let ultimo = Date.now();
    let visibile = document.visibilityState === "visible";

    const post = (payload: Record<string, unknown>) =>
      fetch("/api/kb", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spazio, ...payload }), keepalive: true,
      }).then((r) => r.json()).catch(() => null);

    post({ azione: "visita_apri", pagina_id: paginaId ?? null }).then((j) => {
      if (vivo && j?.ok) visita.current = j.visita ?? null;
    });

    const accumula = () => {
      const ora = Date.now();
      if (visibile) accumulati.current += (ora - ultimo) / 1000;
      ultimo = ora;
    };

    const manda = () => {
      accumula();
      const s = Math.round(accumulati.current);
      if (!visita.current || s < 1) return;
      accumulati.current -= s;
      void post({ azione: "visita_battito", visita: visita.current, secondi: s });
    };

    const cambio = () => {
      accumula();
      visibile = document.visibilityState === "visible";
      // Uscendo dalla scheda si manda subito: chiudere il browser dopo non
      // deve perdere i secondi già letti.
      if (!visibile) manda();
    };

    const t = setInterval(manda, BATTITO_MS);
    document.addEventListener("visibilitychange", cambio);
    window.addEventListener("pagehide", manda);

    return () => {
      vivo = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", cambio);
      window.removeEventListener("pagehide", manda);
      manda();
    };
  }, [spazio, paginaId]);

  return null;
}

/** Segna un'azione dentro la visita in corso (copiato, segnato, scritto). */
export async function segnaAzione(spazio: string, visita: number | null, fatto: string) {
  if (!visita) return;
  await fetch("/api/kb", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spazio, azione: "visita_battito", visita, secondi: 0, fatto }),
  }).catch(() => null);
}
