"use client";

// La prova pilota: una immagine, e poi si decide.
//
// Il momento più caro di un percorso guidato non è la generazione: è scoprire
// DOPO che il sistema aveva capito un'altra ad. Con venti scene lo scopri a
// valle di venti pagamenti, e rifarle costa quanto farle.
//
// Qui si guarda la prima scena e basta. Se è quella giusta, si accoda il
// resto; se non lo è, si rifà solo lei o si va a correggere la regia — e la
// correzione costa zero, perché è testo.

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";

type Stato = { url: string | null; errore: string | null; stato: string };

const eur = (v: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(v);

export default function ProvaPilota({
  progettoId, titolo, scene, costoClip, costoImg,
}: {
  progettoId: number;
  /** come si chiama l'ad: serve a capire di cosa si sta guardando la prova */
  titolo: string;
  /** quante scene ha l'ad: il conto di cosa resta da fare */
  scene: number;
  costoClip: number;
  costoImg: number;
}) {
  const router = useRouter();
  const [st, setSt] = useState<Stato | null>(null);
  const [busy, setBusy] = useState(true);
  const [fase, setFase] = useState<string | null>("Genero la prima scena…");
  const [err, setErr] = useState<string | null>(null);
  const vivo = useRef(true);
  useEffect(() => () => { vivo.current = false; }, []);

  const chiama = useCallback(async (payload: Record<string, unknown>) => {
    const r = await fetch("/api/studio/pilota", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ progetto_id: progettoId, ...payload }),
    });
    return leggiJson(r);
  }, [progettoId]);

  /** Il ciclo dell'attesa: fitto all'inizio, poi rallenta. Finisce sempre —
   *  o con l'immagine, o con l'errore vero della scena, o dicendolo. */
  const guarda = useCallback(async (attesa = 3000, trascorso = 0) => {
    if (!vivo.current) return;
    const j = await chiama({ azione: "stato" });
    if (!vivo.current) return;
    if (j.ok && j.url) { setSt({ url: j.url, errore: null, stato: j.stato }); setBusy(false); setFase(null); return; }
    if (j.ok && j.errore) { setSt({ url: null, errore: j.errore, stato: j.stato }); setBusy(false); setFase(null); return; }
    if (trascorso > 6 * 60_000) {
      setBusy(false); setFase(null);
      setErr("La prima scena non è arrivata in sei minuti. Guarda in Motori e budget se il job è ancora in volo o se è finito il tetto.");
      return;
    }
    setTimeout(() => void guarda(Math.min(Math.round(attesa * 1.35), 12_000), trascorso + attesa), attesa);
  }, [chiama]);

  useEffect(() => {
    let partito = false;
    (async () => {
      if (partito) return;
      partito = true;
      const j = await chiama({ azione: "avvia" });
      if (!j.ok) { setErr(j.error ?? "la prova non è partita"); setBusy(false); setFase(null); return; }
      if (j.gia && j.url) { setSt({ url: j.url, errore: null, stato: "done" }); setBusy(false); setFase(null); return; }
      void guarda();
    })();
    // Una volta sola per progetto: rilanciare la prova a ogni render la
    // pagherebbe due volte.
  }, [chiama, guarda]);

  async function rifai() {
    setBusy(true); setErr(null); setSt(null); setFase("Rifaccio la prima scena…");
    const j = await chiama({ azione: "avvia", rifai: true });
    if (!j.ok) { setErr(j.error ?? "non è ripartita"); setBusy(false); setFase(null); return; }
    void guarda();
  }

  async function procedi() {
    setBusy(true); setErr(null); setFase("Accodo i frame delle altre scene…");
    const j = await chiama({ azione: "procedi", fase: "frame" });
    if (!j.ok) { setErr(j.error ?? "non è partito"); setBusy(false); setFase(null); return; }
    router.push(`/studio/${progettoId}`);
  }

  const restano = Math.max(0, scene - 1);

  return (
    <div className="plt">
      <div className="plt-testa">
        <b>La prova: prima scena di «{titolo}»</b>
        <span>
          Una immagine per vedere se ha capito. Costa {eur(costoImg)}; l&apos;ad intera ne
          costerebbe {eur(scene * (costoImg + costoClip))} — per questo si guarda prima.
        </span>
      </div>

      <div className={`plt-quadro ${busy ? "attesa" : ""}`}>
        {st?.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={st.url} alt="La prima scena" />
        ) : (
          <div className="plt-vuoto">{fase ?? (st?.errore ? "✕" : "·")}</div>
        )}
      </div>

      {err && <p className="pgd-warn">{err}</p>}
      {st?.errore && (
        <p className="pgd-warn">
          La prima scena è fallita: {st.errore}. Non è detto sia colpa della regia — guarda il
          motivo, poi rifai la prova.
        </p>
      )}

      <div className="plt-azioni">
        <button className="sb-all" type="button" disabled={busy || !st?.url} onClick={procedi}>
          Va bene — fai le altre {restano} {restano === 1 ? "scena" : "scene"}
        </button>
        <button className="tk-btn" type="button" disabled={busy} onClick={rifai}>
          ↻ Rifai questa {costoImg > 0 && <i className="pgd-prezzo">{eur(costoImg)}</i>}
        </button>
        <a className="pgd-link" href={`/studio/${progettoId}`}>Aprila e correggi la regia →</a>
      </div>

      {/* Perché si accodano solo i FRAME e non tutto: la seconda revisione —
          fra le immagini e le clip — resta il salto più economico dello
          Studio, e il pilota la anticipa, non la sostituisce. */}
      <p className="pgd-nota">
        Procedendo si generano le immagini delle altre scene, non le clip: le rivedi tutte
        nello Storyboard prima di pagare i video, che costano dieci volte tanto.
      </p>
    </div>
  );
}
