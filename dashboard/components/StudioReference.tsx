"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FramePicker from "@/components/FramePicker";
import { STILI_AD } from "@/lib/studio/styles";

// Il CopyLab di Jarvis: carichi l'ad vincente del competitor, Scribe la
// trascrive da sola, e i frame li scegli TU in un selettore a schermo pieno —
// il fotogramma esatto lo si prende a occhio, meglio di ogni rilevamento
// automatico.
//
// L'estrazione avviene nel browser via canvas: il video non passa mai dal
// server, quindi niente limiti di upload e niente ffmpeg da mantenere.
//
// I frame marcati si riordinano col drag: l'ordine è la scaletta dell'ad che
// stiamo per rifare, e quasi mai coincide con l'ordine in cui li hai marcati.

type Frame = { id: number; url: string; t: number | null };
type Scena = { id: number; idx: number; beat: string | null };
type Avatar = { id: number; name: string; conFoto: boolean };

const mmss = (t: number | null) => {
  if (t == null) return "—";
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

export default function StudioReference({
  progettoId, videoUrl, transcript, frames, scene, avatars, stileProgetto,
}: {
  progettoId: number; videoUrl: string | null; transcript: string | null;
  frames: Frame[]; scene: Scena[]; avatars: Avatar[]; stileProgetto: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [testo, setTesto] = useState(transcript ?? "");
  const [progress, setProgress] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);

  // Ordine locale: il drag deve rispondere subito, la scrittura arriva dopo.
  const [ordine, setOrdine] = useState<Frame[]>(frames);
  const trascinato = useRef<number | null>(null);
  useEffect(() => { setOrdine(frames); }, [frames]);

  // Impostazioni condivise dalle azioni sui frame: con chi lo rifacciamo e in
  // che stile. Una barra sola invece di un pannello per card.
  const [avatarSel, setAvatarSel] = useState<string>("");
  const [stileSel, setStileSel] = useState<string>(stileProgetto ?? "");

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
        ? "Video caricato e trascritto. Ora apri «Scegli i frame» e marca i cambi scena."
        : `Video caricato. Trascrizione non riuscita (${reg.errore_trascrizione ?? "?"}): incolla il testo a mano o riprova.`);
      router.refresh();
    } catch (e) {
      setMsg("Fallito: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(null); setProgress(null); }
  }

  // Il selettore restituisce i blob già catturati: qui si caricano uno a uno,
  // in ordine, così l'indice scritto è l'ordine in cui li hai scelti.
  async function salvaFrames(
    scelti: { t: number; blob: Blob }[],
    avanzamento: (fatti: number, totale: number) => void
  ) {
    for (let i = 0; i < scelti.length; i++) {
      const f = scelti[i];
      const firma = await post("/api/studio/upload", { azione: "firma", nome: "frame.jpg" });
      if (!firma.ok) throw new Error(firma.error);
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: f.blob });
      if (!put.ok) throw new Error(`Upload frame ${i + 1} fallito (HTTP ${put.status})`);
      const reg = await post("/api/studio/upload", { azione: "registra_frame", progetto_id: progettoId, path: firma.path, t: f.t });
      if (!reg.ok) throw new Error(reg.error);
      avanzamento(i + 1, scelti.length);
    }
    setMsg(`${scelti.length} frame salvati. Riordinali col drag: l'ordine è la scaletta.`);
    router.refresh();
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

  // ── drag & drop ────────────────────────────────────────────────────────────
  function trascina(su: number) {
    const da = trascinato.current;
    if (da == null || da === su) return;
    setOrdine((cur) => {
      const next = [...cur];
      const [x] = next.splice(da, 1);
      next.splice(su, 0, x);
      return next;
    });
    trascinato.current = su;
  }
  async function fermaTrascinamento() {
    trascinato.current = null;
    const ids = ordine.map((f) => f.id);
    const r = await post("/api/studio/assets", { azione: "riordina", ids });
    if (!r.ok) { setMsg(`Ordine non salvato: ${r.error}`); router.refresh(); }
  }

  async function usaInScena(frame: Frame, scenaId: number) {
    if (!scenaId) return;
    const r = await post("/api/studio/scene", { azione: "salva", scena_id: scenaId, start_image_url: frame.url });
    setMsg(r.ok ? `Frame ${mmss(frame.t)} impostato come start della scena.` : `Fallito: ${r.error}`);
    if (r.ok) router.refresh();
  }

  const opzioni = () => ({
    progetto_id: progettoId,
    ...(avatarSel ? { avatar_id: Number(avatarSel) } : {}),
    ...(stileSel ? { stile: stileSel } : {}),
  });

  async function rifai(frame: Frame) {
    setBusy(`rifai-${frame.id}`); setMsg(null);
    const r = await post("/api/studio/assets", { azione: "rifai", id: frame.id, ...opzioni() });
    setMsg(r.ok
      ? `Ricreazione avviata (${Number(r.stima).toFixed(2).replace(".", ",")} €). La trovi in Immagini quando è pronta.`
      : `Non parte: ${r.error}`);
    setBusy(null);
  }

  async function anima(frame: Frame) {
    setBusy(`anima-${frame.id}`); setMsg(null);
    const r = await post("/api/studio/assets", { azione: "anima", id: frame.id, ...opzioni() });
    setMsg(r.ok
      ? `Clip avviata da questo frame (${Number(r.stima).toFixed(2).replace(".", ",")} €). Arriva nel tab Video.`
      : `Non parte: ${r.error}`);
    setBusy(null);
  }

  async function elimina(frame: Frame) {
    if (!confirm(`Eliminare il frame di ${mmss(frame.t)}?`)) return;
    setOrdine((cur) => cur.filter((f) => f.id !== frame.id));
    const r = await post("/api/studio/assets", { azione: "elimina", id: frame.id });
    if (!r.ok) setMsg(`Non eliminato: ${r.error}`);
    router.refresh();
  }

  return (
    <div className="rf">
      {msg && <div className="sb-msg">{msg}</div>}

      {picker && videoUrl && (
        <FramePicker videoUrl={videoUrl} onSalva={salvaFrames} onChiudi={() => setPicker(false)} />
      )}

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
            <video src={videoUrl} controls playsInline crossOrigin="anonymous" />
            <div className="rf-player-actions">
              <button className="sb-all" onClick={() => setPicker(true)} disabled={!!busy} type="button">
                ◉ Scegli i frame
              </button>
              <label className="tk-btn rf-reupload">
                Sostituisci video
                <input type="file" accept="video/*" hidden
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) carica(f); }} />
              </label>
            </div>
            <p className="mt-nota">Il selettore si apre a schermo pieno: scorri, marca quanti frame vuoi, salvi una volta sola.</p>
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

      {ordine.length > 0 && (
        <div className="rf-frames">
          <div className="panel-head">
            <h3>Frame marcati · {ordine.length}</h3>
            <div className="rf-apply">
              <span>Rifai / anima con:</span>
              <select value={avatarSel} onChange={(e) => setAvatarSel(e.target.value)} title="Con quale personaggio">
                <option value="">Avatar del progetto</option>
                {avatars.map((a) => (
                  <option key={a.id} value={a.id} disabled={!a.conFoto}>
                    {a.name}{a.conFoto ? "" : " — senza foto"}
                  </option>
                ))}
              </select>
              <select value={stileSel} onChange={(e) => setStileSel(e.target.value)} title="In quale stile">
                <option value="">Stile del progetto</option>
                {STILI_AD.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.nome}</option>)}
              </select>
            </div>
          </div>
          <p className="mt-nota rf-drag-hint">Trascina le miniature per cambiare la sequenza: l&apos;ordine qui è la scaletta dell&apos;ad.</p>
          <div className="rf-strip">
            {ordine.map((f, i) => (
              <figure
                key={f.id} className="rf-frame" draggable
                onDragStart={() => { trascinato.current = i; }}
                onDragOver={(e) => { e.preventDefault(); trascina(i); }}
                onDragEnd={fermaTrascinamento}
                onDrop={(e) => { e.preventDefault(); fermaTrascinamento(); }}
              >
                <span className="rf-grip" title="Trascina per riordinare">⠿</span>
                <button className="rf-del" type="button" title="Elimina questo frame" onClick={() => elimina(f)}>🗑</button>
                <img src={f.url} alt={`Frame ${i + 1}`} loading="lazy" draggable={false} />
                <figcaption>{i + 1} · {mmss(f.t)}</figcaption>
                <div className="rf-frame-acts">
                  <select defaultValue="" onChange={(e) => usaInScena(f, Number(e.target.value))}>
                    <option value="" disabled>→ usa in scena…</option>
                    {scene.map((s) => <option key={s.id} value={s.id}>Scena {s.idx}{s.beat ? ` · ${s.beat}` : ""}</option>)}
                  </select>
                  <button className="tk-btn" type="button" disabled={busy === `rifai-${f.id}`}
                    title="Rigenera questa composizione col nostro avatar, nello stile scelto"
                    onClick={() => rifai(f)}>
                    {busy === `rifai-${f.id}` ? "…" : "✨ Rifai"}
                  </button>
                  <button className="tk-btn" type="button" disabled={busy === `anima-${f.id}`}
                    title="Trasforma questa immagine in una clip"
                    onClick={() => anima(f)}>
                    {busy === `anima-${f.id}` ? "…" : "▶ Anima"}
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
