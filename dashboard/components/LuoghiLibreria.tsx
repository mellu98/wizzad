"use client";

// I luoghi nella Libreria, accanto agli avatar — ed è lo stesso principio:
// il «dove» è un'identità come il «chi».
//
// Un avatar tiene il volto perché ha foto bloccate che si riallegano a ogni
// generazione. Un luogo funziona uguale: senza, «lo stesso studio di prima»
// non significa niente per un modello che non ricorda niente, e alla terza
// scena la libreria dietro è diventata una finestra. Creandolo qui, il luogo
// esiste PRIMA dell'ad e vale per tutte: si sceglie dalle scene, e la stanza
// resta la stessa in ogni progetto che lo usa.

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/components/LinguaProvider";
import LuogoStudio from "@/components/LuogoStudio";

type Luogo = { id: number; name: string; description: string | null; reference_urls: string[] };

export default function LuoghiLibreria({ avatars, stimaImmagine }: {
  avatars: { id: number; name: string }[];
  stimaImmagine: number;
}) {
  const t = useT();
  const [luoghi, setLuoghi] = useState<Luogo[]>([]);
  const [aperto, setAperto] = useState(false);

  const carica = useCallback(async () => {
    const j = await fetch("/api/studio/luoghi").then((r) => r.json()).catch(() => null);
    if (j?.ok) setLuoghi((j.luoghi as Luogo[]) ?? []);
  }, []);
  useEffect(() => { void carica(); }, [carica]);

  return (
    <div className="lgl">
      <div className="lgl-griglia">
        {luoghi.map((l) => (
          <div className="lgl-card" key={l.id}>
            {l.reference_urls[0]
              /* eslint-disable-next-line @next/next/no-img-element */
              ? <img src={l.reference_urls[0]} alt="" />
              : <div className="lgl-vuoto">{t("Nessun riferimento")}</div>}
            <b>{l.name}</b>
            <em>{l.reference_urls.length
              ? `${l.reference_urls.length} ${t("riferimenti bloccati")}`
              : t("da bloccare: genera una prova e scegline una")}</em>
          </div>
        ))}
        <button className="lgl-nuovo" type="button" onClick={() => setAperto(true)}>
          <span>＋</span>
          <b>{t("Nuovo luogo")}</b>
          <em>{t("Descrivilo, generane le prove, blocca quella giusta")}</em>
        </button>
      </div>

      {aperto && (
        <LuogoStudio
          stileId={null} formato="9:16" progettoId={null}
          avatars={avatars} luogoAttivo={null} stimaImmagine={stimaImmagine}
          onChiudi={() => { setAperto(false); void carica(); }}
        />
      )}
    </div>
  );
}
