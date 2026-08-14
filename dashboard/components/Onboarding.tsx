"use client";

// La prima domanda, alla prima entrata: chi sei?
//
// Quattro risposte e nessun questionario. La scelta non tocca piano né prezzi
// — quelli sono fatturazione — ma dice al sistema che faccia hai, e a chi
// gestisce la piattaforma che faccia ha la base clienti. «Sto provando» è una
// risposta legittima quanto le altre: chi guarda e basta non va costretto a
// fingersi un'azienda.
//
// Compare una volta sola, e solo dentro l'app: mai sulla vetrina, mai sulle
// pagine dove si paga o si entra — un questionario davanti alla cassa è il
// modo migliore per non incassare.

import { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { PREFISSI_SITO } from "@/lib/sito/rotte";

const PORTE = ["/accedi", "/impostazioni", "/crediti"];

const TIPI = [
  {
    id: "ecommerce", icon: "▤", nome: "Brand e-commerce",
    cosa: "Vendo prodotti fisici, in contrassegno o con carta.",
    poi: "P&L, tracking delle campagne, consegne COD e la fabbrica creativa.",
  },
  {
    id: "infobusiness", icon: "◎", nome: "Infobusiness",
    cosa: "Vendo corsi, servizi o consulenza.",
    poi: "Creative e funnel al centro: niente logistica fra i piedi.",
  },
  {
    id: "agenzia", icon: "✦", nome: "Agenzia",
    cosa: "Lavoro sui brand dei miei clienti.",
    poi: "Più brand sotto lo stesso account, ognuno coi suoi dati e le sue chiavi.",
  },
  {
    id: "prova", icon: "◍", nome: "Sto provando",
    cosa: "Voglio vedere cosa fa, non ho ancora un progetto qui dentro.",
    poi: "Nessun vincolo: giri, guardi, e se serve cambi risposta dalle impostazioni.",
  },
];

export default function Onboarding({ nomeAccount }: { nomeAccount: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  const fuori =
    pathname === "/" ||
    PORTE.some((p) => pathname === p || pathname.startsWith(p + "/")) ||
    PREFISSI_SITO.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (fuori) return null;

  async function scegli(id: string) {
    setBusy(id); setErrore(null);
    try {
      const r = await fetch("/api/impostazioni", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "tipo_attivita", tipo: id }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non salvato, riprova"); return; }
      router.refresh();
    } catch (e) { setErrore((e as Error).message); }
    finally { setBusy(null); }
  }

  return (
    <div className="blk">
      <div className="blk-card onb">
        <h1>Benvenuto in {nomeAccount}</h1>
        <p>Una domanda sola, per capirci: che cosa sei?</p>
        {errore && <div className="mk-errore">{errore}</div>}
        <div className="onb-griglia">
          {TIPI.map((t) => (
            <button key={t.id} className="onb-tipo" disabled={busy !== null} onClick={() => scegli(t.id)}>
              <span className="onb-ic">{t.icon}</span>
              <b>{busy === t.id ? "…" : t.nome}</b>
              <p>{t.cosa}</p>
              <em>{t.poi}</em>
            </button>
          ))}
        </div>
        <em>Non cambia il prezzo di niente. Si può correggere dalle impostazioni.</em>
      </div>
    </div>
  );
}
