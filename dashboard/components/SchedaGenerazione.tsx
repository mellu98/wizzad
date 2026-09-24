"use client";

// La scheda di una generazione: cosa è entrato, con quali impostazioni.
//
// Ogni risultato in libreria è stato pagato con un prompt preciso, un modello
// preciso e delle scelte precise. Senza la scheda quelle scelte sono perse:
// non puoi rifare uguale ciò che è venuto bene, né capire cosa cambiare in
// ciò che è venuto male. Il popup risale al job (meta.job_id) e mostra tutto:
// prompt intero, stile, motore, costo stimato e reale, durata, voce, date.

import { useEffect, useState } from "react";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

type Scheda = {
  asset: {
    id: number; url: string; kind: string; prompt: string | null; style: string | null;
    op: string | null; source: string; created_at: string;
    meta: { job_id?: number; voice_id?: string } | null;
  };
  job: {
    id: number; provider: string; model: string | null; kind: string; status: string;
    error: string | null; input: Record<string, unknown> | null;
    cost_estimate: number | null; cost_actual: number | null;
    created_at: string; finished_at: string | null;
  } | null;
  parent_url?: string | null;
};

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";
const quando = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function SchedaGenerazione({ assetId, onChiudi }: { assetId: number; onChiudi: () => void }) {
  const t = useT();
  const [scheda, setScheda] = useState<Scheda | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/studio/assets?scheda=${assetId}`).then(leggiJson)
      .then((j) => {
        if (!vivo) return;
        if (j.ok) setScheda(j as Scheda); else setErrore(j.error ?? "Scheda non disponibile");
      })
      .catch((e) => { if (vivo) setErrore(String(e)); });
    return () => { vivo = false; };
  }, [assetId]);

  const a = scheda?.asset;
  const job = scheda?.job;
  const input = (job?.input ?? {}) as Record<string, unknown>;
  // Il prompt vero: quello del job se c'è (è l'input pagato), altrimenti
  // quello salvato sull'asset.
  const prompt = String(input.prompt ?? a?.prompt ?? "");
  const durata = input.durata ?? input.duration ?? null;
  const voce = a?.meta?.voice_id ?? null;

  // Da dove si è partiti: lo start frame del job (anima/clip), il video
  // ridoppiato (lipsync), o il genitore in libreria (rifai/pulisci).
  const partenza = String(input.immagine_iniziale ?? input.image_url ?? input.video_url ?? "").trim()
    || (scheda?.parent_url ?? "");
  const partenzaVideo = /\.(mp4|webm|mov)(\?|$)/i.test(partenza) || !!String(input.video_url ?? "").trim();
  // Gli elementi allegati DI PROPOSITO: le immagini di riferimento entrate
  // nella generazione (volto, prodotto, ambiente, elementi di scena).
  const riferimenti = (Array.isArray(input.riferimenti) ? (input.riferimenti as string[]) : [])
    .filter((u) => typeof u === "string" && u.startsWith("http") && u !== partenza);
  const audioIn = String(input.audio_url ?? "").trim();

  const righe: { eti: string; val: string }[] = [];
  if (a) {
    righe.push({ eti: t("Tipo"), val: `${a.kind}${a.op ? ` · ${a.op}` : ""}` });
    if (a.style) righe.push({ eti: t("Stile"), val: a.style });
    righe.push({ eti: t("Fonte"), val: a.source === "upload" ? t("caricata dal computer") : t("generata") });
  }
  if (job) {
    righe.push({ eti: t("Motore"), val: `${job.model ?? "—"} · ${job.provider}` });
    righe.push({ eti: t("Stato"), val: job.status });
    const costo = job.cost_actual != null
      ? `${eur(Number(job.cost_actual))} ${t("reale")}`
      : job.cost_estimate != null ? `${eur(Number(job.cost_estimate))} ${t("(stima)")}` : "—";
    righe.push({ eti: t("Costo"), val: costo });
    if (durata != null) righe.push({ eti: t("Durata"), val: `${durata}s` });
    righe.push({ eti: t("Quando"), val: `${quando(job.created_at)}${job.finished_at ? ` → ${quando(job.finished_at)}` : ""}` });
  } else if (a) {
    righe.push({ eti: t("Quando"), val: quando(a.created_at) });
  }
  if (voce) righe.push({ eti: t("Voce"), val: voce });

  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div className="an-dlg">
        <div className="an-head">
          <b>{t("Scheda della generazione")}</b>
          <span className="tk-muted">{t("Cosa è entrato, e con quali impostazioni.")}</span>
          <button className="an-x" type="button" onClick={onChiudi} aria-label={t("Chiudi")}>✕</button>
        </div>

        {errore && <div className="mk-errore">{errore}</div>}
        {!scheda && !errore && <p className="tk-muted">…</p>}

        {a && (
          <div className="an-corpo">
            <div className="an-frame">
              {a.kind === "video"
                ? <video src={a.url} controls playsInline />
                : a.kind === "audio"
                  ? <audio src={a.url} controls style={{ width: "100%" }} />
                  // eslint-disable-next-line @next/next/no-img-element
                  : <img src={a.url} alt="" />}
            </div>

            <div className="an-campi">
              <div className="sg-righe">
                {righe.map((r) => (
                  <div className="sg-riga" key={r.eti}>
                    <span className="sg-eti">{r.eti}</span>
                    <span className="sg-val">{r.val}</span>
                  </div>
                ))}
              </div>

              {job?.error && <div className="mk-errore">{job.error}</div>}

              {/* Da dove si è partiti e cosa è stato allegato di proposito:
                  senza, un risultato non si può né giudicare né rifare. */}
              {(partenza || riferimenti.length > 0 || audioIn) && (
                <div className="sg-fonti">
                  {partenza && (
                    <div className="sg-fonte">
                      <span className="sg-eti">{t("Partenza")}</span>
                      <a href={partenza} target="_blank" rel="noreferrer" className="sg-thumb" title={t("L'immagine (o la clip) da cui questa generazione è partita")}>
                        {partenzaVideo
                          ? <video src={partenza} muted preload="metadata" />
                          : /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={partenza} alt="" loading="lazy" />}
                      </a>
                    </div>
                  )}
                  {riferimenti.length > 0 && (
                    <div className="sg-fonte">
                      <span className="sg-eti">{t("Allegati")}</span>
                      <div className="sg-thumbs">
                        {riferimenti.slice(0, 8).map((u) => (
                          <a key={u} href={u} target="_blank" rel="noreferrer" className="sg-thumb sg-thumb-s"
                            title={t("Riferimento entrato di proposito nella generazione: volto, prodotto, ambiente o elemento di scena")}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={u} alt="" loading="lazy" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  {audioIn && (
                    <div className="sg-fonte">
                      <span className="sg-eti">{t("Audio guida")}</span>
                      <audio src={audioIn} controls preload="none" style={{ height: 30, maxWidth: "100%" }} />
                    </div>
                  )}
                </div>
              )}

              {prompt && (
                <div className="an-campo">
                  <span className="sb-lab-riga">
                    {t("Il prompt completo")}
                    <button className="sb-adatta" type="button"
                      onClick={() => { void navigator.clipboard?.writeText(prompt); }}>
                      ⧉ {t("Copia")}
                    </button>
                  </span>
                  <pre className="sg-prompt">{prompt}</pre>
                </div>
              )}

              {!job && (
                <p className="tk-muted" style={{ fontSize: 12 }}>
                  {t("Nessun job collegato: per le immagini caricate a mano non c'è una generazione da raccontare.")}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
