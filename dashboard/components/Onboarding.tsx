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
import { TIPI_ATTIVITA } from "@/lib/tipo-attivita";
import { useT } from "@/components/LinguaProvider";

const PORTE = ["/accedi", "/impostazioni", "/crediti"];

// Il catalogo è condiviso con il selettore in Bibbia e con i prompt AI:
// la stessa risposta, ovunque la si dia, adatta lo stesso contesto.
const TIPI = TIPI_ATTIVITA;

export default function Onboarding({ nomeAccount }: { nomeAccount: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const t = useT();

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
        <h1>{t("Benvenuto in")} {nomeAccount}</h1>
        <p>{t("Una domanda sola, per capirci: che cosa sei?")}</p>
        {errore && <div className="mk-errore">{errore}</div>}
        <div className="onb-griglia">
          {TIPI.map((tp) => (
            <button key={tp.id} className="onb-tipo" disabled={busy !== null} onClick={() => scegli(tp.id)}>
              <span className="onb-ic">{tp.icon}</span>
              <b>{busy === tp.id ? "…" : t(tp.nome)}</b>
              <p>{t(tp.cosa)}</p>
              <em>{t(tp.poi)}</em>
            </button>
          ))}
        </div>
        <em>{t("Non cambia il prezzo di niente. Si può correggere dalle impostazioni.")}</em>
      </div>
    </div>
  );
}
