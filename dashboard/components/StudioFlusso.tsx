"use client";

// La vista FLUSSO di un'ad: il progetto come canvas a nodi.
//
// Ogni scena è una catena verticale — Copione → Frame → Clip (+ Voce) — e
// l'ad intera si legge da sinistra a destra come una pipeline. Non è un
// disegno: ogni nodo porta i SUOI controlli (genera, rigenera, ridoppia,
// voce) e chiama le stesse rotte del Board — due viste, una verità.
//
// Il canvas si muove come ci si aspetta: drag per la panoramica, rotella per
// lo zoom, «Centra» per tornare a casa. Lo stato è vivo: finché ci sono
// generazioni in corso si interroga il refresh — lo stesso motore di polling
// del Board, che fa anche avanzare la coda.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useT } from "@/components/LinguaProvider";

type Scena = {
  id: number; idx: number; beat: string | null; speech: string | null;
  duration_s: number; status: string; start_image_url: string | null;
  video_url: string | null; audio_url: string | null; voice_id: string | null;
  mood: string | null; shot: string | null;
};

type Job = { id: number; scene_id: number | null; kind: string; status: string; error: string | null };

const NODO_W = 250;
const COL_GAP = 46;
const RIGA = [0, 148, 320, 528] as const; // y di copione, frame, clip, voce

