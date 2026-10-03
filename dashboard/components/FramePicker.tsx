"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// "Choose frames": il selettore a schermo pieno. Scorri l'ad, fermi il
// fotogramma esatto, lo marchi — e ne marchi quanti ne vuoi prima di salvare.
//
// Tutto avviene nel browser: il video non passa mai dal server, e finché non
// premi Salva non è stato caricato niente. Chiudere senza salvare non lascia
// nulla in giro.

type Marcato = { key: string; t: number; blob: Blob; anteprima: string };

const mmss = (t: number) => {
  if (!isFinite(t)) return "0:00";
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};
// Un fotogramma a 25 fps: il passo con cui si cerca l'istante giusto.
const PASSO = 1 / 25;

export default function FramePicker({
  videoUrl, onSalva, onChiudi,
}: {
  videoUrl: string;
  /** riceve i frame nell'ordine in cui sono stati marcati; risolve quando sono salvati */
  onSalva: (frames: { t: number; blob: Blob }[], avanzamento: (fatti: number, totale: number) => void) => Promise<void>;
  onChiudi: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [marcati, setMarcati] = useState<Marcato[]>([]);
  const [t, setT] = useState(0);
  const [durata, setDurata] = useState(0);
  const [inPlay, setInPlay] = useState(false);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  // Le anteprime sono object URL: vanno revocate alla chiusura, altrimenti
  // restano in memoria. Solo alla chiusura: revocarle a ogni cambio di lista
  // spegnerebbe le miniature ancora a schermo.
  const vive = useRef<Marcato[]>([]);
  useEffect(() => { vive.current = marcati; }, [marcati]);
  useEffect(() => () => { vive.current.forEach((m) => URL.revokeObjectURL(m.anteprima)); }, []);

  function scarta(key: string) {
    setMarcati((cur) => {
      const via = cur.find((x) => x.key === key);
      if (via) URL.revokeObjectURL(via.anteprima);
      return cur.filter((x) => x.key !== key);
    });
  }

  const marca = useCallback(async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = v.videoWidth; canvas.height = v.videoHeight;
      canvas.getContext("2d")!.drawImage(v, 0, 0);
      const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.9));
      if (!blob) throw new Error("cattura vuota");
      setMarcati((cur) => [...cur, {
        key: `${Date.now()}-${cur.length}`, t: v.currentTime, blob, anteprima: URL.createObjectURL(blob),
      }]);
      setErrore(null);
    } catch {
      setErrore("Cattura fallita: il video deve arrivare dallo storage di wizzadd.ai (CORS).");
    }
  }, []);

  const passo = useCallback((d: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = Math.min(Math.max(v.currentTime + d, 0), v.duration || 0);
  }, []);

  const playPausa = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play(); else v.pause();
  }, []);

  // Scorciatoie: spazio play/pausa, frecce un fotogramma, M marca, Esc chiude.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "Escape") { onChiudi(); return; }
      if (e.key === " ") { e.preventDefault(); playPausa(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); passo(e.shiftKey ? -1 : -PASSO); }
      else if (e.key === "ArrowRight") { e.preventDefault(); passo(e.shiftKey ? 1 : PASSO); }
      else if (e.key === "m" || e.key === "M") { e.preventDefault(); marca(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [marca, passo, playPausa, onChiudi]);

  async function salva() {
    if (marcati.length === 0 || salvando) return;
    setSalvando(`0/${marcati.length}`); setErrore(null);
    try {
      await onSalva(
        marcati.map((m) => ({ t: m.t, blob: m.blob })),
        (fatti, tot) => setSalvando(`${fatti}/${tot}`)
      );
      onChiudi();
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e));
      setSalvando(null);
    }
  }

  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget && !salvando) onChiudi(); }}>
      <div className="fp">
        <div className="fp-head">
          <h3>Scegli i frame</h3>
          <span className="fp-hint">spazio play · ← → un fotogramma · shift+← → un secondo · M marca</span>
          <button className="fp-x" onClick={onChiudi} disabled={!!salvando} type="button" aria-label="Chiudi">✕</button>
        </div>

        <div className="fp-stage">
          <video
            ref={videoRef} src={videoUrl} playsInline crossOrigin="anonymous"
            onLoadedMetadata={(e) => setDurata(e.currentTarget.duration)}
            onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
            onSeeked={(e) => setT(e.currentTarget.currentTime)}
            onPlay={() => setInPlay(true)}
            onPause={() => setInPlay(false)}
            onClick={playPausa}
          />
        </div>

        <div className="fp-timeline">
          <input
            type="range" min={0} max={durata || 0} step={0.01} value={t}
            onChange={(e) => { const v = videoRef.current; if (v) { v.pause(); v.currentTime = Number(e.target.value); } }}
          />
          {/* i frame già marcati restano visibili sulla barra: si vede la copertura */}
          {durata > 0 && marcati.map((m) => (
            <span key={m.key} className="fp-mark" style={{ left: `${(m.t / durata) * 100}%` }} title={mmss(m.t)} />
          ))}
        </div>

        <div className="fp-controls">
          <button onClick={() => passo(-1)} type="button" title="Un secondo indietro">⏮</button>
          <button onClick={() => passo(-PASSO)} type="button" title="Un fotogramma indietro">◀</button>
          <button className="fp-play" onClick={playPausa} type="button">{inPlay ? "❚❚" : "▶"}</button>
          <button onClick={() => passo(PASSO)} type="button" title="Un fotogramma avanti">▶</button>
          <button onClick={() => passo(1)} type="button" title="Un secondo avanti">⏭</button>
          <span className="fp-t">{mmss(t)} / {mmss(durata)}</span>
          <button className="fp-mark-btn" onClick={marca} type="button">◉ Marca questo frame</button>
        </div>

        {errore && <div className="fp-err">{errore}</div>}

        <div className="fp-strip">
          {marcati.length === 0 ? (
            <p className="fp-vuoto">Nessun frame ancora. Fermati sul cambio inquadratura e premi <b>Marca</b>: quelli buoni sono l&apos;hook, la dimostrazione e il prodotto in mano.</p>
          ) : marcati.map((m, i) => (
            <figure key={m.key} className="fp-thumb">
              <img src={m.anteprima} alt={`Frame ${i + 1}`} onClick={() => { const v = videoRef.current; if (v) { v.pause(); v.currentTime = m.t; } }} />
              <figcaption>{mmss(m.t)}</figcaption>
              <button type="button" title="Scarta" onClick={() => scarta(m.key)}>✕</button>
            </figure>
          ))}
        </div>

        <div className="fp-foot">
          <span className="fp-conta">{marcati.length} frame selezionati</span>
          <button className="tk-btn" onClick={onChiudi} disabled={!!salvando} type="button">Annulla</button>
          <button className="sb-all" onClick={salva} disabled={marcati.length === 0 || !!salvando} type="button">
            {salvando ? `Salvo ${salvando}…` : `Salva ${marcati.length || ""} frame`}
          </button>
        </div>
      </div>
    </div>
  );
}
