"use client";

// L'editor di montaggio: si decide qui, si renderizza fuori.
//
// Jarvis non renderizza video — su una funzione serverless sarebbe pagare un
// container per minuti per quello che il computer dell'utente fa gratis. Ma la
// DECISIONE di montaggio (cosa va in scena, in che ordine, tagliato dove, con
// quali scritte) non ha bisogno di un render: ha bisogno di un'anteprima
// onesta e di un documento. L'anteprima è questa pagina; il documento è
// `studio_projects.montaggio`, che il pacchetto Remotion cuoce dentro.
//
// Il clock dell'anteprima è il playhead, non il video: un interval avanza il
// tempo e il <video> viene tenuto in sincrono (risincronizzato se deriva oltre
// un terzo di secondo). Così clip, immagini e card di testo scorrono con lo
// stesso orologio, e lo scrubbing è un'assegnazione sola.
//
// L'AI propone, non applica: la scaletta che torna dal montatore è una BOZZA
// che si guarda qui dentro, e la versione di prima resta a un clic.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  durataSegmento, montaggioDaScene, intervalliParlato, stringiSulParlato,
  type Montaggio, type Overlay, type ScenaPerMontaggio, type Segmento,
} from "@/lib/studio/montaggio";
import { useT } from "@/components/LinguaProvider";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** I sottotitoli stimati: gruppi di tre parole, pesati sulla lunghezza. La
    stessa regola del pacchetto Remotion — l'anteprima non deve mentire. */
function sottotitolo(speech: string, offset: number, durata: number): string | null {
  const parole = (speech ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parole.length || durata <= 0) return null;
  const gruppi: string[][] = [];
  for (let i = 0; i < parole.length; i += 3) gruppi.push(parole.slice(i, i + 3));
  const pesi = gruppi.map((g) => g.join(" ").length);
  const tot = pesi.reduce((a, b) => a + b, 0) || 1;
  let t = 0;
  for (let i = 0; i < gruppi.length; i++) {
    const d = (pesi[i] / tot) * durata;
    if (offset < t + d) return gruppi[i].join(" ");
    t += d;
  }
  return gruppi[gruppi.length - 1].join(" ");
}