export default function StudioFlusso({ progettoId, nome, formato, scene: iniziali }: {
  progettoId: number; nome: string; formato: string; scene: Scena[];
}) {
  const t = useT();
  const [scene, setScene] = useState<Scena[]>(iniziali);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [residuo, setResiduo] = useState<number | null>(null);

  // ── Il piano del canvas: pan + zoom come un editor di nodi ──────────────
  const [vista, setVista] = useState({ x: 40, y: 24, k: 0.9 });
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const areaRef = useRef<HTMLDivElement | null>(null);

  const centra = useCallback(() => setVista({ x: 40, y: 24, k: 0.9 }), []);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    // La rotella zooma verso il puntatore: è quello che la mano si aspetta
    // da un canvas, e senza `passive: false` il browser scrolla la pagina.
    const rotella = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      setVista((v) => {
        const k = Math.min(1.6, Math.max(0.3, v.k * (e.deltaY > 0 ? 0.92 : 1.08)));
        const q = k / v.k;
        return { k, x: mx - (mx - v.x) * q, y: my - (my - v.y) * q };
      });
    };
    el.addEventListener("wheel", rotella, { passive: false });
    return () => el.removeEventListener("wheel", rotella);
  }, []);

  const giuSuFondo = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest(".flx-nodo, .flx-barra, .flx-lato")) return;
    drag.current = { px: e.clientX, py: e.clientY, x: vista.x, y: vista.y };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const muovi = (e: React.PointerEvent) => {
    if (!drag.current) return;
    setVista((v) => ({ ...v, x: drag.current!.x + (e.clientX - drag.current!.px), y: drag.current!.y + (e.clientY - drag.current!.py) }));
  };
  const su = () => { drag.current = null; };

  // ── Lo stato vivo: il refresh del Board, che fa anche avanzare la coda ──
  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/studio/refresh", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progetto_id: progettoId }),
      }).then((x) => x.json());
      if (r.ok) {
        if (Array.isArray(r.scene)) setScene(r.scene as Scena[]);
        if (Array.isArray(r.job_attivi)) setJobs(r.job_attivi as Job[]);
        if (r.budget?.residuo != null) setResiduo(Number(r.budget.residuo));
        return (r.job_attivi as Job[] | undefined)?.length ?? 0;
      }
    } catch { /* un giro perso non è un errore: il prossimo riallinea */ }
    return 0;
  }, [progettoId]);

  useEffect(() => {
    let vivo = true;
    let timer: ReturnType<typeof setTimeout>;
    const giro = async () => {
      const attivi = await refresh();
      if (!vivo) return;
      timer = setTimeout(giro, attivi > 0 ? 5000 : 20000);
    };
    void giro();
    return () => { vivo = false; clearTimeout(timer); };
  }, [refresh]);

  const azione = useCallback(async (chiave: string, corpo: Record<string, unknown>, rotta = "/api/studio/genera") => {
    setBusy(chiave); setMsg(null);
    try {
      const r = await fetch(rotta, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      }).then((x) => x.json());
      if (!r.ok) setMsg(r.error ?? t("Non riuscito"));
      else setMsg(r.avviso ?? null);
      await refresh();
    } catch (e) { setMsg((e as Error).message); }
    finally { setBusy(null); }
  }, [refresh, t]);

  const jobDi = useMemo(() => {
    const m = new Map<number, Job[]>();
    for (const j of jobs) if (j.scene_id) m.set(j.scene_id, [...(m.get(j.scene_id) ?? []), j]);
    return m;
  }, [jobs]);

  const inCorso = (sid: number, kind: string) =>
    (jobDi.get(sid) ?? []).some((j) => j.kind === kind && ["queued", "running"].includes(j.status));

  // ── Le misure del mondo: colonne per scena, righe per passo ─────────────
  const larghezza = scene.length * (NODO_W + COL_GAP) + 120;
  const xDi = (i: number) => i * (NODO_W + COL_GAP);
  const conClip = scene.filter((s) => s.video_url).length;
  const conFrame = scene.filter((s) => s.start_image_url).length;
  const generando = jobs.length > 0;

  const pill = (s: Scena, passo: "frame" | "clip" | "voce") => {
    const kind = passo === "frame" ? "image" : "video";
    if (passo !== "voce" && inCorso(s.id, kind)) return <span className="flx-pill corso">{t("in corso")}</span>;
    if (passo === "frame") return s.start_image_url ? <span className="flx-pill ok">✓</span> : <span className="flx-pill">—</span>;
    if (passo === "clip") {
      if (s.status === "ritocco") return <span className="flx-pill att">{t("da ridoppiare")}</span>;
      if (s.status === "error") return <span className="flx-pill err">{t("errore")}</span>;
      return s.video_url ? <span className="flx-pill ok">✓</span> : <span className="flx-pill">—</span>;
    }
    return s.audio_url ? <span className="flx-pill ok">✓</span> : <span className="flx-pill">—</span>;
  };

  return (
    <div className="flx" ref={areaRef} onPointerDown={giuSuFondo} onPointerMove={muovi} onPointerUp={su} onPointerLeave={su}>
      {/* Il mondo trasformato: nodi + archi si muovono insieme */}
      <div className="flx-mondo" style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.k})`, width: larghezza }}>
        {/* Gli archi: copione→frame→clip, e la voce che entra nella clip */}
        <svg className="flx-archi" width={larghezza} height={760} aria-hidden>
          {scene.map((s, i) => {
            const x = xDi(i) + NODO_W / 2;
            return (
              <g key={s.id}>
                <path d={`M ${x} ${RIGA[0] + 108} C ${x} ${RIGA[0] + 130}, ${x} ${RIGA[1] - 20}, ${x} ${RIGA[1]}`} />
                <path d={`M ${x} ${RIGA[1] + 150} C ${x} ${RIGA[1] + 172}, ${x} ${RIGA[2] - 20}, ${x} ${RIGA[2]}`} />
                <path className="voce" d={`M ${x - NODO_W / 2 + 18} ${RIGA[3] + 40} C ${x - NODO_W / 2 - 26} ${RIGA[3] - 40}, ${x - NODO_W / 2 - 26} ${RIGA[2] + 120}, ${x - NODO_W / 2 + 4} ${RIGA[2] + 92}`} />
                {i < scene.length - 1 && (
                  <path className="serie" d={`M ${xDi(i) + NODO_W} ${RIGA[2] + 70} C ${xDi(i) + NODO_W + COL_GAP / 2} ${RIGA[2] + 70}, ${xDi(i) + NODO_W + COL_GAP / 2} ${RIGA[2] + 70}, ${xDi(i + 1)} ${RIGA[2] + 70}`} />
                )}
              </g>
            );
          })}
        </svg>

        {scene.map((s, i) => (
          <div key={s.id}>
            {/* Copione */}
            <div className="flx-nodo glass" style={{ left: xDi(i), top: RIGA[0], width: NODO_W }}>
              <div className="flx-testa"><span className="flx-tipo">✎ {t("Copione")} · {s.idx}</span><span className="flx-dur">{s.duration_s}s</span></div>
              <p className="flx-speech">{(s.speech ?? "").trim() || <i className="tk-muted">{t("Senza battuta: si scrive nella Lavagna")}</i>}</p>
              {s.beat && <span className="flx-beat">{s.beat}</span>}
            </div>

            {/* Frame */}
            <div className="flx-nodo glass" style={{ left: xDi(i), top: RIGA[1], width: NODO_W }}>
              <div className="flx-testa"><span className="flx-tipo">🖼 {t("Frame")}</span>{pill(s, "frame")}</div>
              {s.start_image_url
                /* eslint-disable-next-line @next/next/no-img-element */
                ? <img className="flx-thumb" src={s.start_image_url} alt="" loading="lazy" />
                : <div className="flx-vuoto">{t("Il frame che tiene fermo il personaggio")}</div>}
              <div className="flx-azioni">
                <button className="skl-ghost" disabled={busy !== null || inCorso(s.id, "image")}
                  onClick={() => void azione(`f${s.id}`, { scena_id: s.id, tipo: "immagine" })}>
                  {busy === `f${s.id}` ? "…" : s.start_image_url ? `↻ ${t("Rigenera")}` : `✦ ${t("Genera")}`}
                </button>
              </div>
            </div>

            {/* Clip */}
            <div className="flx-nodo glass" style={{ left: xDi(i), top: RIGA[2], width: NODO_W }}>
              <div className="flx-testa"><span className="flx-tipo">▶ {t("Clip")}</span>{pill(s, "clip")}</div>
              {s.video_url
                ? <video className="flx-thumb" src={s.video_url} poster={s.start_image_url ?? undefined} muted playsInline preload="none"
                    onMouseEnter={(e) => void (e.target as HTMLVideoElement).play().catch(() => {})}
                    onMouseLeave={(e) => { const v = e.target as HTMLVideoElement; v.pause(); v.currentTime = 0; }} />
                : <div className="flx-vuoto">{t("Parte sempre dal frame: prima l'immagine, poi il video")}</div>}
              <div className="flx-azioni">
                <button className="skl-ghost" disabled={busy !== null || inCorso(s.id, "video") || !s.start_image_url}
                  title={!s.start_image_url ? t("Prima il frame: la clip nasce da lì") : undefined}
                  onClick={() => void azione(`v${s.id}`, { scena_id: s.id, tipo: "video" })}>
                  {busy === `v${s.id}` ? "…" : s.video_url ? `↻ ${t("Rigenera")}` : `✦ ${t("Genera")}`}
                </button>
                {s.video_url && (
                  <button className="skl-ghost" disabled={busy !== null}
                    title={t("Labbra rifatte sull'audio nuovo: la recitazione resta")}
                    onClick={() => void azione(`l${s.id}`, { scena_id: s.id, tipo: "lipsync" })}>
                    {busy === `l${s.id}` ? "…" : `💋 ${t("Ridoppia")}`}
                  </button>
                )}
              </div>
            </div>

            {/* Voce */}
            <div className="flx-nodo glass voce" style={{ left: xDi(i), top: RIGA[3], width: NODO_W }}>
              <div className="flx-testa"><span className="flx-tipo">♪ {t("Voce")}</span>{pill(s, "voce")}</div>
              {s.audio_url
                ? <audio className="flx-audio" src={s.audio_url} controls preload="none" />
                : <div className="flx-vuoto piccola">{s.voice_id ? t("Voce scelta, traccia da generare") : t("Voce del progetto")}</div>}
              <div className="flx-azioni">
                <button className="skl-ghost" disabled={busy !== null || !(s.speech ?? "").trim()}
                  onClick={() => void azione(`a${s.id}`, { scena_id: s.id, tipo: "voce" })}>
                  {busy === `a${s.id}` ? "…" : `♪ ${t("Genera la voce")}`}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Il pannello laterale: lo stato del flusso, non una palette finta */}
      <aside className="flx-lato glass">
        <b className="flx-lato-t">⌘ {nome}</b>
        <span className="tk-muted">{formato} · {scene.length} {t("scene")}</span>
        <div className="flx-lato-righe">
          <span>{t("Frame")} <b>{conFrame}/{scene.length}</b></span>
          <span>{t("Clip")} <b>{conClip}/{scene.length}</b></span>
          <span>{t("In corso")} <b>{jobs.length}</b></span>
          {residuo != null && <span>{t("Budget residuo")} <b>{residuo.toFixed(2)} €</b></span>}
        </div>
        <Link className="skl-ghost" href={`/studio/${progettoId}`}>▤ {t("Board e Lavagna")}</Link>
        <Link className="skl-ghost" href={`/studio/${progettoId}/editor`}>✂ {t("Editor di montaggio")}</Link>
      </aside>

      {/* La barra in basso, come su un editor di nodi: esegui, riprendi, centra */}
      <div className="flx-barra glass">
        {msg && <span className="flx-msg">{msg}</span>}
        <button className="sb-all" disabled={busy !== null}
          onClick={() => void azione("run", { azione: "accoda", progetto_id: progettoId }, "/api/studio/coda")}>
          {busy === "run" ? "…" : `▶ ${t("Esegui il flusso")}`}
        </button>
        <button className="skl-ghost" disabled={busy !== null}
          title={t("Dopo una ricarica del fornitore: azzera i rinvii e riparte subito")}
          onClick={() => void azione("ripr", { azione: "riprendi", progetto_id: progettoId }, "/api/studio/coda")}>
          ⟳ {t("Riprendi")}
        </button>
        <button className="skl-ghost" onClick={centra} type="button">◎ {t("Centra")}</button>
        <span className="flx-zoom">{Math.round(vista.k * 100)}%</span>
        {generando && <span className="flx-vivo" title={t("Generazioni in corso: lo stato si aggiorna da solo")} />}
      </div>
    </div>
  );
}
