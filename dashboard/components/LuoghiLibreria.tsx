"use client";

// I luoghi nella Libreria, accanto agli avatar — ed è lo stesso principio:
// il «dove» è un'identità come il «chi».
//
// Un avatar tiene il volto perché ha foto bloccate che si riallegano a ogni
// generazione. Un luogo funziona uguale: senza, «lo stesso studio di prima»
// non significa niente per un modello che non ricorda niente, e alla terza
// scena la libreria dietro è diventata una finestra.
//
// Le card si APRONO: prima un luogo esistente non si poteva più toccare. E
// «da uno studio standard» mette in mano dieci set già descritti bene, da
// adattare — la base di partenza che un brand nuovo non ha.

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/components/LinguaProvider";
import LuogoStudio from "@/components/LuogoStudio";
import { STUDI_PODCAST } from "@/lib/studio/luoghi-preset";
import { leggiJson } from "@/lib/leggi-json";

type Luogo = { id: number; name: string; description: string | null; reference_urls: string[]; angolazioni?: { angolo: string; url: string }[] | null; preset?: string | null };

export default function LuoghiLibreria({ avatars, stimaImmagine }: {
  avatars: { id: number; name: string }[];
  stimaImmagine: number;
}) {
  const t = useT();
  const [luoghi, setLuoghi] = useState<Luogo[]>([]);
  const [aperto, setAperto] = useState<number | null | "nuovo">(null);
  const [catalogo, setCatalogo] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const carica = useCallback(async () => {
    const j = await fetch("/api/studio/luoghi").then(leggiJson).catch(() => null);
    if (j?.ok) setLuoghi((j.luoghi as Luogo[]) ?? []);
  }, []);
  useEffect(() => { void carica(); }, [carica]);

  async function daPreset(id: string) {
    setBusy(id); setErr(null);
    const j = await fetch("/api/studio/luoghi", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "da_preset", preset: id }),
    }).then(leggiJson).catch(() => ({ ok: false, error: "rete" }));
    setBusy(null);
    if (!j.ok) { setErr(String(j.error)); return; }
    setCatalogo(false);
    await carica();
    setAperto(Number(j.id));
  }

  return (
    <div className="lgl">
      {err && <p className="pgd-warn">{err}</p>}
      <div className="lgl-griglia">
        {luoghi.map((l) => {
          const angoli = (l.angolazioni ?? []).length;
          return (
            <button className="lgl-card" key={l.id} type="button" onClick={() => setAperto(l.id)} title={t("Apri: riferimenti, inquadrature, prove")}>
              {l.reference_urls[0]
                /* eslint-disable-next-line @next/next/no-img-element */
                ? <img src={l.reference_urls[0]} alt="" />
                : <div className="lgl-vuoto">{t("Nessun riferimento")}</div>}
              <b>{l.name}</b>
              <em>
                {l.reference_urls.length
                  ? `${l.reference_urls.length} ${t("riferimenti")}${angoli ? ` · ${angoli} ${t("inquadrature")}` : ""}`
                  : t("da bloccare: genera una prova e scegline una")}
              </em>
            </button>
          );
        })}
        <button className="lgl-nuovo" type="button" onClick={() => setCatalogo(true)}>
          <span>▤</span>
          <b>{t("Da uno studio standard")}</b>
          <em>{t("Dieci set podcast già descritti: parti da uno e adattalo")}</em>
        </button>
        <button className="lgl-nuovo" type="button" onClick={() => setAperto("nuovo")}>
          <span>＋</span>
          <b>{t("Nuovo luogo")}</b>
          <em>{t("Descrivilo, generane le prove, blocca quella giusta")}</em>
        </button>
      </div>

      {/* Il catalogo: dieci studi con la descrizione gia' nella forma che il
          prompt vuole. Si sceglie per aria e per pubblico, non per prompt. */}
      {catalogo && (
        <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setCatalogo(false); }}>
          <div className="an-dlg lg-dlg">
            <div className="an-head">
              <b>▤ {t("Gli studi podcast standard")}</b>
              <span className="tk-muted">{t("una base da adattare: la descrizione si cambia, le prove si generano nel tuo stile")}</span>
              <button className="an-x" type="button" onClick={() => setCatalogo(false)} aria-label={t("Chiudi")}>✕</button>
            </div>
            <div className="lg-cat">
              {STUDI_PODCAST.map((s) => {
                const gia = luoghi.some((l) => l.preset === s.id);
                return (
                  <button key={s.id} type="button" className={`lg-cat-item ${gia ? "gia" : ""}`}
                    disabled={busy !== null} onClick={() => void daPreset(s.id)}>
                    <b>{s.nome}</b>
                    <em>{s.mood}</em>
                    <span>{s.quando}</span>
                    {gia && <i>{t("già in libreria: ne crea un'altra copia")}</i>}
                    {busy === s.id && <i>…</i>}
                  </button>
                );
              })}
            </div>
            <p className="mt-nota">{t("Creare da un preset non costa niente: è una descrizione. Le prove e le inquadrature si pagano quando le generi.")}</p>
          </div>
        </div>
      )}

      {aperto !== null && (
        <LuogoStudio
          stileId={null} formato="9:16" progettoId={null}
          avatars={avatars} luogoAttivo={aperto === "nuovo" ? null : aperto} stimaImmagine={stimaImmagine}
          onChiudi={() => { setAperto(null); void carica(); }}
        />
      )}
    </div>
  );
}
