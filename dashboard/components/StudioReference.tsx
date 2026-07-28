"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

// Il CopyLab di Jarvis: carichi l'ad vincente del competitor, Scribe la
// trascrive da sola, e i frame li marchi TU sul player — il fotogramma esatto
// lo scegli a occhio, che è più preciso di qualsiasi rilevamento automatico.
//
// L'estrazione avviene nel browser via canvas: il video non passa mai dal
// server, quindi niente limiti di upload e niente ffmpeg da mantenere.

type Frame = { id: number; url: string; t: number | null };
type Scena = { id: number; idx: number; beat: string | null };

const mmss = (t: number | null) => {
  if (t == null) return "—";
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

export default function StudioReference({
  progettoId, videoUrl, transcript, frames, scene,
}: {
  progettoId: number; videoUrl: string | null; transcript: string | null;
  frames: Frame[]; scene: Scena[];
}) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [testo, setTesto] = useState(transcript ?? "");
  const [progress, setProgress] = useState<string | null>(null);

  async function post(url: string, body: unknown) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const raw = await r.text();
    try { return JSON.parse(raw); } catch { return { ok: false, error: `Risposta non valida (${r.status})` }; }
  }

  // firma → PUT diretto sullo storage → registra. Il server non vede mai il file.
  async function carica(file: File) {
    setBusy("upload"); setMsg(null);
    try {
      setProgress("Preparo l'upload…");
      const firma = await post("/api/studio/upload", { azione: "firma", nome: file.name });
      if (!firma.ok) throw new Error(firma.error);
      setProgress(`Carico ${(file.size / 1e6).toFixed(1)} MB…`);
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": file.type || "video/mp4" }, body: file });
      if (!put.ok) throw new Error(`Upload fallito (HTTP ${put.status})`);
      setProgress("Caricato. Trascrivo con Scribe…");
      const reg = await post("/api/studio/upload", { azione: "registra_video", progetto_id: progettoId, path: firma.path });
      if (!reg.ok) throw new Error(reg.error);
      if (reg.transcript) setTesto(reg.transcript);
      setMsg(reg.trascritto
        ? "Video caricato e trascritto. Ora scorri il player e marca i frame dei cambi scena."
        : `Video caricato. Trascrizione non riuscita (${reg.errore_trascrizione ?? "?"}): incolla il testo a mano o riprova.`);
      router.refresh();
    } catch (e) {
      setMsg("Fallito: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(null); setProgress(null); }
  }

  // Il "Mark frame" di MaxFusion: cattura il fotogramma corrente dal player.
  async function marcaFrame() {
    const v = videoRef.current;
    if (!v || busy) return;
    setBusy("frame"); setMsg(null);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = v.videoWidth; canvas.height = v.videoHeight;
      canvas.getContext("2d")!.drawImage(v, 0, 0);
      const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.88));
      if (!blob) throw new Error("Cattura fallita: il video deve arrivare dallo storage di Jarvis (CORS)");
      const firma = await post("/api/studio/upload", { azione: "firma", nome: "frame.jpg" });
      if (!firma.ok) throw new Error(firma.error);
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: blob });
      if (!put.ok) throw new Error(`Upload frame fallito (HTTP ${put.status})`);
      const reg = await post("/api/studio/upload", { azione: "registra_frame", progetto_id: progettoId, path: firma.path, t: v.currentTime });
      if (!reg.ok) throw new Error(reg.error);
      setMsg(`Frame marcato a ${mmss(v.currentTime)}.`);
      router.refresh();
    } catch (e) {
      setMsg("Fallito: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(null); }
  }

  async function salvaTranscript() {
    setBusy("txt");
    // Il transcript vive sul progetto: da lì Claude (via MCP) lo spezza in scene.
    const r = await post("/api/studio/scene", { azione: "salva_transcript", progetto_id: progettoId, transcript: testo });
    setMsg(r.ok ? "Transcript salvato." : `Fallito: ${r.error}`);
    setBusy(null);
  }

  async function ritrascrivi() {
    setBusy("scribe"); setMsg("Scribe al lavoro…");
    const r = await post("/api/studio/upload", { azione: "trascrivi", progetto_id: progettoId });
    if (r.ok) { setTesto(r.transcript ?? ""); setMsg("Trascritto."); }
    else setMsg(`Trascrizione fallita: ${r.error}`);
    setBusy(null);
  }

  // Dal transcript (qualunque lingua) allo storyboard italiano: adattamento,
  // non traduzione. Sostituisce le scene: le clip già fatte restano in libreria.
  async function adatta() {
    if (busy) return;
    if (!confirm("Adatto il transcript in uno storyboard italiano per ONYX. Le scene attuali vengono sostituite (le clip già generate restano in libreria). Procedo?")) return;
    setBusy("adatta"); setMsg("Adatto lo script per ONYX…");
    const r = await post("/api/studio/adatta", { progetto_id: progettoId });
    if (r.ok) {
      setMsg(`Storyboard pronto: ${r.n} scene in italiano (speech) con regia per i modelli. Vai nel tab Storyboard.`);
      router.refresh();
    } else {
      setMsg(`Adattamento fallito: ${r.error}`);
    }
    setBusy(null);
  }

  async function usaInScena(frame: Frame, scenaId: number) {
    if (!scenaId) return;
    const r = await post("/api/studio/scene", { azione: "salva", scena_id: scenaId, start_image_url: frame.url });
    setMsg(r.ok ? `Frame ${mmss(frame.t)} impostato come start della scena.` : `Fallito: ${r.error}`);
    if (r.ok) router.refresh();
  }

  async function ricrea(frame: Frame) {
    setBusy(`ricrea-${frame.id}`); setMsg(null);
    const r = await post("/api/studio/genera", { tipo: "ricrea", progetto_id: progettoId, frame_url: frame.url });
    setMsg(r.ok
      ? `Ricreazione avviata (job ${r.job_id}, ${Number(r.stima).toFixed(2).replace(".", ",")} €). La trovi in Immagini quando è pronta.`
      : `Non parte: ${r.error}`);
    setBusy(null);
  }

  return (
    <div className="rf">
      {msg && <div className="sb-msg">{msg}</div>}

      {!videoUrl ? (
        <label className="rf-drop">
          <input type="file" accept="video/*" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) carica(f); }} />
          <span className="rf-drop-ic">🎞</span>
          <b>{busy === "upload" ? (progress ?? "Carico…") : "Carica l'ad del competitor"}</b>
          <em>Il video va dritto nello storage (nessun limite del server) e Scribe lo trascrive da solo.</em>
        </label>
      ) : (
        <div className="rf-grid">
          <div className="rf-player">
            <video ref={videoRef} src={videoUrl} controls playsInline crossOrigin="anonymous" />
            <div className="rf-player-actions">
              <button className="sb-all" onClick={marcaFrame} disabled={!!busy} type="button">
                {busy === "frame" ? "…" : "◉ Marca frame"}
              </button>
              <label className="tk-btn rf-reupload">
                Sostituisci video
                <input type="file" accept="video/*" hidden
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) carica(f); }} />
              </label>
            </div>
            <p className="mt-nota">Metti in pausa sul cambio inquadratura e marca: ogni frame diventa un riferimento riusabile.</p>
          </div>

          <div className="rf-txt">
            <div className="rf-txt-head">
              <span>Transcript dell&apos;ad</span>
              <span className="rf-txt-btns">
                <button className="tk-btn" onClick={ritrascrivi} disabled={!!busy} type="button">↻ Scribe</button>
                <button className="tk-btn" onClick={salvaTranscript} disabled={!!busy} type="button">Salva</button>
                <button className="sb-all" onClick={adatta} disabled={!!busy || !testo.trim()} type="button"
                  title="Adatta (non traduce) il transcript in uno storyboard italiano per ONYX">
                  {busy === "adatta" ? "…" : "🇮🇹 Adatta per ONYX"}
                </button>
              </span>
            </div>
            <textarea value={testo} onChange={(e) => setTesto(e.target.value)}
              placeholder="La trascrizione compare qui dopo l'upload. Oppure incollala." />
            <p className="mt-nota">
              L&apos;ad può essere in qualunque lingua: <b>Adatta per ONYX</b> non traduce, riscrive —
              speech in italiano parlato, regia in inglese per i modelli, beat che funzionano.
            </p>
          </div>
        </div>
      )}

      {frames.length > 0 && (
        <div className="rf-frames">
          <div className="panel-head"><h3>Frame marcati · {frames.length}</h3></div>
          <div className="rf-strip">
            {frames.map((f, i) => (
              <figure key={f.id} className="rf-frame">
                <img src={f.url} alt={`Frame ${i + 1}`} loading="lazy" />
                <figcaption>{i + 1} · {mmss(f.t)}</figcaption>
                <div className="rf-frame-acts">
                  <select defaultValue="" onChange={(e) => usaInScena(f, Number(e.target.value))}>
                    <option value="" disabled>→ usa in scena…</option>
                    {scene.map((s) => <option key={s.id} value={s.id}>Scena {s.idx}{s.beat ? ` · ${s.beat}` : ""}</option>)}
                  </select>
                  <button className="tk-btn" type="button" disabled={busy === `ricrea-${f.id}`}
                    title="Rigenera questa composizione nello stile del progetto, col nostro prodotto"
                    onClick={() => ricrea(f)}>
                    ✨ Ricrea con AI
                  </button>
                </div>
              </figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
