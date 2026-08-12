"use client";

import { useEffect, useState } from "react";
import { STILI_AD } from "@/lib/studio/styles";

// Da dove viene il frame di una scena.
//
// Duplicare una scena lascia il visual vuoto di proposito: la copia serve a
// fare una variante, e il frame vecchio la trascinerebbe dov'era. Qui si
// riempie in due modi:
//
//   USA COM'È      — l'immagine della galleria diventa lo start frame
//   RIFAI E USA    — l'immagine è solo un RIFERIMENTO: si rigenera nello stile
//                    scelto (col nostro avatar e il nostro prodotto) e il
//                    risultato arriva in libreria, pronto da usare
//
// Le immagini del progetto vengono prima: sono il suo mondo visivo.

type Asset = { id: number; url: string; kind: string; prompt: string | null; style: string | null; op: string | null };

export default function SceneFramePicker({
  progettoId, stileProgetto, stimaImmagine, onUsa, onRifai, onChiudi,
}: {
  progettoId: number;
  stileProgetto: string | null;
  stimaImmagine: number;
  /** l'immagine diventa lo start frame della scena */
  onUsa: (url: string) => void;
  /** l'immagine è un riferimento: si rigenera nello stile e va in libreria */
  onRifai: (assetId: number, stile: string, prodotto: boolean) => void;
  onChiudi: () => void;
}) {
  const [progetto, setProgetto] = useState<Asset[]>([]);
  const [altri, setAltri] = useState<Asset[]>([]);
  const [caricando, setCaricando] = useState(true);
  const [sel, setSel] = useState<Asset | null>(null);
  const [stile, setStile] = useState(stileProgetto ?? "ugc");
  const [conProdotto, setConProdotto] = useState(true);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/studio/assets?progetto_id=${progettoId}`)
      .then((r) => r.json())
      .then((j) => { if (vivo && j.ok) { setProgetto(j.progetto ?? []); setAltri(j.altri ?? []); } })
      .catch(() => {})
      .finally(() => { if (vivo) setCaricando(false); });
    return () => { vivo = false; };
  }, [progettoId]);

  const griglia = (titolo: string, lista: Asset[], nota?: string) => (
    lista.length > 0 && (
      <div className="sfp-gruppo" key={titolo}>
        <div className="av-sez">{titolo} <span className="tk-muted">{nota}</span></div>
        <div className="sfp-grid">
          {lista.map((a) => (
            <button key={a.id} type="button" className={`sfp-item ${sel?.id === a.id ? "on" : ""}`}
              onClick={() => setSel(a)} title={a.prompt ?? ""}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.url} alt="" loading="lazy" />
              {a.style && <em>{a.style}</em>}
            </button>
          ))}
        </div>
      </div>
    )
  );

  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div className="cmp-dlg">
        <div className="fp-head">
          <h3>Scegli il frame della scena</h3>
          <span className="fp-hint">usa un&apos;immagine com&apos;è, o partici come riferimento e rifalla nello stile</span>
          <button className="fp-x" onClick={onChiudi} type="button" aria-label="Chiudi">✕</button>
        </div>

        <div className="sfp-body">
          {caricando ? (
            <p className="tk-muted">Carico la galleria…</p>
          ) : progetto.length === 0 && altri.length === 0 ? (
            <p className="tk-muted">
              Nessuna immagine in libreria. Genera il frame dalla scena, oppure marca i frame
              dell&apos;ad di riferimento.
            </p>
          ) : (
            <>
              {griglia("Di questo progetto", progetto, "il suo mondo visivo")}
              {griglia("Dal resto della libreria", altri, "altri progetti e avatar")}
            </>
          )}
        </div>

        <div className="sfp-foot">
          {sel ? (
            <>
              <span className="sfp-sel">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sel.url} alt="" />
                <b>scelta</b>
              </span>
              <select className="sb-voice" value={stile} onChange={(e) => setStile(e.target.value)}
                title="In quale stile rifarla, se la usi come riferimento">
                {STILI_AD.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.nome}</option>)}
              </select>
              <label className="ad-prodotto">
                <input type="checkbox" checked={conProdotto} onChange={(e) => setConProdotto(e.target.checked)} />
                🧴 col prodotto
              </label>
              <button className="tk-btn" type="button" onClick={() => onUsa(sel.url)}>
                ✓ Usa com&apos;è
              </button>
              <button className="sb-all" type="button"
                title="L'immagine resta solo un riferimento: si rigenera nello stile scelto e arriva in libreria"
                onClick={() => onRifai(sel.id, stile, conProdotto)}>
                ✨ Rifai nello stile · {stimaImmagine.toFixed(2).replace(".", ",")} €
              </button>
            </>
          ) : (
            <span className="tk-muted">Clicca un&apos;immagine per sceglierla.</span>
          )}
        </div>
      </div>
    </div>
  );
}
