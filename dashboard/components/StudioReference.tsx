"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FramePicker from "@/components/FramePicker";
import AssetDialog, { type AssetLite } from "@/components/AssetDialog";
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

type Frame = AssetLite;
type Scena = {
  id: number; idx: number; beat: string | null; speech: string | null;
  start_image_url: string | null; video_url: string | null; duration_s: number;
};
type Avatar = { id: number; name: string; conFoto: boolean };

const mmss = (t: number | null | undefined) => {
  if (t == null) return "—";
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

export default function StudioReference({
  progettoId, videoUrl, transcript, traduzione, parole, frames, derivati, scene, avatars, stileProgetto,
  stimaImmagine, stimaVideo, onGenerazione, onAggiorna,
}: {
  progettoId: number; videoUrl: string | null; transcript: string | null;
  traduzione: string | null; parole: { testo: string; da: number; a: number }[] | null;
  frames: Frame[]; derivati: AssetLite[]; scene: Scena[]; avatars: Avatar[];
  stileProgetto: string | null; stimaImmagine: number; stimaVideo: number;
  /** avvisa la board che c'è una generazione in coda: fa partire il polling */
  onGenerazione: () => void;
  /** rilegge scene e job dal server: le assegnazioni si vedono subito */
  onAggiorna: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [testo, setTesto] = useState(transcript ?? "");
  const [trad, setTrad] = useState(traduzione ?? "");
  // La durata del video, letta dal player: serve al taglio proporzionale del
  // copy quando Scribe non ha lasciato i tempi parola per parola.
  const [durataVideo, setDurataVideo] = useState<number | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [aperto, setAperto] = useState<number | null>(null);

  // Ordine locale: il drag deve rispondere subito, la scrittura arriva dopo.
  const [ordine, setOrdine] = useState<Frame[]>(frames);
  const trascinato = useRef<number | null>(null);
  useEffect(() => { setOrdine(frames); }, [frames]);

  // Impostazioni condivise dalle azioni sui frame: con chi lo rifacciamo e in
  // che stile. Una barra sola invece di un pannello per card.
  const [avatarSel, setAvatarSel] = useState<string>("");
  const [stileSel, setStileSel] = useState<string>(stileProgetto ?? "");
  // Il prodotto nelle azioni rapide: acceso di default, ma non tutte le scene
  // lo mostrano — e il modello, se non glielo vieti, ce lo mette comunque.
  const [conProdotto, setConProdotto] = useState(true);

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
    if (r.ok) {
      setTesto(r.transcript ?? ""); setMsg("Trascritto.");
      // I tempi parola arrivano dal server col prossimo render: senza refresh
      // il copy per-frame resterebbe alla versione proporzionale.
      router.refresh();
    } else setMsg(`Trascrizione fallita: ${r.error}`);
    setBusy(null);
  }

  // Dal transcript (qualunque lingua) allo storyboard italiano: adattamento,
  // non traduzione. Sostituisce le scene: le clip già fatte restano in libreria.
  async function adatta() {
    if (busy) return;
    if (!confirm("Adatto il transcript in uno storyboard per il tuo brand. Le scene attuali vengono sostituite (le clip già generate restano in libreria). Procedo?")) return;
    setBusy("adatta"); setMsg("Adatto lo script per il tuo brand…");
    const r = await post("/api/studio/adatta", { progetto_id: progettoId });
    if (r.ok) {
      setMsg(`Storyboard pronto: ${r.n} scene in italiano (speech) con regia per i modelli. Vai nel tab Storyboard.`);
      router.refresh();
    } else {
      setMsg(`Adattamento fallito: ${r.error}`);
    }
    setBusy(null);
  }

  // Traduzione fedele nella lingua di destinazione: per capire cosa dice l'ad,
  // prima di decidere cosa tenerne. È un'altra cosa dall'Adatta, che riscrive.
  async function traduci() {
    if (busy) return;
    setBusy("traduci"); setMsg("Traduco il transcript…");
    const r = await post("/api/studio/adatta", { progetto_id: progettoId, azione: "traduci" });
    if (r.ok) { setTrad(r.traduzione ?? ""); setMsg("Tradotto. La traduzione resta salvata sul progetto."); }
    else setMsg(`Traduzione fallita: ${r.error}`);
    setBusy(null);
  }

  // Il copy di ogni frame: il pezzo di transcript che copre il lasso dal frame
  // precedente a questo. Coi tempi di Scribe è un taglio esatto; senza, è una
  // proporzione sulla durata del video — e la card lo dichiara col ≈.
  function copyDelFrame(i: number): { testo: string; esatto: boolean; ita: string | null } | null {
    const t1 = ordine[i]?.meta?.t;
    if (t1 == null) return null;
    // Il lasso è temporale nel video: dal frame marcato immediatamente prima
    // (nel tempo, non nella scaletta trascinabile) fino a questo.
    const prec = ordine.map((f) => f.meta?.t).filter((t): t is number => t != null && t < t1);
    const t0 = prec.length ? Math.max(...prec) : 0;

    // La versione italiana dello stesso lasso: la traduzione non ha tempi
    // suoi, quindi si taglia per proporzione di parole. Approssimazione
    // dichiarata — l'ordine delle frasi in una traduzione fedele regge.
    const fettaIta = (f0: number, f1: number): string | null => {
      const t = trad.trim();
      if (!t) return null;
      const w = t.split(/\s+/);
      const s = w.slice(Math.floor(f0 * w.length), Math.max(Math.ceil(f1 * w.length), Math.floor(f0 * w.length) + 1)).join(" ");
      return s || null;
    };

    if (parole && parole.length > 0) {
      const idx = parole.map((w, j) => ({ w, j })).filter(({ w }) => w.a > t0 && w.da <= t1);
      if (idx.length === 0) return null;
      return {
        testo: idx.map(({ w }) => w.testo).join(" "),
        esatto: true,
        ita: fettaIta(idx[0].j / parole.length, (idx[idx.length - 1].j + 1) / parole.length),
      };
    }
    const src = (testo ?? "").trim();
    if (!src || !durataVideo) return null;
    const words = src.split(/\s+/);
    const da = Math.floor((t0 / durataVideo) * words.length);
    const a = Math.ceil((t1 / durataVideo) * words.length);
    const fetta = words.slice(da, Math.max(a, da + 1)).join(" ");
    return fetta ? { testo: fetta, esatto: false, ita: fettaIta(t0 / durataVideo, t1 / durataVideo) } : null;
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
    // Si usa la versione definitiva del frame (la pulizia scelta), non
    // l'originale sporco di sottotitoli.
    const url = figli(frame).find((f) => f.id === frame.chosen_id)?.url ?? frame.url;
    const r = await post("/api/studio/scene", { azione: "salva", scena_id: scenaId, start_image_url: url });
    setMsg(r.ok ? `Frame ${mmss(frame.meta?.t)} impostato come start della scena.` : `Fallito: ${r.error}`);
    if (r.ok) { onAggiorna(); router.refresh(); }
  }

  // Tutto ciò che è nato da questo frame: le pulizie, le ricreazioni, le clip.
  const figli = (frame: Frame) => derivati.filter((d) => d.parent_id === frame.id);

  const opzioni = () => ({
    progetto_id: progettoId,
    ...(avatarSel ? { avatar_id: Number(avatarSel) } : {}),
    ...(stileSel ? { stile: stileSel } : {}),
    prodotto: conProdotto,
  });

  // Le azioni rapide della card lavorano sulla versione mostrata: se hai già
  // tolto i sottotitoli, si parte da quella e non dall'originale sporco.
  const daUsare = (frame: Frame) => figli(frame).find((f) => f.id === frame.chosen_id)?.id ?? frame.id;

  async function pulisci(frame: Frame, modo: string, nome: string) {
    setBusy(`pul-${frame.id}`); setMsg(null);
    const r = await post("/api/studio/assets", { azione: "pulisci", id: daUsare(frame), modo, progetto_id: progettoId });
    if (r.ok) { setMsg(`${nome}: in generazione (${Number(r.stima).toFixed(2).replace(".", ",")} €). Compare nelle versioni del frame.`); onGenerazione(); }
    else setMsg(`Non parte: ${r.error}`);
    setBusy(null);
  }

  async function rifai(frame: Frame) {
    setBusy(`rifai-${frame.id}`); setMsg(null);
    const r = await post("/api/studio/assets", { azione: "rifai", id: daUsare(frame), ...opzioni() });
    if (r.ok) { setMsg(`Ricreazione avviata (${Number(r.stima).toFixed(2).replace(".", ",")} €). La trovi fra le versioni del frame e in Immagini.`); onGenerazione(); }
    else setMsg(`Non parte: ${r.error}`);
    setBusy(null);
  }

  async function anima(frame: Frame) {
    setBusy(`anima-${frame.id}`); setMsg(null);
    const r = await post("/api/studio/assets", { azione: "anima", id: daUsare(frame), ...opzioni() });
    if (r.ok) { setMsg(`Clip di ${r.durata}s avviata (${Number(r.stima).toFixed(2).replace(".", ",")} €). Per durata e contesto apri il frame.`); onGenerazione(); }
    else setMsg(`Non parte: ${r.error}`);
    setBusy(null);
  }

  async function elimina(frame: Frame) {
    if (!confirm(`Eliminare il frame di ${mmss(frame.meta?.t)}?`)) return;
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
            <video src={videoUrl} controls playsInline crossOrigin="anonymous"
              onLoadedMetadata={(e) => setDurataVideo(e.currentTarget.duration || null)} />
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
                <button className="tk-btn" onClick={traduci} disabled={!!busy || !testo.trim()} type="button"
                  title="Traduzione fedele in italiano: per capire cosa dice, senza riscritture">
                  {busy === "traduci" ? "…" : "Traduci"}
                </button>
                <button className="sb-all" onClick={adatta} disabled={!!busy || !testo.trim()} type="button"
                  title="Adatta (non traduce) il transcript in uno storyboard per il tuo brand: prodotto, mercato e lingua sono i tuoi">
                  {busy === "adatta" ? "…" : "✦ Adatta"}
                </button>
              </span>
            </div>
            <textarea value={testo} onChange={(e) => setTesto(e.target.value)}
              placeholder="La trascrizione compare qui dopo l'upload. Oppure incollala." />
            {trad && (
              <div className="rf-trad">
                <div className="rf-trad-h">
                  <b>Traduzione italiana</b>
                  <button className="sb-lib-dl lib-dl-btn" type="button"
                    onClick={() => navigator.clipboard.writeText(trad).catch(() => {})}>⧉ Copia</button>
                </div>
                <p>{trad}</p>
              </div>
            )}
            <p className="mt-nota">
              <b>Traduci</b> ti fa leggere l&apos;originale in italiano, fedele. <b>Adatta</b>{" "}
              invece riscrive: speech in italiano parlato, regia in inglese per i modelli, beat che funzionano.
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
              <select value={conProdotto ? "si" : "no"} onChange={(e) => setConProdotto(e.target.value === "si")}
                title="Acceso: il tuo prodotto entra nella scena (con le sue foto vere). Spento: nessun prodotto, nemmeno in bocca o in mano.">
                <option value="si">🧴 col prodotto</option>
                <option value="no">senza prodotto</option>
              </select>
            </div>
          </div>
          <p className="mt-nota rf-drag-hint">
            Trascina le miniature per cambiare la sequenza: l&apos;ordine qui è la scaletta dell&apos;ad.
            <b> Clicca un frame</b> per aprirlo: lì stanno tutte le sue versioni e le impostazioni.
          </p>
          <div className="rf-strip">
            {ordine.map((f, i) => {
              const versioni = figli(f);
              const cover = versioni.find((v) => v.id === f.chosen_id) ?? f;
              return (
                <figure
                  key={f.id} className="rf-frame" draggable
                  onDragStart={() => { trascinato.current = i; }}
                  onDragOver={(e) => { e.preventDefault(); trascina(i); }}
                  onDragEnd={fermaTrascinamento}
                  onDrop={(e) => { e.preventDefault(); fermaTrascinamento(); }}
                >
                  <span className="rf-grip" title="Trascina per riordinare">⠿</span>
                  <button className="rf-del" type="button" title="Elimina questo frame" onClick={() => elimina(f)}>🗑</button>
                  {versioni.length > 0 && (
                    <span className="rf-vers" title={`${versioni.length} versioni generate da questo frame`}>
                      ⧉ {versioni.length}
                    </span>
                  )}
                  <div className="rf-frame-img" onClick={() => setAperto(f.id)} title="Apri: versioni, pulizie, anima">
                    {cover.kind === "video"
                      ? <video src={cover.url} muted preload="metadata" />
                      : <img src={cover.url} alt={`Frame ${i + 1}`} loading="lazy" draggable={false} />}
                    {cover.id !== f.id && <span className="rf-cover-tag">definitiva</span>}
                  </div>
                  <figcaption>{i + 1} · {mmss(f.meta?.t)}</figcaption>
                  {(() => {
                    // Il copy del lasso: cosa dice l'ad dall'ultimo frame
                    // marcato fino a questo — l'originale e, se la traduzione
                    // c'è, la versione italiana dello stesso pezzo.
                    const c = copyDelFrame(i);
                    return c ? (
                      <>
                        <p className="rf-copy" title={c.testo}>
                          {!c.esatto && <span className="rf-copy-circa" title="Tempi parola non disponibili: taglio proporzionale sulla durata">≈ </span>}
                          {c.testo}
                        </p>
                        {c.ita && (
                          <p className="rf-copy rf-copy-it" title={c.ita}>
                            <span className="rf-copy-tag">ITA</span> {c.ita}
                          </p>
                        )}
                      </>
                    ) : null;
                  })()}
                  <div className="rf-frame-acts">
                    <select defaultValue="" onChange={(e) => usaInScena(f, Number(e.target.value))}>
                      <option value="" disabled>→ usa in scena…</option>
                      {scene.map((s) => <option key={s.id} value={s.id}>Scena {s.idx}{s.beat ? ` · ${s.beat}` : ""}</option>)}
                    </select>
                    <div className="rf-quick">
                      <button type="button" disabled={busy === `pul-${f.id}`} title="Togli i sottotitoli"
                        onClick={() => pulisci(f, "sottotitoli", "Senza sottotitoli")}>🚫</button>
                      <button type="button" disabled={busy === `pul-${f.id}`} title="Togli il personaggio (sfondo pulito)"
                        onClick={() => pulisci(f, "personaggio", "Senza personaggio")}>🧍</button>
                      <button type="button" disabled={busy === `pul-${f.id}`}
                        title="Togli SOLO la figura in greenscreen nell'angolo + i sottotitoli (il soggetto resta)"
                        onClick={() => pulisci(f, "angolo", "Senza figura nell'angolo")}>🧹</button>
                      <button type="button" disabled={busy === `pul-${f.id}`} title="Isola il soggetto su greenscreen"
                        onClick={() => pulisci(f, "greenscreen", "Su greenscreen")}>🟩</button>
                    </div>
                    <button className="tk-btn" type="button" disabled={busy === `rifai-${f.id}`}
                      title="Rigenera questa composizione col nostro avatar, nello stile scelto"
                      onClick={() => rifai(f)}>
                      {busy === `rifai-${f.id}` ? "…" : "✨ Rifai"}
                    </button>
                    <button className="tk-btn" type="button" disabled={busy === `anima-${f.id}`}
                      title="Clip con le impostazioni rapide — per durata e contesto apri il frame"
                      onClick={() => anima(f)}>
                      {busy === `anima-${f.id}` ? "…" : "▶ Anima"}
                    </button>
                  </div>
                </figure>
              );
            })}
          </div>
        </div>
      )}

      {/* Dal copy alle immagini: si parte dall'ad finale, quindi il copy
          adattato è già diviso in scene — qui ogni pezzo prende il suo frame
          di riferimento, che poi si anima. È il ponte fra la Lavagna e il
          girato: senza, l'abbinamento vive solo nel menù della card. */}
      {scene.length > 0 && ordine.length > 0 && (
        <div className="rf-abbina">
          <div className="panel-head">
            <h3>Dal copy alle immagini</h3>
            <span className="tk-muted">clicca un frame per assegnarlo alla scena: diventa lo start dell&apos;animazione</span>
          </div>
          {scene.map((s) => {
            const copre = (f: Frame) => (figli(f).find((x) => x.id === f.chosen_id)?.url ?? f.url);
            return (
              <div className="rf-ab-riga" key={s.id}>
                <div className={`rf-ab-slot ${s.video_url ? "ok" : ""}`}>
                  {s.start_image_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={s.start_image_url} alt="" loading="lazy" />
                    : <span>senza<br />immagine</span>}
                  {s.video_url && <em title="Clip già generata da questa immagine">▶ clip</em>}
                </div>
                <div className="rf-ab-testo">
                  <b>Scena {s.idx}{s.beat ? ` · ${s.beat}` : ""} · {s.duration_s}s</b>
                  <p>{(s.speech ?? "").trim() || "— senza copy: scrivilo nella Lavagna o nello Storyboard —"}</p>
                </div>
                <div className="rf-ab-frames">
                  {ordine.map((f) => {
                    const url = copre(f);
                    const attivo = s.start_image_url === url;
                    return (
                      <button key={f.id} type="button" className={`rf-ab-mini ${attivo ? "on" : ""}`}
                        title={`Frame ${mmss(f.meta?.t)} → start della scena ${s.idx}`}
                        onClick={() => usaInScena(f, s.id)}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="" loading="lazy" draggable={false} />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {aperto != null && (() => {
        const f = ordine.find((x) => x.id === aperto);
        if (!f) return null;
        return (
          <AssetDialog
            asset={f} figli={figli(f)} scene={scene} avatars={avatars}
            stileProgetto={stileSel || stileProgetto} progettoId={progettoId}
            stimaImmagine={stimaImmagine} stimaVideo={stimaVideo}
            onChiudi={() => setAperto(null)}
            onCambiato={(conGenerazione) => { if (conGenerazione) onGenerazione(); router.refresh(); }}
          />
        );
      })()}
    </div>
  );
}