export default function StudioEditor({
  progettoId, nome, formato, scene, montaggioIniziale, voceUnica,
}: {
  progettoId: number;
  nome: string;
  formato: string;
  scene: ScenaPerMontaggio[];
  montaggioIniziale: Montaggio | null;
  voceUnica: boolean;
}) {
  const t = useT();
  const perId = useMemo(() => new Map(scene.map((s) => [s.id, s])), [scene]);
  const [mont, setMont] = useState<Montaggio>(montaggioIniziale ?? montaggioDaScene(scene));
  const [sel, setSel] = useState(0);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sporco, setSporco] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [istruzione, setIstruzione] = useState("");
  const [primaAI, setPrimaAI] = useState<Montaggio | null>(null);
  const [notaAI, setNotaAI] = useState<string | null>(null);
  const videoMap = useRef(new Map<string, HTMLVideoElement>());
  const musRef = useRef<HTMLAudioElement>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── La scaletta risolta: ogni segmento con la sua durata e il suo inizio ──
  const scaletta = useMemo(() => {
    let inizio = 0;
    return mont.segmenti.map((seg) => {
      const scena = seg.tipo === "scena" ? perId.get(seg.scena_id) ?? null : null;
      const durata = durataSegmento(seg, scena);
      const r = { seg, scena, durata, inizio };
      inizio += durata;
      return r;
    });
  }, [mont.segmenti, perId]);
  const durataTot = scaletta.reduce((t2, s) => t2 + s.durata, 0);

  /** In quale segmento cade un istante del montaggio, e a che punto dentro. */
  const dove = useCallback((tempo: number) => {
    for (let i = 0; i < scaletta.length; i++) {
      if (tempo < scaletta[i].inizio + scaletta[i].durata) return { i, offset: tempo - scaletta[i].inizio };
    }
    return { i: Math.max(0, scaletta.length - 1), offset: scaletta.at(-1)?.durata ?? 0 };
  }, [scaletta]);

  const corrente = dove(playhead);
  const attivo = scaletta[corrente.i] ?? null;

  const cambia = useCallback((f: (m: Montaggio) => Montaggio) => {
    setMont((m) => f(m)); setSporco(true); setMsg(null);
  }, []);

  // ── Il clock ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!playing) { if (tickRef.current) clearInterval(tickRef.current); tickRef.current = null; return; }
    tickRef.current = setInterval(() => {
      setPlayhead((p) => {
        const n = p + 0.1;
        if (n >= durataTot) { setPlaying(false); return 0; }
        return n;
      });
    }, 100);
    return () => { if (tickRef.current) clearInterval(tickRef.current); tickRef.current = null; };
  }, [playing, durataTot]);

  /** Le clip distinte della scaletta: precaricate tutte, una volta. */
  const videoUrls = useMemo(
    () => [...new Set(scaletta.map((s) => s.scena?.video_url).filter((u): u is string => !!u))],
    [scaletta],
  );
  const attivoUrl = attivo?.seg.tipo === "scena" ? (attivo.scena?.video_url ?? null) : null;

  // I video seguono il clock, non il contrario: l'ATTIVO viene tenuto in
  // sincrono (e risincronizzato se deriva), gli altri restano in pausa già
  // bufferizzati — così il cambio segmento non ricarica niente. La clip del
  // segmento SUCCESSIVO viene pre-posizionata sul suo punto d'attacco: al
  // confine parte dal frame giusto, senza seek visibile.
  useEffect(() => {
    for (const [u, v] of videoMap.current) {
      if (u === attivoUrl && attivo?.seg.tipo === "scena") {
        const atteso = (attivo.seg.da ?? 0) + corrente.offset;
        if (Math.abs(v.currentTime - atteso) > 0.35) v.currentTime = atteso;
        if (playing && v.paused) void v.play().catch(() => null);
        if (!playing && !v.paused) v.pause();
      } else {
        if (!v.paused) v.pause();
      }
    }
    const prossimo = scaletta[corrente.i + 1];
    if (prossimo?.seg.tipo === "scena" && prossimo.scena?.video_url && prossimo.scena.video_url !== attivoUrl) {
      const vp = videoMap.current.get(prossimo.scena.video_url);
      const attacco = prossimo.seg.da ?? 0;
      if (vp && Math.abs(vp.currentTime - attacco) > 0.3) vp.currentTime = attacco;
    }
  }, [playing, playhead, attivo, attivoUrl, corrente.offset, corrente.i, scaletta]);

  // La musica in anteprima segue lo STESSO clock e si abbassa negli STESSI
  // intervalli del render: gli intervalli vengono dalla stessa funzione pura,
  // o l'anteprima mentirebbe sul suono.
  const parlato = useMemo(() => intervalliParlato(mont.segmenti, scene), [mont.segmenti, scene]);
  useEffect(() => {
    const a = musRef.current;
    const mus = mont.musica;
    if (!a || !mus) return;
    const inParlato = parlato.some((iv) => playhead >= iv.da && playhead < iv.a);
    a.volume = Math.min(1, Math.max(0, inParlato ? mus.sotto_parlato : mus.volume));
    const durA = a.duration || 0;
    if (durA > 0) {
      const atteso = playhead % durA;
      if (Math.abs(a.currentTime - atteso) > 0.6) a.currentTime = atteso;
    }
    if (playing && a.paused) void a.play().catch(() => null);
    if (!playing && !a.paused) a.pause();
  }, [playing, playhead, mont.musica, parlato]);

  // ── Le modifiche ──────────────────────────────────────────────────────────
  const aggiornaSeg = (i: number, patch: Partial<Segmento>) =>
    cambia((m) => ({ ...m, segmenti: m.segmenti.map((s, j) => j === i ? ({ ...s, ...patch } as Segmento) : s) }));

  const sposta = (i: number, dir: -1 | 1) => cambia((m) => {
    const s = [...m.segmenti];
    const j = i + dir;
    if (j < 0 || j >= s.length) return m;
    [s[i], s[j]] = [s[j], s[i]];
    setSel(j);
    return { ...m, segmenti: s };
  });

  const rimuovi = (i: number) => cambia((m) => {
    const s = m.segmenti.filter((_, j) => j !== i);
    setSel(Math.max(0, Math.min(sel, s.length - 1)));
    return { ...m, segmenti: s };
  });

  /** Il taglio al playhead: il segmento corrente diventa due, complementari. */
  const tagliaQui = () => {
    const { i, offset } = corrente;
    const s = scaletta[i];
    if (!s || s.seg.tipo !== "scena" || offset < 0.3 || offset > s.durata - 0.3) {
      setMsg(t("Porta il cursore DENTRO una clip (non sul bordo) e ritaglia lì."));
      return;
    }
    const segScena = s.seg;
    const da = segScena.da ?? 0;
    const punto = da + offset;
    cambia((m) => {
      const segs = [...m.segmenti];
      segs.splice(i, 1,
        { ...segScena, a: punto },
        { ...segScena, da: punto },
      );
      return { ...m, segmenti: segs };
    });
    setSel(i + 1);
  };

  const aggiungiTesto = () => cambia((m) => {
    const segs = [...m.segmenti];
    segs.splice(sel + 1, 0, { tipo: "testo", testo: t("Scrivi qui"), durata: 3 });
    setSel(sel + 1);
    return { ...m, segmenti: segs };
  });

  const fuoriScaletta = scene.filter((s) => !mont.segmenti.some((seg) => seg.tipo === "scena" && seg.scena_id === s.id));

  const aggiungiScritta = () => cambia((m) => ({
    ...m,
    overlay: [...m.overlay, { testo: t("La scritta"), da: Math.round(playhead * 10) / 10, a: Math.round((playhead + 3) * 10) / 10, pos: "basso" as const }],
  }));

  const aggiornaOverlay = (i: number, patch: Partial<Overlay>) =>
    cambia((m) => ({ ...m, overlay: m.overlay.map((o, j) => j === i ? { ...o, ...patch } : o) }));

  // ── Server ────────────────────────────────────────────────────────────────
  /**
   * La traccia si carica DRITTA sullo storage con l'URL firmato (le funzioni
   * serverless hanno limiti di body che una canzone supera facilmente) e poi
   * entra nel documento coi due volumi di default: sottofondo 18%, sotto il
   * parlato 7% — si parte da valori che accompagnano, non che coprono.
   */
  async function caricaMusica(file: File) {
    setBusy("musica"); setMsg(null);
    try {
      const firma = await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name, content_type: file.type }),
      }).then((r) => r.json());
      if (!firma.ok) { setMsg(firma.error ?? t("upload non firmato")); return; }
      const put = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": file.type || "audio/mpeg", "x-upsert": "true" }, body: file });
      if (!put.ok) { setMsg(`${t("caricamento fallito")} (HTTP ${put.status})`); return; }
      const pub = await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      }).then((r) => r.json());
      if (!pub.ok) { setMsg(pub.error ?? t("URL non risolto")); return; }
      cambia((m) => ({ ...m, musica: { url: String(pub.url), volume: 0.18, sotto_parlato: 0.07 } }));
    } finally { setBusy(null); }
  }

  /**
   * «Monta da solo»: la proposta del montatore, applicata e salvata, e il
   * render accodato — un gesto solo, per chi non vuole nemmeno aprire i
   * blocchi. Ogni passo dichiara il suo esito: se il piano non include
   * l'autoediting è la rotta a dirlo, non un bottone sparito.
   */
  async function montaDaSolo() {
    setBusy("solo"); setMsg(null);
    try {
      const ai = await fetch("/api/studio/montaggio", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "ai", progetto_id: progettoId, istruzione, montaggio: mont }),
      }).then((r) => r.json());
      if (!ai.ok) { setMsg(ai.error ?? t("il montatore non ha proposto")); return; }
      setPrimaAI(mont); setNotaAI(ai.nota || null);
      const sv = await fetch("/api/studio/montaggio", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "salva", progetto_id: progettoId, montaggio: ai.montaggio }),
      }).then((r) => r.json());
      if (!sv.ok) { setMsg(sv.error ?? t("proposta non salvata")); return; }
      setMont(sv.montaggio); setSporco(false); setPlayhead(0); setSel(0);
      const rd = await fetch("/api/studio/render", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "crea", progetto_id: progettoId }),
      }).then((r) => r.json());
      setMsg(rd.ok
        ? t("Montato, salvato e in coda di render: l'MP4 arriva nella tab Finale. La bozza resta qui — «Torna a com'era» annulla.")
        : `${t("Montato e salvato.")} ${rd.error ?? ""}`);
    } finally { setBusy(null); }
  }

  async function salva() {
    setBusy("salva"); setMsg(null);
    try {
      const j = await fetch("/api/studio/montaggio", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "salva", progetto_id: progettoId, montaggio: mont }),
      }).then((r) => r.json());
      if (!j.ok) { setMsg(j.error ?? "Non salvato"); return; }
      setMont(j.montaggio); setSporco(false);
      setMsg(j.scartati?.length ? `${t("Salvato.")} ${t("Scartato:")} ${j.scartati.join("; ")}` : t("Salvato: il pacchetto di montaggio ora lo incorpora."));
    } finally { setBusy(null); }
  }

  async function montaAI() {
    setBusy("ai"); setMsg(null);
    try {
      const j = await fetch("/api/studio/montaggio", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "ai", progetto_id: progettoId, istruzione, montaggio: mont }),
      }).then((r) => r.json());
      if (!j.ok) { setMsg(j.error ?? "Non riuscito"); return; }
      setPrimaAI(mont);
      setMont(j.montaggio); setSporco(true); setNotaAI(j.nota || null);
      setPlayhead(0); setSel(0);
    } finally { setBusy(null); }
  }

  const overlayAttivi = mont.overlay.filter((o) => playhead >= o.da && playhead < o.a);
  const sott = mont.sottotitoli && attivo?.seg.tipo === "scena"
    ? sottotitolo(attivo.scena?.speech ?? "", corrente.offset, attivo.durata)
    : null;
  const ar = (formato || "9:16").replace(":", " / ");

  return (
    <div className="ve">
      <div className="ve-testa">
        <div>
          <h2>{t("Montaggio")} — {nome}</h2>
          <p className="tk-muted">
            {t("Qui si decide: ordine, tagli, stacchi, card, scritte e musica. Il render lo fa il pacchetto Remotion (o CapCut) col montaggio già dentro.")}
            {voceUnica && ` ${t("Attenzione: c'è la voce unica — riordinare o tagliare le scene la scombina.")}`}
          </p>
        </div>
        <div className="ve-testa-azioni">
          <button className="skl-ghost" type="button" disabled={busy !== null || !sporco} onClick={() => void salva()}>
            {busy === "salva" ? t("Salvo…") : sporco ? `💾 ${t("Salva il montaggio")}` : t("Salvato")}
          </button>
          <Link className="sb-all" href={`/studio/${progettoId}`}>{t("Vai alla consegna")} →</Link>
        </div>
      </div>

      {msg && <p className="fg-msg">{msg}</p>}
      {notaAI && (
        <div className="ve-ai-nota">
          <b>{t("Il montatore AI propone:")}</b> {notaAI}
          {primaAI && (
            <button type="button" className="skl-ghost" onClick={() => { setMont(primaAI); setPrimaAI(null); setNotaAI(null); setSporco(true); }}>
              ↩ {t("Torna a com'era")}
            </button>
          )}
        </div>
      )}

      <div className="ve-corpo">
        {/* ── Il player ─────────────────────────────────────────────────── */}
        <div className="ve-player">
          <div className="ve-schermo" style={{ ["--ar" as string]: ar }}>
            {/* TUTTE le clip stanno montate e precaricate, una sopra l'altra:
                visibile solo quella attiva. Prima c'era UN <video> che
                cambiava src a ogni segmento — e cambiare src è ricaricare:
                schermo nero, buffering, l'anteprima «a blocchi». Ora il
                cambio di segmento è un cambio di opacità: istantaneo. */}
            {videoUrls.map((u) => (
              <video
                key={u}
                ref={(el) => { if (el) videoMap.current.set(u, el); else videoMap.current.delete(u); }}
                src={u} playsInline preload="auto"
                muted={attivoUrl !== u || (attivo?.seg.tipo === "scena" && attivo.seg.muta === true)}
                className="ve-clip"
                style={{ opacity: attivoUrl === u ? 1 : 0, pointerEvents: "none" }}
              />
            ))}
            {attivo?.seg.tipo === "testo" ? (
              <div className="ve-card-testo ve-sopra"><span>{attivo.seg.testo}</span></div>
            ) : !attivo?.scena?.video_url && attivo?.scena?.start_image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="ve-sopra" src={attivo.scena.start_image_url} alt="" />
            ) : !attivo?.scena?.video_url ? (
              <div className="ve-card-testo ve-sopra"><span>{attivo?.scena?.speech ?? t("vuoto")}</span></div>
            ) : null}
            {/* Lo stacco morbido, come nel render: dissolvenza da nero in testa. */}
            {attivo?.seg.tipo === "scena" && attivo.seg.stacco === "morbido" && corrente.offset < 0.27 && (
              <div className="ve-fade" style={{ opacity: Math.max(0, 1 - corrente.offset / 0.27) }} />
            )}
            {overlayAttivi.map((o, i) => (
              <div key={i} className={`ve-scritta ${o.pos}`}>{o.testo}</div>
            ))}
            {sott && <div className="ve-sott">{sott}</div>}
            {mont.musica && <audio ref={musRef} src={mont.musica.url} loop preload="auto" />}
          </div>

          <div className="ve-trasporto">
            <button className="ve-play" type="button" onClick={() => setPlaying((p) => !p)}>
              {playing ? "⏸" : "▶"}
            </button>
            <input type="range" min={0} max={Math.max(0.1, durataTot)} step={0.05} value={Math.min(playhead, durataTot)}
              onChange={(e) => { setPlayhead(Number(e.target.value)); }}
              aria-label={t("Posizione")} />
            <span className="ve-tempo">{mmss(playhead)} / {mmss(durataTot)}</span>
          </div>
          <p className="ve-nota-audio tk-muted">
            {t("L'anteprima suona l'audio nativo delle clip. Voce unica e tracce separate si sentono nel render.")}
          </p>
        </div>

        {/* ── Gli strumenti ─────────────────────────────────────────────── */}
        <div className="ve-strumenti">
          <div className="ve-blocco">
            <div className="ve-blocco-testa">
              <b>{t("Monta con l'AI")}</b>
              <span className="tk-muted">{t("propone: la applichi tu")}</span>
            </div>
            <textarea rows={2} value={istruzione} onChange={(e) => setIstruzione(e.target.value)}
              placeholder={t("es. apri con la scena più forte, asciuga la parte centrale, chiudi con una card coi tre numeri")} />
            <button className="sb-all" type="button" disabled={busy !== null} onClick={() => void montaAI()}>
              {busy === "ai" ? t("Il montatore lavora…") : `✦ ${t("Proponi un montaggio")}`}
            </button>
            <button className="skl-ghost" type="button" disabled={busy !== null} onClick={() => void montaDaSolo()}
              title={t("Proposta AI + salvataggio + render in coda, in un gesto (piani con l'autoediting)")}>
              {busy === "solo" ? t("Monto…") : `⚙ ${t("Monta da solo (MP4)")}`}
            </button>
            <button className="skl-ghost" type="button"
              title={t("Via i buchi: ogni clip finisce dove finisce la battuta, più 0,4s di respiro. Coi tempi veri della voce unica quando ci sono, a stima (2,6 parole/s) altrimenti. Accorcia soltanto, mai allunga.")}
              onClick={() => {
                const r = stringiSulParlato(mont, scene);
                if (r.strette === 0) { setMsg(t("Niente da stringere: le clip finiscono già col parlato.")); return; }
                cambia(() => r.montaggio);
                setMsg(`✂ ${r.strette} ${t("clip strette sul parlato")}${r.su_stima ? ` (${r.su_stima} ${t("a stima: senza voce unica i tempi sono calcolati dalle parole")})` : ""}. ${t("Guarda l'anteprima e salva.")}`);
              }}>
              ⏱ {t("Stringi sul parlato")}
            </button>
          </div>

          {attivo && (
            <div className="ve-blocco">
              <div className="ve-blocco-testa">
                <b>{t("Segmento")} {corrente.i + 1}</b>
                <span className="tk-muted">
                  {attivo.seg.tipo === "testo" ? t("card di testo") : `${t("scena")} ${attivo.scena?.idx ?? "?"} · ${attivo.durata.toFixed(1)}s`}
                </span>
              </div>

              {attivo.seg.tipo === "testo" ? (
                <>
                  <textarea rows={2} value={attivo.seg.testo}
                    onChange={(e) => aggiornaSeg(corrente.i, { testo: e.target.value } as Partial<Segmento>)} />
                  <label className="ve-riga">
                    <span>{t("Secondi a schermo")}</span>
                    <input type="number" min={1} max={30} step={0.5} value={attivo.seg.durata}
                      onChange={(e) => aggiornaSeg(corrente.i, { durata: Number(e.target.value) } as Partial<Segmento>)} />
                  </label>
                </>
              ) : (
                <>
                  {(() => {
                    const seg = attivo.seg;
                    const base = Math.max(1, attivo.scena?.duration_s || 8);
                    const da = seg.da ?? 0;
                    const a = seg.a ?? base;
                    return (
                      <>
                        <label className="ve-riga">
                          <span>{t("Taglia: parte da")} {da.toFixed(1)}s</span>
                          <input type="range" min={0} max={base - 0.3} step={0.1} value={da}
                            onChange={(e) => aggiornaSeg(corrente.i, { da: Number(e.target.value) } as Partial<Segmento>)} />
                        </label>
                        <label className="ve-riga">
                          <span>{t("finisce a")} {a.toFixed(1)}s {a >= base ? `(${t("fine clip")})` : ""}</span>
                          <input type="range" min={0.3} max={base} step={0.1} value={a}
                            onChange={(e) => aggiornaSeg(corrente.i, { a: Number(e.target.value) >= base ? null : Number(e.target.value) } as Partial<Segmento>)} />
                        </label>
                        <label className="ve-check">
                          <input type="checkbox" checked={seg.muta === true}
                            onChange={(e) => aggiornaSeg(corrente.i, { muta: e.target.checked || undefined } as Partial<Segmento>)} />
                          <span>{t("Muta: la clip va senza il suo audio")}</span>
                        </label>
                        <label className="ve-check">
                          <input type="checkbox" checked={seg.stacco === "morbido"}
                            onChange={(e) => aggiornaSeg(corrente.i, { stacco: e.target.checked ? "morbido" : undefined } as Partial<Segmento>)} />
                          <span>{t("Stacco morbido: si entra con una dissolvenza da nero")}</span>
                        </label>
                      </>
                    );
                  })()}
                </>
              )}

              <div className="ve-azioni-seg">
                <button className="skl-ghost" type="button" onClick={() => sposta(corrente.i, -1)} title={t("Sposta prima")}>◀</button>
                <button className="skl-ghost" type="button" onClick={() => sposta(corrente.i, 1)} title={t("Sposta dopo")}>▶</button>
                <button className="skl-ghost" type="button" onClick={tagliaQui}>✂ {t("Taglia qui")}</button>
                <button className="skl-ghost" type="button" title={t("Una copia identica, subito dopo: la base per un B-roll ripetuto o un eco")}
                  onClick={() => cambia((m) => {
                    const segs = [...m.segmenti];
                    segs.splice(corrente.i + 1, 0, JSON.parse(JSON.stringify(segs[corrente.i])) as Segmento);
                    return { ...m, segmenti: segs };
                  })}>⧉ {t("Duplica")}</button>
                <button className="skl-ghost fg-del" type="button" onClick={() => rimuovi(corrente.i)}>✕ {t("Togli")}</button>
              </div>
            </div>
          )}

          <div className="ve-blocco">
            <div className="ve-blocco-testa">
              <b>{t("Scritte sopra il video")}</b>
              <button className="skl-ghost" type="button" onClick={aggiungiScritta}>＋ {t("al punto corrente")}</button>
            </div>
            {mont.overlay.length === 0 && <p className="tk-muted" style={{ fontSize: 12 }}>{t("Nessuna. Brevi, mai due insieme: sono il livello che in CapCut faresti a mano.")}</p>}
            {mont.overlay.map((o, i) => (
              <div className="ve-ov" key={i}>
                <input value={o.testo} onChange={(e) => aggiornaOverlay(i, { testo: e.target.value })} />
                <input type="number" min={0} step={0.1} value={o.da} title={t("da (s)")}
                  onChange={(e) => aggiornaOverlay(i, { da: Number(e.target.value) })} />
                <input type="number" min={0} step={0.1} value={o.a} title={t("a (s)")}
                  onChange={(e) => aggiornaOverlay(i, { a: Number(e.target.value) })} />
                <select value={o.pos} onChange={(e) => aggiornaOverlay(i, { pos: e.target.value as Overlay["pos"] })}>
                  <option value="alto">{t("alto")}</option>
                  <option value="centro">{t("centro")}</option>
                  <option value="basso">{t("basso")}</option>
                </select>
                <button type="button" className="fg-del skl-ghost" onClick={() => cambia((m) => ({ ...m, overlay: m.overlay.filter((_, j) => j !== i) }))}>✕</button>
              </div>
            ))}
            <label className="ve-check" style={{ marginTop: 6 }}>
              <input type="checkbox" checked={mont.sottotitoli}
                onChange={(e) => cambia((m) => ({ ...m, sottotitoli: e.target.checked }))} />
              <span>{t("Sottotitoli automatici dalle battute")}</span>
            </label>
          </div>

          {/* ── La musica ─────────────────────────────────────────────────── */}
          <div className="ve-blocco">
            <div className="ve-blocco-testa">
              <b>{t("Musica di sottofondo")}</b>
              <span className="tk-muted">{t("la TUA traccia: qui non c'è un catalogo, una musica senza licenza è un reclamo")}</span>
            </div>
            {mont.musica ? (
              <>
                <p className="tk-muted" style={{ fontSize: 12, wordBreak: "break-all" }}>♪ {mont.musica.url.split("/").pop()}</p>
                <label className="ve-riga">
                  <span>{t("Volume")} {(mont.musica.volume * 100).toFixed(0)}%</span>
                  <input type="range" min={0.02} max={1} step={0.02} value={mont.musica.volume}
                    onChange={(e) => cambia((m) => ({ ...m, musica: m.musica ? { ...m.musica, volume: Number(e.target.value) } : m.musica }))} />
                </label>
                <label className="ve-riga">
                  <span>{t("Sotto il parlato")} {(mont.musica.sotto_parlato * 100).toFixed(0)}%</span>
                  <input type="range" min={0} max={1} step={0.02} value={mont.musica.sotto_parlato}
                    onChange={(e) => cambia((m) => ({ ...m, musica: m.musica ? { ...m.musica, sotto_parlato: Number(e.target.value) } : m.musica }))} />
                </label>
                <p className="tk-muted" style={{ fontSize: 12 }}>{t("Dove qualcuno parla la musica scende da sola al secondo volume: un sottofondo accompagna, non compete.")}</p>
                <button className="skl-ghost fg-del" type="button"
                  onClick={() => cambia((m) => ({ ...m, musica: null }))}>✕ {t("Togli la musica")}</button>
              </>
            ) : (
              <label className="skl-ghost ve-musica-carica">
                {busy === "musica" ? t("Carico…") : `＋ ${t("Carica la traccia (mp3/wav)")}`}
                <input type="file" accept="audio/*" style={{ display: "none" }}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void caricaMusica(f); e.target.value = ""; }} />
              </label>
            )}
          </div>
        </div>
      </div>

      {/* ── La timeline ───────────────────────────────────────────────────── */}
      <div className="ve-timeline" role="list" aria-label={t("Scaletta")}>
        {scaletta.map((s, i) => (
          <button
            key={i} role="listitem" type="button"
            className={`ve-tl-seg ${i === corrente.i ? "ora" : ""} ${i === sel ? "sel" : ""} ${s.seg.tipo}`}
            style={{ flexGrow: s.durata, minWidth: 52 }}
            title={s.seg.tipo === "testo" ? s.seg.testo : `${t("scena")} ${s.scena?.idx} · ${s.durata.toFixed(1)}s`}
            onClick={() => { setSel(i); setPlayhead(s.inizio + 0.01); }}
          >
            {s.seg.tipo === "testo" ? (
              <span className="ve-tl-testo">T</span>
            ) : s.scena?.start_image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.scena.start_image_url} alt="" loading="lazy" />
            ) : (
              <span className="ve-tl-testo">{s.scena?.idx ?? "?"}</span>
            )}
            <em>{s.durata.toFixed(1)}s{s.seg.tipo === "scena" && ((s.seg.da ?? 0) > 0 || s.seg.a != null) ? " ✂" : ""}</em>
          </button>
        ))}
        <div className="ve-tl-aggiungi">
          <button className="skl-ghost" type="button" onClick={aggiungiTesto}>＋ {t("card di testo")}</button>
          {fuoriScaletta.length > 0 && (
            <select value="" onChange={(e) => {
              const id = Number(e.target.value);
              if (!id) return;
              cambia((m) => {
                const segs = [...m.segmenti];
                segs.splice(sel + 1, 0, { tipo: "scena", scena_id: id });
                return { ...m, segmenti: segs };
              });
            }} aria-label={t("Riporta una scena tolta")}>
              <option value="">＋ {t("scena tolta…")}</option>
              {fuoriScaletta.map((s) => <option key={s.id} value={s.id}>{s.idx} · {(s.speech ?? "").slice(0, 34)}</option>)}
            </select>
          )}
        </div>
      </div>
    </div>
  );
}
