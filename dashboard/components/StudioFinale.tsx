"use client";

import { useState } from "react";

// Il tavolo di consegna. Quando le clip sono pronte il lavoro non finisce
// dentro Jarvis: finisce in CapCut. Qui il materiale sta in ordine di
// montaggio, ogni pezzo col suo copy accanto, e si scarica.
//
// Gli URL dei provider scadono: scaricare presto non è un vezzo.

type Scena = {
  id: number; idx: number; beat: string | null; speech: string | null; prompt: string | null;
  duration_s: number; start_image_url: string | null; video_url: string | null; audio_url: string | null;
  status: string;
};
type Asset = {
  id: number; kind: string; url: string; prompt: string | null; scene_id: number | null;
  parent_id: number | null; chosen_id: number | null; op: string | null; idx: number | null;
  meta?: { t?: number } | null;
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export default function StudioFinale({
  nome, formato, scene, assets,
}: {
  nome: string; formato: string; scene: Scena[]; assets: Asset[];
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Scaricare davvero, non aprire una scheda: si prende il blob e lo si salva
  // col nome giusto. Se il provider non lo permette (CORS), si apre — e lo si
  // dice, invece di far finta che sia andata.
  async function scarica(url: string, nomeFile: string): Promise<boolean> {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      const obj = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = obj; a.download = nomeFile; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(obj), 4000);
      return true;
    } catch {
      window.open(url, "_blank", "noreferrer");
      return false;
    }
  }

  const pronte = scene.filter((s) => s.video_url || s.start_image_url);
  const est = (url: string, fallback: string) => (url.split("?")[0].split(".").pop() ?? fallback).slice(0, 4);

  async function scaricaTutto() {
    if (busy) return;
    setBusy(true); setMsg("Scarico…");
    let ok = 0, aperti = 0;
    for (const s of pronte) {
      const url = s.video_url ?? s.start_image_url!;
      const nomeFile = `${slug(nome)}-${String(s.idx).padStart(2, "0")}-${slug(s.beat ?? "scena")}.${est(url, s.video_url ? "mp4" : "jpg")}`;
      (await scarica(url, nomeFile)) ? ok++ : aperti++;
      await new Promise((r) => setTimeout(r, 400));
    }
    setMsg(aperti === 0
      ? `${ok} file scaricati. Trascinali in CapCut nell'ordine dei numeri.`
      : `${ok} scaricati, ${aperti} aperti in una scheda (il provider non permette il download diretto: salvali da lì).`);
    setBusy(false);
  }

  // La scaletta: un file di testo da tenere aperto di fianco al montaggio.
  function scaricaScaletta() {
    const righe = [
      `${nome} — scaletta di montaggio (${formato})`,
      `Generata il ${new Date().toLocaleString("it-IT")}`,
      `Durata prevista: ${mmss(pronte.reduce((t, s) => t + (s.duration_s || 0), 0))}`,
      ``,
    ];
    for (const s of scene) {
      righe.push(`── ${s.idx}. ${s.beat ?? "scena"} · ${s.duration_s}s ${s.video_url ? "· clip pronta" : s.start_image_url ? "· solo frame" : "· vuota"}`);
      if (s.speech?.trim()) righe.push(`   COPY: ${s.speech.trim()}`);
      if (s.video_url) righe.push(`   clip:  ${s.video_url}`);
      else if (s.start_image_url) righe.push(`   frame: ${s.start_image_url}`);
      if (s.audio_url) righe.push(`   voce:  ${s.audio_url}`);
      righe.push("");
    }
    const blob = new Blob([righe.join("\n")], { type: "text/plain;charset=utf-8" });
    const obj = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = obj; a.download = `${slug(nome)}-scaletta.txt`; a.click();
    setTimeout(() => URL.revokeObjectURL(obj), 4000);
    setMsg("Scaletta salvata.");
  }

  async function copiaCopy() {
    const testo = scene
      .filter((s) => (s.speech ?? "").trim())
      .map((s) => `${s.idx}. ${s.beat ?? ""}\n${s.speech!.trim()}`)
      .join("\n\n");
    if (!testo) { setMsg("Nessuno speech scritto: il copy si scrive nello Storyboard."); return; }
    try { await navigator.clipboard.writeText(testo); setMsg("Copy copiato: incollalo nei sottotitoli di CapCut."); }
    catch { setMsg("Copia non riuscita: selezionalo a mano dallo Storyboard."); }
  }

  // Materiale generato che non è agganciato a nessuna scena: le pulizie dei
  // frame, le ricreazioni, le clip nate da un frame. Serve in montaggio quanto
  // il resto, e senza questa sezione resterebbe sepolto in libreria.
  const sciolti = assets.filter((a) => a.kind !== "frame" && !a.scene_id);

  const conClip = scene.filter((s) => s.video_url).length;
  const conCopy = scene.filter((s) => (s.speech ?? "").trim()).length;

  return (
    <div className="fin">
      <div className="fin-bar">
        <div className="fin-stato">
          <b>{conClip}/{scene.length}</b> clip pronte · <b>{conCopy}/{scene.length}</b> con copy ·
          durata prevista <b>{mmss(pronte.reduce((t, s) => t + (s.duration_s || 0), 0))}</b>
        </div>
        <button className="tk-btn" type="button" onClick={copiaCopy}>⧉ Copia tutto il copy</button>
        <button className="tk-btn" type="button" onClick={scaricaScaletta}>↓ Scaletta .txt</button>
        <button className="sb-all" type="button" onClick={scaricaTutto} disabled={busy || pronte.length === 0}>
          {busy ? "Scarico…" : `↓ Scarica ${pronte.length} file`}
        </button>
      </div>
      {msg && <div className="sb-msg">{msg}</div>}

      <p className="sim-note">
        I file sono numerati nell&apos;ordine delle scene: trascinati in CapCut si montano da soli.
        Il <b>copy di ogni scena</b> è qui accanto al suo pezzo, pronto per i sottotitoli.
        Scarica presto: gli URL dei provider scadono.
      </p>

      <div className="fin-lista">
        {scene.map((s) => {
          const url = s.video_url ?? s.start_image_url;
          return (
            <div key={s.id} className={`fin-riga ${url ? "" : "vuota"}`}>
              <div className="fin-n">{String(s.idx).padStart(2, "0")}</div>
              <div className="fin-vis">
                {s.video_url
                  ? <video src={s.video_url} controls playsInline preload="metadata" />
                  : s.start_image_url
                    ? <img src={s.start_image_url} alt="" loading="lazy" />
                    : <span className="fin-vuoto">niente ancora</span>}
              </div>
              <div className="fin-txt">
                <div className="fin-head">
                  <b>{s.beat ?? `Scena ${s.idx}`}</b>
                  <span className="fin-dur">{s.duration_s}s</span>
                  <span className={`fin-tag ${s.video_url ? "ok" : s.start_image_url ? "mid" : "ko"}`}>
                    {s.video_url ? "clip" : s.start_image_url ? "solo frame" : "vuota"}
                  </span>
                </div>
                <p className="fin-copy">{(s.speech ?? "").trim() || <em>nessun copy per questa scena</em>}</p>
                <div className="fin-acts">
                  {(s.speech ?? "").trim() && (
                    <button className="tk-btn" type="button"
                      onClick={() => navigator.clipboard.writeText(s.speech!.trim()).then(
                        () => setMsg(`Copy della scena ${s.idx} copiato.`),
                        () => setMsg("Copia non riuscita.")
                      )}>⧉ Copia copy</button>
                  )}
                  {url && (
                    <button className="tk-btn" type="button"
                      onClick={() => scarica(url, `${slug(nome)}-${String(s.idx).padStart(2, "0")}-${slug(s.beat ?? "scena")}.${est(url, s.video_url ? "mp4" : "jpg")}`)}>
                      ↓ Scarica {s.video_url ? "clip" : "frame"}
                    </button>
                  )}
                  {s.audio_url && (
                    <button className="tk-btn" type="button"
                      onClick={() => scarica(s.audio_url!, `${slug(nome)}-${String(s.idx).padStart(2, "0")}-voce.mp3`)}>
                      ↓ Voce
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {sciolti.length > 0 && (
        <>
          <div className="av-sez">Materiale extra — non agganciato a una scena ({sciolti.length})</div>
          <div className="fin-extra">
            {sciolti.map((a) => (
              <figure key={a.id} className="fin-extra-item">
                {a.kind === "video"
                  ? <video src={a.url} controls playsInline preload="metadata" />
                  : <img src={a.url} alt="" loading="lazy" />}
                <figcaption>{a.op ?? (a.kind === "video" ? "clip" : "immagine")}</figcaption>
                <button className="tk-btn" type="button"
                  onClick={() => scarica(a.url, `${slug(nome)}-extra-${a.id}.${est(a.url, a.kind === "video" ? "mp4" : "jpg")}`)}>
                  ↓ Scarica
                </button>
              </figure>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function slug(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "onyx";
}
