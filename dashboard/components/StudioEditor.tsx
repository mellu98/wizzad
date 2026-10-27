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
  durataSegmento, montaggioDaScene, intervalliParlato, stringiSulParlato, diagnosiMontaggio, riportaDentro, coperturePossibili, dividiSegmento,
  sorgenteVoce, nativoMuto, voceDa, sottotitoliDaParole, rigaAl, alternaZoom, ZOOM_MAX, ZOOM_STACCO, type ParolaTempo,
  FONT_SOTTOTITOLI, fontStack, stileSfondo, SFONDO_DEFAULT,
  type Montaggio, type Overlay, type ScenaPerMontaggio, type Segmento,
} from "@/lib/studio/montaggio";
import { applicaStrette, type Pezzo } from "@/lib/studio/silenzi";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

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

// ── La timeline in stile tavolo di montaggio ────────────────────────────────
// Scala fissa (px per secondo) e scroll orizzontale: come CapCut, la durata
// SI VEDE — una clip lunga è lunga. Filmstrip di fotogrammi veri catturati
// dalla clip, forma d'onda decodificata dall'audio, maniglie ai bordi per
// tagliare o riallungare. Le catture e le onde si calcolano una volta per URL
// e restano in cache di modulo: riaprire l'editor non rifà il lavoro.

const PX_SEC = 46;

const cacheStrip = new Map<string, string[]>();
const cacheOnda = new Map<string, { picchi: number[]; durata: number }>();

/** I fotogrammi della clip, catturati da un video fuori schermo. */
function Filmstrip({ url, poster, da, durata, larghezza }: {
  url: string; poster: string | null; da: number; durata: number; larghezza: number;
}) {
  const [frames, setFrames] = useState<string[] | null>(cacheStrip.get(url) ?? null);
  useEffect(() => {
    if (cacheStrip.has(url)) { setFrames(cacheStrip.get(url)!); return; }
    let vivo = true;
    const v = document.createElement("video");
    v.crossOrigin = "anonymous"; v.preload = "auto"; v.muted = true; v.src = url;
    const cattura = async () => {
      try {
        await new Promise<void>((res, rej) => {
          v.addEventListener("loadedmetadata", () => res(), { once: true });
          v.addEventListener("error", () => rej(new Error("video")), { once: true });
        });
        const n = 6;
        const out: string[] = [];
        const c = document.createElement("canvas");
        c.width = 90; c.height = 160;
        const g = c.getContext("2d");
        for (let i = 0; i < n; i++) {
          const t = ((i + 0.5) / n) * (v.duration || durata);
          await new Promise<void>((res) => { v.addEventListener("seeked", () => res(), { once: true }); v.currentTime = t; });
          g?.drawImage(v, 0, 0, c.width, c.height);
          out.push(c.toDataURL("image/jpeg", 0.5));
        }
        cacheStrip.set(url, out);
        if (vivo) setFrames(out);
      } catch { /* resta il poster: meglio di un buco */ }
    };
    void cattura();
    return () => { vivo = false; v.src = ""; };
  }, [url, durata]);

  const lista = frames ?? (poster ? [poster] : []);
  return (
    <div className="tl-strip" style={{ width: larghezza }}>
      {Array.from({ length: Math.max(1, Math.ceil(larghezza / 46)) }, (_, i) => {
        const src = lista.length ? lista[Math.floor((i / Math.max(1, Math.ceil(larghezza / 46))) * lista.length)] : null;
        // eslint-disable-next-line @next/next/no-img-element
        return src ? <img key={i} src={src} alt="" draggable={false} /> : <span key={i} />;
      })}
      <span className="tl-strip-tempo">{durata.toFixed(1)}s{da > 0 ? ` · da ${da.toFixed(1)}` : ""}</span>
    </div>
  );
}

/** La forma d'onda dell'audio della clip, decodificata una volta per URL. */
function Onda({ url, da, durata, larghezza, muta }: {
  url: string; da: number; durata: number; larghezza: number; muta: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [pronta, setPronta] = useState(cacheOnda.has(url));
  useEffect(() => {
    if (cacheOnda.has(url)) { setPronta(true); return; }
    let vivo = true;
    void (async () => {
      try {
        const buf = await fetch(url).then((r) => r.arrayBuffer());
        const ac = new AudioContext();
        const audio = await ac.decodeAudioData(buf);
        void ac.close();
        const dati = audio.getChannelData(0);
        const n = Math.max(60, Math.round(audio.duration * 14));
        const passo = Math.floor(dati.length / n);
        const picchi: number[] = [];
        for (let i = 0; i < n; i++) {
          let m = 0;
          for (let j = i * passo; j < (i + 1) * passo; j += 32) m = Math.max(m, Math.abs(dati[j] ?? 0));
          picchi.push(m);
        }
        // NIENTE normalizzazione per clip: il guadagno è fisso, così il
        // silenzio è piatto e il parlato è pieno IN OGNI clip — normalizzare
        // sul massimo della singola clip gonfiava il rumore delle clip
        // quiete e i buchi sparivano.
        cacheOnda.set(url, { picchi, durata: audio.duration });
        if (vivo) setPronta(true);
      } catch { /* niente onda: la traccia resta una barra */ }
    })();
    return () => { vivo = false; };
  }, [url]);
  useEffect(() => {
    const c = ref.current;
    const onda = cacheOnda.get(url);
    if (!c || !onda) return;
    const picchi = onda.picchi;
    c.width = Math.max(10, Math.round(larghezza * 2)); c.height = 56;
    const g = c.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = muta ? "rgba(148,163,184,0.35)" : "#7ea4f0";
    // La finestra dell'onda segue il TAGLIO: si disegna il pezzo che si sente.
    const durTot = onda.durata;
    const i0 = Math.floor((da / Math.max(0.1, durTot)) * picchi.length);
    const i1 = Math.min(picchi.length, Math.ceil(((da + durata) / Math.max(0.1, durTot)) * picchi.length));
    const vis = picchi.slice(i0, Math.max(i0 + 1, i1));
    const w = c.width / vis.length;
    vis.forEach((p, i) => {
      // Guadagno fisso con compressione morbida: il parlato riempie, il
      // silenzio resta UNA linea — il buco si vede netto, come in un editor.
      const v = p < 0.02 ? 0 : Math.min(1, Math.pow(p * 3.2, 0.8));
      const h = Math.max(1, v * (c.height - 6));
      g.fillRect(i * w + 1, (c.height - h) / 2, Math.max(1, w - 2), h);
    });
  }, [url, larghezza, pronta, muta, da, durata]);
  return <canvas ref={ref} className="tl-onda-canvas" style={{ width: larghezza }} />;
}

export default function StudioEditor({
  progettoId, nome, formato, scene, montaggioIniziale, voceUnica, voceUrl = null, parole = {}, senzaClip = false,
}: {
  progettoId: number;
  nome: string;
  formato: string;
  scene: ScenaPerMontaggio[];
  montaggioIniziale: Montaggio | null;
  voceUnica: boolean;
  /** la presa unica: in anteprima suona come nel render, dall'inizio sotto tutto */
  voceUrl?: string | null;
  /** le parole coi loro tempi veri, per file della voce: sottotitoli esatti */
  parole?: Record<string, ParolaTempo[]>;
  /** nessuna scena ha una clip: si monta lo stesso, ma va detto adesso */
  senzaClip?: boolean;
}) {
  const t = useT();
  const perId = useMemo(() => new Map(scene.map((s) => [s.id, s])), [scene]);
  const [mont, setMont] = useState<Montaggio>(montaggioIniziale ?? montaggioDaScene(scene));
  /** Dove portare il cursore dopo una modifica: la scaletta nuova si conosce
   *  solo al giro dopo, e il cursore deve cadere sul segmento giusto di QUELLA. */
  const [vaiA, setVaiA] = useState<number | null>(null);
  /** Le parole coi tempi: quelle caricate con la pagina più quelle appena
   *  lette da «Togli i buchi» — i sottotitoli diventano esatti subito. */
  const [paroleVive, setParoleVive] = useState<Record<string, ParolaTempo[]>>(parole);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sporco, setSporco] = useState(false);
  /** Il pannello dei rilievi: chiuso finché non lo apri, aperto finché serve. */
  const [apriDiagnosi, setApriDiagnosi] = useState(false);
  /** Se l'ho già aperto da solo una volta, non lo riapro: l'utente l'ha
   *  chiuso, e riaprirlo sarebbe insistere invece che avvisare. */
  const avvisato = useRef(false);
  /** Le versioni messe da parte: si caricano quando apri il pannello, non
   *  prima — sono una scelta rara, e caricarle sempre è una query per niente. */
  type Versione = { id: number; nome: string; segmenti: number; durata_s: number | null; creato_il: string };
  const [versioni, setVersioni] = useState<Versione[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [istruzione, setIstruzione] = useState("");
  const [primaAI, setPrimaAI] = useState<Montaggio | null>(null);
  const [guide, setGuide] = useState<{ v: boolean; h: boolean } | null>(null);
  const [suSegmento, setSuSegmento] = useState(false);
  const [notaAI, setNotaAI] = useState<string | null>(null);
  const videoMap = useRef(new Map<string, HTMLVideoElement>());
  const musRef = useRef<HTMLAudioElement>(null);
  const voRef = useRef<HTMLAudioElement>(null);
  const copRef = useRef<HTMLVideoElement>(null);
  const audioMap = useRef(new Map<string, HTMLAudioElement>());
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

  /**
   * Cosa non torna in questo montaggio — per un'AD, non per il render.
   *
   * Un montaggio può essere formalmente valido e sbagliato lo stesso: durare
   * due minuti, aprirsi su una clip muta, avere una scritta che comincia dopo
   * la fine del video. Niente di tutto ciò rompe il render: si scopre
   * guardando l'MP4, cioè dopo aver pagato le clip e aspettato il montaggio.
   * Qui non si corregge niente — il montaggio è una scelta di chi monta — ma
   * tacere su una scritta che non comparirà mai non è rispetto: è omissione.
   */
  const diagnosi = useMemo(() => diagnosiMontaggio(mont, scene), [mont, scene]);

  // Un rilievo che BLOCCA — il montaggio vuoto, una scritta che comincia dopo
  // la fine del video — apre il pannello da solo, la prima volta. Un badge con
  // un numero si impara a non guardare; questo è il caso in cui l'ad esce
  // sbagliata, e scoprirlo dall'MP4 costa il render e le clip.
  useEffect(() => {
    if (avvisato.current) return;
    if (diagnosi.rilievi.some((r) => r.gravita === "blocca")) {
      avvisato.current = true;
      setApriDiagnosi(true);
    }
  }, [diagnosi]);

  /** In quale segmento cade un istante del montaggio, e a che punto dentro. */
  const dove = useCallback((tempo: number) => {
    for (let i = 0; i < scaletta.length; i++) {
      if (tempo < scaletta[i].inizio + scaletta[i].durata) return { i, offset: tempo - scaletta[i].inizio };
    }
    return { i: Math.max(0, scaletta.length - 1), offset: scaletta.at(-1)?.durata ?? 0 };
  }, [scaletta]);

  const corrente = dove(playhead);
  const attivo = scaletta[corrente.i] ?? null;
  // Il segmento SCELTO è quello sotto il cursore, sempre. Erano due cose
  // diverse: ⌫ buttava quello cliccato per ultimo mentre il pannello mostrava
  // quello su cui stava il cursore — cercando nella timeline col righello si
  // cancellava un altro pezzo.
  const sel = corrente.i;
  const setSel = setVaiA;
  useEffect(() => {
    if (vaiA == null) return;
    const s2 = scaletta[Math.max(0, Math.min(vaiA, scaletta.length - 1))];
    if (s2) setPlayhead(s2.inizio + 0.01);
    setVaiA(null);
  }, [vaiA, scaletta]);

  /** I sottotitoli di ogni segmento: dalle parole VERE quando ci sono (esatti),
   *  a stima altrimenti — come nel pacchetto di render. */
  const righeSott = useMemo(() => scaletta.map((s2) => {
    if (s2.seg.tipo !== "scena") return null;
    const voce = sorgenteVoce(s2.scena);
    const p = voce ? paroleVive[voce] : null;
    if (!p?.length) return null;
    const da = voceDa(s2.seg);
    return sottotitoliDaParole(p, da, da + s2.durata);
  }), [scaletta, paroleVive]);

  // ── La cronologia ─────────────────────────────────────────────────────
  //
  // Un editor di montaggio senza «annulla» è un editor in cui ogni
  // trascinamento sbagliato è definitivo: l'unico modo di tornare indietro
  // era ricaricare la pagina, cioè buttare anche tutto il resto. Da lì in
  // poi si smette di provare, e un montaggio che non si prova è il primo
  // che viene in mente.
  //
  // Un gesto = un passo. Trascinare una maniglia chiama `cambia` a ogni
  // pixel: senza raggruppare, un solo taglio riempirebbe la cronologia di
  // duecento passi e «annulla» tornerebbe indietro di un pixel per volta.
  // Si raggruppa per ETICHETTA e per tempo — mezzo secondo di pausa chiude
  // il gesto, che è il momento in cui una persona stacca il dito.
  const montRef = useRef<Montaggio>(mont);
  const storia = useRef<{ passato: Montaggio[]; futuro: Montaggio[]; quando: number; cosa: string }>(
    { passato: [], futuro: [], quando: 0, cosa: "" },
  );
  const [profondita, setProfondita] = useState({ indietro: 0, avanti: 0 });
  const cambia = useCallback((f: (m: Montaggio) => Montaggio, cosa = "") => {
    const prima = montRef.current;
    const st = storia.current;
    const ora = Date.now();
    const stessoGesto = cosa !== "" && cosa === st.cosa && ora - st.quando < 500;
    if (!stessoGesto) {
      st.passato.push(prima);
      // Sessanta passi indietro sono più di quanti se ne ricordino: oltre,
      // è memoria tenuta per niente.
      if (st.passato.length > 60) st.passato.shift();
      st.futuro = [];
    }
    st.quando = ora; st.cosa = cosa;
    const dopo = f(prima);
    montRef.current = dopo;
    setMont(dopo); setSporco(true); setMsg(null);
    setProfondita({ indietro: st.passato.length, avanti: st.futuro.length });
  }, []);

  /** Torna al passo prima. Il presente finisce nel futuro: rifare è tornare. */
  const annulla = useCallback(() => {
    const st = storia.current;
    const prima = st.passato.pop();
    if (!prima) return;
    st.futuro.push(montRef.current);
    st.cosa = ""; // il gesto è chiuso: il prossimo cambio è un passo nuovo
    montRef.current = prima;
    setMont(prima); setSporco(true); setMsg(null);
    setProfondita({ indietro: st.passato.length, avanti: st.futuro.length });
  }, []);

  const rifai = useCallback(() => {
    const st = storia.current;
    const dopo = st.futuro.pop();
    if (!dopo) return;
    st.passato.push(montRef.current);
    st.cosa = "";
    montRef.current = dopo;
    setMont(dopo); setSporco(true); setMsg(null);
    setProfondita({ indietro: st.passato.length, avanti: st.futuro.length });
  }, []);

  /** Quando il montaggio arriva da fuori — salvataggio, AI, versione — la
   *  cronologia non si azzera: annullare deve poter riportare a prima anche
   *  di quello. Si allinea solo lo specchio. */
  const metti = useCallback((m: Montaggio, ricomincia = false) => {
    const st = storia.current;
    if (!ricomincia) { st.passato.push(montRef.current); st.futuro = []; st.cosa = ""; }
    else { st.passato = []; st.futuro = []; st.cosa = ""; }
    montRef.current = m;
    setMont(m);
    setProfondita({ indietro: st.passato.length, avanti: st.futuro.length });
  }, []);

  // ── Il clock ──────────────────────────────────────────────────────────────
  //
  // Il tempo passa quanto è passato davvero: `requestAnimationFrame` con la
  // differenza vera fra due fotogrammi.
  //
  // Prima era un `setInterval` da 100 ms che aggiungeva 0,1 s a ogni giro, e
  // sono due cose diverse: un intervallo in un browser occupato arriva in
  // ritardo, il playhead avanzava lo stesso di un decimo, e l'anteprima
  // andava PIÙ LENTA del video. Il video veniva risincronizzato di continuo —
  // ed è quello che si vedeva come scatto. Un'anteprima che scorre a un
  // tempo suo mente proprio sulla cosa che deve dire: quanto dura.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let ultimo = performance.now();
    const passo = (ora: number) => {
      const dt = Math.min(0.25, (ora - ultimo) / 1000); // una scheda tornata in primo piano non salta mezzo minuto
      ultimo = ora;
      setPlayhead((p) => {
        const n = p + dt;
        if (n >= durataTot) { setPlaying(false); return durataTot; }
        return n;
      });
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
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

  // La voce separata della scena attiva segue il clock dal punto di taglio,
  // come nel render (`startFrom` = inizio del pezzo): un frammento dopo un
  // taglio non ricomincia la battuta da capo.
  const voceUrls = useMemo(
    () => [...new Set(scene.map((s2) => s2.audio_url).filter((u): u is string => !!u))],
    [scene],
  );
  const voceAttiva = attivo?.seg.tipo === "scena" && !voceUnica ? (attivo.scena?.audio_url ?? null) : null;
  useEffect(() => {
    for (const [u, a] of audioMap.current) {
      if (u === voceAttiva && attivo?.seg.tipo === "scena") {
        const atteso = voceDa(attivo.seg) + corrente.offset;
        const dur = a.duration || Infinity;
        if (atteso >= dur) { if (!a.paused) a.pause(); continue; }
        if (Math.abs(a.currentTime - atteso) > 0.3) a.currentTime = atteso;
        if (playing && a.paused) void a.play().catch(() => null);
        if (!playing && !a.paused) a.pause();
      } else if (!a.paused) a.pause();
    }
    // La voce unica: dall'inizio, sotto tutto, come nel render.
    const vo = voRef.current;
    if (vo) {
      if (Math.abs(vo.currentTime - playhead) > 0.3) vo.currentTime = Math.min(playhead, vo.duration || playhead);
      if (playing && vo.paused) void vo.play().catch(() => null);
      if (!playing && !vo.paused) vo.pause();
    }
    // La copertura: dal suo punto di taglio più quanto è passato del pezzo.
    const cv = copRef.current;
    if (cv && attivo?.seg.tipo === "scena" && attivo.seg.copertura) {
      const atteso = (attivo.seg.copertura.da ?? 0) + corrente.offset;
      if (Math.abs(cv.currentTime - atteso) > 0.35) cv.currentTime = atteso;
      if (playing && cv.paused) void cv.play().catch(() => null);
      if (!playing && !cv.paused) cv.pause();
    }
  }, [playing, playhead, attivo, corrente.offset, voceAttiva]);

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

  // I tasti di un editor vero: le stesse dita di CapCut e di Premiere, così
  // chi ne ha usato uno non deve impararne un altro.
  //
  //   spazio      parte e ferma        ← →        avanti e indietro di 0,1 s
  //   B           taglia al cursore    ⇧← ⇧→      di un secondo
  //   ↑ ↓         segmento prima/dopo  ⌫          butta il segmento scelto
  //   ⌘Z ⇧⌘Z      annulla e rifai      ⌘S         salva
  //   inizio/fine capo e coda
  //
  // Mai dentro un campo di testo: lì lo spazio è uno spazio e ⌫ cancella una
  // lettera.
  useEffect(() => {
    const giu = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      const cmd = e.metaKey || e.ctrlKey;

      if (cmd && (e.key === "z" || e.key === "Z")) {
        e.preventDefault();
        if (e.shiftKey) rifai(); else annulla();
        return;
      }
      if (cmd && (e.key === "s" || e.key === "S")) { e.preventDefault(); void salva(); return; }
      if (cmd) return; // le altre scorciatoie del browser restano sue

      if (e.code === "Space") {
        e.preventDefault();
        // Premere play in coda riparte da capo: fermarsi alla fine e non
        // ripartire più è il modo in cui un'anteprima sembra rotta.
        setPlayhead((p) => (p >= durataTot - 0.05 ? 0 : p));
        setPlaying((p) => !p);
        return;
      }
      if (e.key === "b" || e.key === "B") { e.preventDefault(); tagliaQui(); return; }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const passo = e.shiftKey ? 1 : 0.1;
        const verso = e.key === "ArrowLeft" ? -1 : 1;
        setPlayhead((p) => Math.max(0, Math.min(durataTot, p + passo * verso)));
        return;
      }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const j = corrente.i + (e.key === "ArrowUp" ? -1 : 1);
        const s2 = scaletta[j];
        if (s2) { setSel(j); setPlayhead(s2.inizio + 0.01); }
        return;
      }
      if (e.key === "Home") { e.preventDefault(); setPlayhead(0); return; }
      if (e.key === "End") { e.preventDefault(); setPlayhead(Math.max(0, durataTot - 0.05)); return; }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        if (mont.segmenti.length > 1) rimuovi(sel);
        else setMsg(t("È l'ultimo segmento: un montaggio vuoto non si può renderizzare."));
      }
    };
    window.addEventListener("keydown", giu);
    return () => window.removeEventListener("keydown", giu);
  });

  // ── Non si esce da qui perdendo il lavoro ────────────────────────────────
  //
  // Il montaggio vive nel browser finché non si salva. Chiudere la scheda con
  // modifiche aperte buttava mezz'ora di lavoro senza una domanda — e il
  // gesto che lo fa (⌘W, una scheda chiusa per sbaglio) è proprio quello che
  // si fa senza pensarci.
  useEffect(() => {
    if (!sporco) return;
    const chiedi = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", chiedi);
    return () => window.removeEventListener("beforeunload", chiedi);
  }, [sporco]);

  /** Il seek col trascinamento: preme, trascina, il playhead segue il dito. */
  function trascinaSeek(e: React.PointerEvent<HTMLElement>, riferimento?: HTMLElement | null) {
    const base = (riferimento ?? e.currentTarget).getBoundingClientRect();
    const posiziona = (clientX: number) =>
      setPlayhead(Math.max(0, Math.min(durataTot, (clientX - base.left) / PX_SEC)));
    posiziona(e.clientX);
    const muovi = (ev: PointerEvent) => posiziona(ev.clientX);
    const su = () => { window.removeEventListener("pointermove", muovi); window.removeEventListener("pointerup", su); };
    window.addEventListener("pointermove", muovi); window.addEventListener("pointerup", su);
  }

  // ── Le modifiche ──────────────────────────────────────────────────────────
  const aggiornaSeg = (i: number, patch: Partial<Segmento>, gesto = "") =>
    cambia((m) => ({ ...m, segmenti: m.segmenti.map((s, j) => j === i ? ({ ...s, ...patch } as Segmento) : s) }), gesto);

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
    const punto = (segScena.da ?? 0) + offset;
    cambia((m) => {
      const segs = [...m.segmenti];
      // Parole e copertura si dividono, non si copiano: due metà identiche
      // sottotitolerebbero la battuta intera due volte.
      segs.splice(i, 1, ...dividiSegmento(segScena, punto, s.scena ?? null));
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

  const aggiornaOverlay = (i: number, patch: Partial<Overlay>, gesto = "") =>
    cambia((m) => ({ ...m, overlay: m.overlay.map((o, j) => j === i ? { ...o, ...patch } : o) }), gesto);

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
      const firma = await post("/api/studio/upload", { azione: "firma", nome: file.name, content_type: file.type });
      if (!firma.ok) { setMsg(firma.error ?? t("upload non firmato")); return; }
      let put: Response;
      try {
        put = await fetch(String(firma.url), { method: "PUT", headers: { "Content-Type": file.type || "audio/mpeg", "x-upsert": "true" }, body: file });
      } catch (e) {
        setMsg(`${t("caricamento fallito")}: ${e instanceof Error ? e.message : String(e)}`); return;
      }
      if (!put.ok) { setMsg(`${t("caricamento fallito")} (HTTP ${put.status})`); return; }
      const pub = await post("/api/studio/upload", { azione: "url_pubblico", path: firma.path });
      if (!pub.ok) { setMsg(pub.error ?? t("URL non risolto")); return; }
      cambia((m) => ({ ...m, musica: { url: String(pub.url), volume: 0.18, sotto_parlato: 0.07 } }));
    } finally { setBusy(null); }
  }

  /**
   * «Monta da solo»: la catena intera, in un gesto, e ogni passo dichiara il
   * suo esito.
   *
   *  1. **via i buchi di voce** (parola per parola, dai tempi veri) — non con
   *     la voce unica, che si sfaserebbe;
   *  2. **il montatore AI** sistema struttura, coperture e scritte partendo
   *     dal montaggio già stretto. Se il piano non ha l'autoediting o Claude
   *     non risponde, si va avanti con quello che c'è: il passo 1 da solo è
   *     già un montaggio migliore di quello di partenza;
   *  3. **sottotitoli accesi** (il feed gira senza audio), **salvataggio**
   *     riletto e **render in coda**.
   *
   * «Torna a com'era» riporta a prima del gesto.
   */
  async function montaDaSolo() {
    setBusy("solo"); setMsg(null);
    const partenza = mont;
    const passi: string[] = [];
    try {
      let lavoro = mont;
      if (!voceUnica) {
        const b = await post("/api/studio/montaggio", { azione: "buchi", progetto_id: progettoId, montaggio: lavoro });
        const pezzi = (b.pezzi ?? {}) as Record<number, Pezzo[]>;
        if (b.parole) setParoleVive((v) => ({ ...v, ...(b.parole as Record<string, ParolaTempo[]>) }));
        if (b.ok && Object.keys(pezzi).length) {
          lavoro = applicaStrette(lavoro, pezzi, scene).montaggio;
          const z = alternaZoom(lavoro.segmenti);
          lavoro = { ...lavoro, segmenti: z.segmenti };
          passi.push(`✂ ${Number(b.tolti ?? 0)}s ${t("di silenzio tolti")}${z.cambiati ? ` · ${z.cambiati} ${t("tagli nascosti con l'avvicinamento")}` : ""}`);
        } else if (b.ok) passi.push(t("parlato già stretto"));
        else passi.push(`${t("buchi non letti")} (${b.error ?? "?"})`);
      }
      const ai = await post("/api/studio/montaggio", { azione: "ai", progetto_id: progettoId, istruzione: istruzioneMirata(), montaggio: lavoro });
      if (ai.ok) {
        lavoro = ai.montaggio as Montaggio;
        setNotaAI((ai.nota as string) || null);
        passi.push(`✦ ${t("struttura dal montatore AI")}`);
      } else passi.push(`${t("montatore AI saltato")}: ${ai.error ?? "?"}`);
      if (!lavoro.sottotitoli) { lavoro = { ...lavoro, sottotitoli: true }; passi.push(t("sottotitoli accesi")); }

      const sv = await post("/api/studio/montaggio", { azione: "salva", progetto_id: progettoId, montaggio: lavoro });
      if (!sv.ok) { setMsg(`${passi.join(" · ")} — ${t("non salvato")}: ${sv.error ?? ""}`); return; }
      setPrimaAI(partenza);
      metti(sv.montaggio as Montaggio); setSporco(false); setPlayhead(0); setSel(0);
      passi.push(t("salvato"));
      const rd = await post("/api/studio/render", { azione: "crea", progetto_id: progettoId });
      passi.push(rd.ok ? t("in coda di render: l'MP4 arriva nella tab Finale") : `${t("render non accodato")}: ${rd.error ?? ""}`);
      setMsg(`${passi.join(" · ")}. ${t("«Torna a com'era» annulla tutto il gesto.")}`);
    } finally { setBusy(null); }
  }

  /**
   * Una POST alla rotta: la stessa porta per tutte le azioni, e l'unica.
   *
   * Ogni chiamata qui dentro passava da un `fetch().then(leggiJson)` nudo.
   * Con la linea che cade, o con un 500 che risponde una pagina HTML invece
   * di JSON, quella catena RIGETTA: il `finally` spegne il bottone e non
   * compare nessun messaggio. Da fuori il gesto sembra non essere mai
   * partito — che è il modo peggiore di fallire, perché si riprova identico.
   * Qui un errore torna sempre come `{ ok: false, error }` leggibile.
   */
  async function post(url: string, corpo: Record<string, unknown>) {
    try {
      const r = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      const testo = await r.text();
      try {
        return JSON.parse(testo) as { ok?: boolean; error?: string; [k: string]: unknown };
      } catch {
        // Non è JSON: quasi sempre la pagina di errore del server. Lo stato
        // dice più della prima riga di HTML.
        return { ok: false, error: `${t("il server ha risposto")} HTTP ${r.status}` };
      }
    } catch (e) {
      return { ok: false, error: `${t("connessione caduta")}: ${e instanceof Error ? e.message : String(e)}` };
    }
  }

  /** Apre o chiude l'elenco. La lista si legge adesso: è sempre corta. */
  async function versioniApri() {
    if (versioni) { setVersioni(null); return; }
    const j = await post("/api/studio/montaggio", { azione: "versioni", progetto_id: progettoId });
    setVersioni(j.ok ? (j.versioni as Versione[]) : []);
  }

  /** Mette da parte quello che hai DAVANTI, non quello che è salvato: è la
   *  versione che stai guardando, e chiederti di salvarla prima sarebbe
   *  chiederti di sovrascrivere proprio ciò che vuoi conservare. */
  async function versioneMetti() {
    const nome = window.prompt(t("Come si chiama questa versione?"), t("Apertura B"));
    if (nome === null) return;
    const j = await post("/api/studio/montaggio", {
      azione: "metti_da_parte", progetto_id: progettoId, montaggio: mont, nome,
    });
    if (!j.ok) { setMsg(String(j.error ?? "")); return; }
    setVersioni((v) => [j.versione as Versione, ...(v ?? [])]);
    setMsg(t("Messa da parte. Il montaggio che stai guardando non è cambiato."));
  }

  /** Carica una versione nell'attivo. Il montaggio di adesso NON si perde per
   *  sbaglio: se non l'hai messo da parte te lo si ricorda prima. */
  async function versioneUsa(id: number, nomeVers: string) {
    if (sporco && !window.confirm(t(`Il montaggio di adesso ha modifiche non salvate: caricando «${nomeVers}» si perdono. Procedo?`))) return;
    const j = await post("/api/studio/montaggio", { azione: "usa", progetto_id: progettoId, versione_id: id });
    if (!j.ok) { setMsg(String(j.error ?? "")); return; }
    metti(j.montaggio as Montaggio, true); setSporco(false); setSel(0); setPlayhead(0);
    setMsg((j.scartati as string[])?.length
      ? `${t("Caricata.")} ${t("Scartato:")} ${(j.scartati as string[]).join("; ")}`
      : t("Caricata: adesso è questa l'ad che verrà renderizzata."));
  }

  async function salva() {
    setBusy("salva"); setMsg(null);
    try {
      const j = await post("/api/studio/montaggio", { azione: "salva", progetto_id: progettoId, montaggio: mont });
      // Il montaggio resta «sporco»: il lavoro è ancora nel browser, e
      // dirglielo è ciò che gli fa premere di nuovo invece di chiudere.
      if (!j.ok) { setMsg(`${t("Non salvato")} — ${j.error ?? ""}. ${t("Le modifiche sono ancora qui: riprova.")}`); return; }
      const salvato = j.montaggio as Montaggio;
      const scartati = (j.scartati as string[] | undefined) ?? [];
      montRef.current = salvato;
      setMont(salvato); setSporco(false);
      setMsg(scartati.length ? `${t("Salvato.")} ${t("Scartato:")} ${scartati.join("; ")}` : t("Salvato: il pacchetto di montaggio ora lo incorpora."));
    } finally { setBusy(null); }
  }

  /** L'istruzione, mirata al segmento selezionato quando la spunta è accesa:
      il montatore riceve CHI è il bersaglio, e il vincolo di non toccare
      il resto — selezionare e descrivere, come in una chat. */
  function istruzioneMirata(): string {
    if (!suSegmento || !attivo) return istruzione;
    const chi = attivo.seg.tipo === "testo"
      ? `la card di testo "${attivo.seg.testo.slice(0, 40)}"`
      : `la scena ${attivo.scena?.idx} ("${(attivo.scena?.speech ?? "").slice(0, 60)}…")`;
    return `Intervieni SOLO sul segmento ${corrente.i + 1} — ${chi} — e non toccare gli altri segmenti. ${istruzione}`;
  }

  async function montaAI() {
    setBusy("ai"); setMsg(null);
    try {
      const j = await post("/api/studio/montaggio", { azione: "ai", progetto_id: progettoId, istruzione: istruzioneMirata(), montaggio: mont });
      if (!j.ok) { setMsg(j.error ?? t("Il montatore non ha risposto: il montaggio è rimasto quello di prima.")); return; }
      setPrimaAI(mont);
      metti(j.montaggio as Montaggio); setSporco(true); setNotaAI((j.nota as string) || null);
      setPlayhead(0); setSel(0);
    } finally { setBusy(null); }
  }

  /**
   * Via i buchi di voce: il primo gesto di chiunque monti un parlato.
   *
   * Il server legge DOVE sta il silenzio — parola per parola, dalla
   * trascrizione del file — e restituisce i pezzi che restano. Non scrive
   * niente: l'applicazione avviene qui, si guarda nell'anteprima e si salva
   * solo se convince. La revisione prima di salvare è l'unico passo che
   * costa zero, e togliere secondi al girato è esattamente il gesto che non
   * si vuole scoprire in montaggio.
   */
  async function togliBuchi() {
    setBusy("buchi"); setMsg(null);
    try {
      const j = await post("/api/studio/montaggio", { azione: "buchi", progetto_id: progettoId, montaggio: mont });
      if (!j.ok) { setMsg(String(j.error ?? t("Non sono riuscito a leggere il parlato."))); return; }
      const pezzi = (j.pezzi ?? {}) as Record<number, Pezzo[]>;
      const senza = (j.senza as { idx: number; motivo: string }[]) ?? [];
      const coda = senza.length
        ? ` ${t("Senza trascrizione")}: ${senza.map((s) => `${t("scena")} ${s.idx}`).join(", ")} — ${t("lì non si taglia: senza i tempi veri il taglio cadrebbe a metà di una parola.")}`
        : "";
      if (!Object.keys(pezzi).length) {
        setMsg(`${t("Nessun buco da togliere: il parlato è già stretto.")}${coda}`);
        return;
      }
      if (j.parole) setParoleVive((v) => ({ ...v, ...(j.parole as Record<string, ParolaTempo[]>) }));
      const r = applicaStrette(mont, pezzi, scene);
      // I pezzi della stessa clip uno dopo l'altro si alternano con un lieve
      // avvicinamento: il taglio si legge come cambio di camera, non come
      // un salto della testa.
      const z = alternaZoom(r.montaggio.segmenti);
      setPrimaAI(mont);           // «Torna a prima» vale anche per questa
      metti({ ...r.montaggio, segmenti: z.segmenti }); setSporco(true); setPlayhead(0); setSel(0);
      const rimaste = Number(j.rimaste ?? 0);
      setMsg(
        `✂ ${t("Tolti")} ${Number(j.tolti ?? 0)}s ${t("di silenzio da")} ${r.scene_strette} ${t("clip")}, `
        + `${j.tagli} ${t("stacchi in più")}${z.cambiati ? `, ${z.cambiati} ${t("nascosti con un lieve avvicinamento")}` : ""}.${coda}`
        + (rimaste ? ` ${t("Altre")} ${rimaste} ${t("clip non guardate: ripremi per continuare.")}` : "")
        + ` ${t("Guarda l'anteprima e salva.")}`,
      );
    } finally { setBusy(null); }
  }

  const righeAttive = righeSott[corrente.i] ?? null;
  const sott = mont.sottotitoli && attivo?.seg.tipo === "scena" && righeAttive
    ? rigaAl(righeAttive, corrente.offset)
    : mont.sottotitoli && attivo?.seg.tipo === "scena"
    // Su un pezzo di clip vale quello che si sente NEL pezzo, come nel
    // render: un'anteprima che scrive la battuta intera sopra un frammento
    // mentirebbe sul montaggio, ed è l'unica cosa che l'anteprima non può fare.
    ? sottotitolo(
        (attivo.seg.tipo === "scena" && attivo.seg.parlato?.trim()) || attivo.scena?.speech || "",
        corrente.offset, attivo.durata,
      )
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
          {/* Annulla e rifai stanno in barra, non solo sotto ⌘Z: chi non
              conosce la scorciatoia è esattamente chi ha più bisogno di
              tornare indietro. Il numero dice quanti passi ci sono: un
              bottone spento che non spiega perché è un bottone rotto. */}
          <div className="ve-storia">
            <button className="skl-ghost" type="button" disabled={profondita.indietro === 0}
              title={profondita.indietro ? `${t("Annulla")} (⌘Z) · ${profondita.indietro} ${profondita.indietro === 1 ? t("passo") : t("passi")}` : t("Niente da annullare")}
              onClick={annulla}>↩</button>
            <button className="skl-ghost" type="button" disabled={profondita.avanti === 0}
              title={profondita.avanti ? `${t("Rifai")} (⇧⌘Z)` : t("Niente da rifare")}
              onClick={rifai}>↪</button>
          </div>
          <button className={`skl-ghost ${sporco ? "ve-salva-su" : ""}`} type="button"
            disabled={busy !== null || !sporco} onClick={() => void salva()}
            title={sporco ? "⌘S" : t("Non c'è niente di nuovo da salvare")}>
            {busy === "salva" ? t("Salvo…") : sporco ? `💾 ${t("Salva il montaggio")}` : `✓ ${t("Salvato")}`}
          </button>
          {/* Le versioni: un'ad si testa cambiando il montaggio, e il materiale
              è già pagato. Finché il montaggio era uno solo, provare la seconda
              idea voleva dire buttare la prima. */}
          <button className="skl-ghost" type="button" disabled={busy !== null}
            onClick={() => void versioniApri()}>
            🗂 {versioni ? t("Chiudi le versioni") : t("Versioni")}
          </button>
          {/* Il ritorno: un editor da cui si esce solo in avanti è un vicolo.
              E il salvataggio si chiede QUI, perché `beforeunload` non scatta
              su una navigazione interna di Next — si cambia pagina e il
              montaggio modificato resta nel browser, mentre il render legge
              l'ultimo salvato. */}
          <Link className="skl-ghost" href={`/studio/${progettoId}`}
            onClick={(e) => {
              if (!sporco) return;
              if (!window.confirm(t("Il montaggio ha modifiche non salvate: uscendo il render leggerebbe la versione di prima. Esco lo stesso?"))) {
                e.preventDefault();
              }
            }}>← {t("Storyboard")}</Link>
          <Link className="sb-all" href={`/studio/${progettoId}?tab=finale`}
            onClick={(e) => {
              if (!sporco) return;
              if (!window.confirm(t("Il montaggio ha modifiche non salvate: la consegna userebbe la versione di prima. Vado lo stesso?"))) {
                e.preventDefault();
              }
            }}>{t("Vai alla consegna")} →</Link>
        </div>
      </div>

      {senzaClip && (
        <p className="ve-avviso">
          {t("Nessuna scena ha ancora una clip: nel video diventeranno card di testo. Si monta lo stesso — l'ordine e i tempi si decidono comunque — ma le clip vanno generate prima di renderizzare.")}
        </p>
      )}

      {msg && <p className="fg-msg">{msg}</p>}
      {notaAI && (
        <div className="ve-ai-nota">
          <b>{t("Il montatore AI propone:")}</b> {notaAI}
          {primaAI && (
            <button type="button" className="skl-ghost" onClick={() => { metti(primaAI); setPrimaAI(null); setNotaAI(null); setSporco(true); }}>
              ↩ {t("Torna a com'era")}
            </button>
          )}
        </div>
      )}

      {versioni && (
        <div className="ve-versioni">
          <div className="ve-versioni-h">
            <b>{t("Le versioni di questo montaggio")}</b>
            <span className="tk-muted">
              {t("Le clip sono già pagate: provare un altro ordine costa zero. Quella attiva è ciò che il render legge.")}
            </span>
            <button className="skl-ghost" type="button" onClick={() => void versioneMetti()}>
              ＋ {t("Metti da parte questa")}
            </button>
          </div>
          {versioni.length === 0 ? (
            <p className="tk-muted">{t("Nessuna ancora. Metti da parte quella che ti piace prima di provarne un'altra.")}</p>
          ) : (
            <ul>
              {versioni.map((v) => (
                <li key={v.id}>
                  <b>{v.nome}</b>
                  <span>{v.segmenti} {v.segmenti === 1 ? t("segmento") : t("segmenti")}
                    {v.durata_s != null ? ` · ${Math.round(Number(v.durata_s))}s` : ""}
                    {" · "}{new Date(v.creato_il).toLocaleDateString("it-IT")}</span>
                  <button className="skl-ghost" type="button" onClick={() => void versioneUsa(v.id, v.nome)}>
                    {t("Usa questa")}
                  </button>
                  <button className="fg-del skl-ghost" type="button"
                    onClick={async () => {
                      if (!window.confirm(t("Buttare questa versione?"))) return;
                      const j = await post("/api/studio/montaggio", { azione: "scarta", progetto_id: progettoId, versione_id: v.id });
                      if (j.ok) setVersioni((x) => (x ?? []).filter((y) => y.id !== v.id));
                    }}>✕</button>
                </li>
              ))}
            </ul>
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
                // L'audio nativo tace dove c'è una voce che lo sostituisce
                // (la traccia della scena, o la voce unica): stessa regola
                // del render, o l'anteprima farebbe sentire due parlati.
                muted={attivoUrl !== u || !attivo || nativoMuto(attivo.seg, attivo.scena, voceUnica)}
                className="ve-clip"
                style={{
                  opacity: attivoUrl === u ? 1 : 0, pointerEvents: "none",
                  transform: attivoUrl === u && attivo?.seg.tipo === "scena" && attivo.seg.zoom ? `scale(${attivo.seg.zoom})` : undefined,
                }}
              />
            ))}
            {attivo?.seg.tipo === "testo" ? (
              <div className="ve-card-testo ve-sopra"><span>{attivo.seg.testo}</span></div>
            ) : !attivo?.scena?.video_url && attivo?.scena?.start_image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              // Come nel render: un'immagine ferma si avvicina piano (fino
              // all'8% in fondo al pezzo), moltiplicata per lo zoom deciso.
              <img className="ve-sopra" src={attivo.scena.start_image_url} alt=""
                style={{ transform: `scale(${((attivo.seg.tipo === "scena" ? attivo.seg.zoom : undefined) ?? 1) * (1 + 0.08 * Math.min(1, corrente.offset / Math.max(0.1, attivo.durata)))})` }} />
            ) : !attivo?.scena?.video_url ? (
              <div className="ve-card-testo ve-sopra"><span>{attivo?.scena?.speech ?? t("vuoto")}</span></div>
            ) : null}
            {/* La COPERTURA: l'inserto che si vede mentre sotto continua la
                voce. Sta qui e non solo nel render perche' un'anteprima che
                non la mostra direbbe che l'ad e' un talking head fisso —
                che e' esattamente la cosa che la copertura esiste per non
                essere. E' muta: l'audio resta quello di sotto. */}
            {(() => {
              if (attivo?.seg.tipo !== "scena") return null;
              const cop = attivo.seg.copertura;
              if (!cop) return null;
              if (cop.dura && corrente.offset >= cop.dura) return null;
              const cs = scene.find((x) => x.id === cop.scena_id);
              const src = cs?.video_url ?? cs?.start_image_url ?? null;
              if (!src) return null;
              return cs?.video_url
                ? <video ref={copRef} className="ve-sopra ve-copertura" src={src} muted playsInline preload="auto" />
                // eslint-disable-next-line @next/next/no-img-element
                : <img className="ve-sopra ve-copertura" src={src} alt="" />;
            })()}

            {/* Lo stacco morbido, come nel render: dissolvenza da nero in testa. */}
            {attivo?.seg.tipo === "scena" && attivo.seg.stacco === "morbido" && corrente.offset < 0.27 && (
              <div className="ve-fade" style={{ opacity: Math.max(0, 1 - corrente.offset / 0.27) }} />
            )}
            {mont.overlay.map((o, io) => {
              if (!(playhead >= o.da && playhead < o.a)) return null;
              const libera = o.x != null && o.y != null;
              const oSize = o.size ?? 1;
              const sf = stileSfondo(o);
              const stilePos: React.CSSProperties = libera
                ? { left: `${o.x}%`, top: `${o.y}%`, transform: `translate(-50%,-50%) scale(${oSize})` }
                : { transform: `scale(${oSize})` };
              if (sf) {
                stilePos.background = sf.sfondo;
                stilePos.padding = `${sf.padY} ${sf.padX}`;
                stilePos.borderRadius = `${sf.raggio}px`;
                stilePos.color = sf.colore;
                // Su fondo pieno l'ombra del testo è sporcizia: la tolgo qui
                // perché il CSS della classe ne mette una a tutte le scritte.
                stilePos.textShadow = "none";
                // La banda va a tutta larghezza: è la forma che copre davvero
                // un testo inciso, perché non dipende da quanto è lungo il
                // testo nuovo.
                //
                // E proprio perché è larga quanto il fotogramma NON va
                // centrata sull'asse orizzontale: il `translate(-50%)` della
                // posizione libera la spingerebbe fuori schermo per metà
                // della sua larghezza. Resta solo la centratura verticale.
                if (sf.banda) {
                  stilePos.left = "0"; stilePos.right = "0"; stilePos.width = "100%";
                  stilePos.maxWidth = "100%";
                  if (libera) stilePos.transform = `translateY(-50%) scale(${oSize})`;
                }
              }
              return (
                <div key={io} className={`ve-scritta ${libera ? "libera" : o.pos}`} style={stilePos}
                  title={t("Trascina per spostare la scritta; la maniglia ridimensiona")}
                  onPointerDown={(e) => {
                    e.preventDefault(); e.stopPropagation();
                    const schermo = e.currentTarget.parentElement!.getBoundingClientRect();
                    const muovi = (ev: PointerEvent) => {
                      let nx = ((ev.clientX - schermo.left) / schermo.width) * 100;
                      let ny = ((ev.clientY - schermo.top) / schermo.height) * 100;
                      const vicinoV = Math.abs(nx - 50) < 2.5;
                      const vicinoH = Math.abs(ny - 50) < 2.5;
                      if (vicinoV) nx = 50;
                      if (vicinoH) ny = 50;
                      setGuide({ v: vicinoV, h: vicinoH });
                      const px = Math.min(98, Math.max(2, Math.round(nx * 10) / 10));
                      const py = Math.min(98, Math.max(2, Math.round(ny * 10) / 10));
                      aggiornaOverlay(io, { x: px, y: py }, `scritta-${io}`);
                    };
                    const su = () => { setGuide(null); window.removeEventListener("pointermove", muovi); window.removeEventListener("pointerup", su); };
                    window.addEventListener("pointermove", muovi); window.addEventListener("pointerup", su);
                  }}>
                  {o.testo}
                  <span className="ve-grip" title={t("Trascina per ridimensionare")}
                    onPointerDown={(e) => {
                      e.preventDefault(); e.stopPropagation();
                      const x0 = e.clientX; const s0 = oSize;
                      const muovi = (ev: PointerEvent) => {
                        const ns = Math.min(2.5, Math.max(0.5, s0 + (ev.clientX - x0) / 160));
                        aggiornaOverlay(io, { size: Math.round(ns * 100) / 100 }, `scritta-size-${io}`);
                      };
                      const su = () => { window.removeEventListener("pointermove", muovi); window.removeEventListener("pointerup", su); };
                      window.addEventListener("pointermove", muovi); window.addEventListener("pointerup", su);
                    }} />
                </div>
              );
            })}
            {sott && (() => {
              const st = mont.sottotitoli_stile;
              const x = st?.x ?? 50, y = st?.y ?? 82, size = st?.size ?? 1, font = st?.font ?? "Inter";
              return (
                <div
                  className="ve-sott libera"
                  style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-50%,-50%) scale(${size})`, fontFamily: fontStack(font) }}
                  title={t("Trascina per spostare i sottotitoli: le guide al centro agganciano")}
                  onPointerDown={(e) => {
                    e.preventDefault(); e.stopPropagation();
                    const schermo = e.currentTarget.parentElement!.getBoundingClientRect();
                    const muovi = (ev: PointerEvent) => {
                      let nx = ((ev.clientX - schermo.left) / schermo.width) * 100;
                      let ny = ((ev.clientY - schermo.top) / schermo.height) * 100;
                      // Le guide del centro AGGANCIANO: vicino a metà, si
                      // scatta esattamente a metà — allineare a occhio è il
                      // lavoro che un editor fa al posto tuo.
                      const vicinoV = Math.abs(nx - 50) < 2.5;
                      const vicinoH = Math.abs(ny - 50) < 2.5;
                      if (vicinoV) nx = 50;
                      if (vicinoH) ny = 50;
                      setGuide({ v: vicinoV, h: vicinoH });
                      const px = Math.min(98, Math.max(2, Math.round(nx * 10) / 10));
                      const py = Math.min(98, Math.max(2, Math.round(ny * 10) / 10));
                      cambia((m) => ({ ...m, sottotitoli_stile: { x: px, y: py, size, font } }));
                    };
                    const su = () => {
                      setGuide(null);
                      window.removeEventListener("pointermove", muovi); window.removeEventListener("pointerup", su);
                    };
                    window.addEventListener("pointermove", muovi); window.addEventListener("pointerup", su);
                  }}
                >
                  {sott}
                  {/* la maniglia d'angolo: trascina per RIDIMENSIONARE —
                      orizzontale, prevedibile, con i limiti del documento. */}
                  <span className="ve-grip" title={t("Trascina per ridimensionare")}
                    onPointerDown={(e) => {
                      e.preventDefault(); e.stopPropagation();
                      const x0 = e.clientX; const s0 = size;
                      const muovi = (ev: PointerEvent) => {
                        const ns = Math.min(2, Math.max(0.5, s0 + (ev.clientX - x0) / 160));
                        cambia((m) => ({ ...m, sottotitoli_stile: { x, y, size: Math.round(ns * 100) / 100, font } }));
                      };
                      const su = () => { window.removeEventListener("pointermove", muovi); window.removeEventListener("pointerup", su); };
                      window.addEventListener("pointermove", muovi); window.addEventListener("pointerup", su);
                    }} />
                </div>
              );
            })()}
            {guide?.v && <div className="ve-guida v" />}
            {guide?.h && <div className="ve-guida h" />}
            {mont.musica && <audio ref={musRef} src={mont.musica.url} loop preload="auto" />}
            {/* Le voci separate delle scene e la voce unica: in anteprima si
                sentono come nel render. Prima si sentiva solo l'audio nativo
                delle clip — su un'ad doppiata, la voce sbagliata. */}
            {voceUrls.map((u) => (
              <audio key={u} preload="auto"
                ref={(el) => { if (el) audioMap.current.set(u, el); else audioMap.current.delete(u); }}
                src={u} />
            ))}
            {voceUrl && <audio ref={voRef} src={voceUrl} preload="auto" />}
          </div>

          {apriDiagnosi && diagnosi.rilievi.length > 0 && (
            <div className="ve-diagnosi">
              <div className="ve-diagnosi-h">
                <b>{t("Cosa non torna")}</b>
                <span className="tk-muted">{t("il render funzionerebbe lo stesso: sono cose che si vedono guardando l'ad")}</span>
                <button type="button" onClick={() => setApriDiagnosi(false)} aria-label={t("Chiudi")}>✕</button>
              </div>
              <ul>
                {diagnosi.rilievi.map((r, i) => (
                  <li key={i} className={r.gravita}>
                    <span>{r.cosa}</span>
                    {/* Ogni rilievo porta dove si risolve: un problema
                        dichiarato che non ti ci porta è metà lavoro. */}
                    {r.su === "segmento" && r.dove != null && (
                      <button type="button" onClick={() => {
                        setSel(r.dove!);
                        setPlayhead(scaletta[r.dove!]?.inizio ?? 0);
                        setApriDiagnosi(false);
                      }}>{t("portami lì")}</button>
                    )}
                    {r.su === "scritta" && r.dove != null && (
                      <button type="button" onClick={() => {
                        // L'unico rimedio con un clic, e ha una ragione: «fuori
                        // tempo» non è una scelta di chi monta — è l'effetto di
                        // un taglio fatto altrove.
                        cambia((m) => ({
                          ...m,
                          overlay: m.overlay.map((o, j) => j === r.dove ? riportaDentro(o, diagnosi.durata) : o),
                        }));
                      }}>{t("riportala dentro")}</button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="ve-trasporto">
            {/* Alla fine il play RIPARTE, come fa lo spazio: un ▶ che non
                fa niente perché il cursore è in coda sembra un player rotto. */}
            <button className="ve-play" type="button" title={t("Play e pausa (spazio)")}
              onClick={() => { setPlayhead((p) => (p >= durataTot - 0.05 ? 0 : p)); setPlaying((p) => !p); }}>
              {playing ? "⏸" : "▶"}
            </button>
            <input type="range" min={0} max={Math.max(0.1, durataTot)} step={0.05} value={Math.min(playhead, durataTot)}
              onChange={(e) => { setPlayhead(Number(e.target.value)); }}
              aria-label={t("Posizione")} />
            <span className="ve-tempo">{mmss(playhead)} / {mmss(durataTot)}</span>
            {diagnosi.rilievi.length > 0 && (
              <button className={`ve-spia ${diagnosi.rilievi.some((r) => r.gravita === "blocca") ? "blocca" : ""}`}
                type="button" title={t("Cosa non torna in questo montaggio")}
                onClick={() => setApriDiagnosi((v) => !v)}>
                ⚠ {diagnosi.rilievi.length}
              </button>
            )}
          </div>
          <p className="ve-nota-audio tk-muted">
            {voceUnica
              ? t("Si sente la voce unica, dall'inizio, come nel render: le clip sotto sono mute.")
              : t("Si sente quello che si sentirà nel render: la voce separata della scena dove c'è (al posto dell'audio della clip), altrimenti l'audio della clip.")}
            {" "}{righeSott.some(Boolean)
              ? t("Sottotitoli dai tempi veri delle parole dove sono stati letti; altrove a stima.")
              : t("Sottotitoli a stima: «Togli i buchi di voce» legge i tempi veri delle parole e li rende esatti.")}
          </p>
          {/* Le scorciatoie erano scritte solo nel commento del sorgente: cioè
              esistevano per chi il codice lo scrive, non per chi monta. Un
              tasto che nessuno sa che c'è è un tasto che non c'è. */}
          <details className="ve-tasti">
            <summary>⌨ {t("I tasti")}</summary>
            <ul>
              <li><kbd>spazio</kbd> {t("play e pausa")}</li>
              <li><kbd>B</kbd> {t("taglia il segmento al cursore")}</li>
              <li><kbd>←</kbd> <kbd>→</kbd> {t("un decimo di secondo")} · <kbd>⇧</kbd> {t("un secondo")}</li>
              <li><kbd>↑</kbd> <kbd>↓</kbd> {t("segmento prima e dopo")}</li>
              <li><kbd>inizio</kbd> <kbd>fine</kbd> {t("capo e coda")}</li>
              <li><kbd>⌫</kbd> {t("butta il segmento scelto")}</li>
              <li><kbd>⌘Z</kbd> <kbd>⇧⌘Z</kbd> {t("annulla e rifai")}</li>
              <li><kbd>⌘S</kbd> {t("salva")}</li>
            </ul>
            <p className="tk-muted">{t("Non valgono mentre scrivi in un campo: lì lo spazio è uno spazio.")}</p>
          </details>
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
            <label className="ve-check" style={{ margin: "4px 0" }}>
              <input type="checkbox" checked={suSegmento} onChange={(e) => setSuSegmento(e.target.checked)} />
              <span>{t("Riferita SOLO al segmento selezionato")}{attivo ? ` (n. ${corrente.i + 1}${attivo.scena ? ` · ${t("scena")} ${attivo.scena.idx}` : ""})` : ""}</span>
            </label>
            <button className="sb-all" type="button" disabled={busy !== null} onClick={() => void montaAI()}>
              {busy === "ai" ? t("Il montatore lavora…") : `✦ ${t("Proponi un montaggio")}`}
            </button>
            <button className="skl-ghost" type="button" disabled={busy !== null} onClick={() => void montaDaSolo()}
              title={t("Toglie i buchi di voce, fa sistemare struttura e inserti al montatore AI (piani con l'autoediting), accende i sottotitoli, salva e accoda il render — in un gesto")}>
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
            {/* La stretta VERA: non la coda della clip, i buchi DENTRO il
                parlato. Costa una trascrizione per clip (ElevenLabs, piatto)
                la prima volta e zero le successive — le parole restano
                attaccate al file. */}
            <button className="skl-ghost" type="button" disabled={busy !== null}
              title={t("Legge dove sta il silenzio parola per parola e spezza ogni clip in pezzi, saltando le attese. Le pause sotto 0,6s restano: sono il ritmo del parlato, non buchi. Ogni taglio è uno stacco che si vede — sotto 0,25s risparmiati non si fa. Le scritte si spostano insieme.")}
              onClick={() => void togliBuchi()}>
              {busy === "buchi" ? t("Leggo il parlato…") : `✂ ${t("Togli i buchi di voce")}`}
            </button>
            <button className="skl-ghost" type="button" disabled={busy !== null}
              title={t("Sui pezzi della stessa clip messi uno dopo l'altro alterna l'inquadratura normale e un lieve avvicinamento: il taglio sembra un cambio di camera, non un salto. Non tocca gli avvicinamenti decisi a mano.")}
              onClick={() => {
                const z = alternaZoom(mont.segmenti, ZOOM_STACCO);
                if (!z.cambiati) { setMsg(t("Nessun taglio da nascondere: non ci sono pezzi della stessa clip uno dopo l'altro senza avvicinamento.")); return; }
                cambia((m) => ({ ...m, segmenti: z.segmenti }));
                setMsg(`🔍 ${z.cambiati} ${t("tagli nascosti con un avvicinamento del 12%. Guarda l'anteprima e salva.")}`);
              }}>
              🔍 {t("Nascondi i tagli (zoom)")}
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
                    onChange={(e) => aggiornaSeg(corrente.i, { testo: e.target.value } as Partial<Segmento>, `card-${corrente.i}`)} />
                  <label className="ve-riga">
                    <span>{t("Secondi a schermo")}</span>
                    <input type="number" min={1} max={30} step={0.5} value={attivo.seg.durata}
                      onChange={(e) => aggiornaSeg(corrente.i, { durata: Number(e.target.value) } as Partial<Segmento>, `durata-${corrente.i}`)} />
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
                            onChange={(e) => aggiornaSeg(corrente.i, { da: Number(e.target.value) } as Partial<Segmento>, `da-${corrente.i}`)} />
                        </label>
                        <label className="ve-riga">
                          <span>{t("finisce a")} {a.toFixed(1)}s {a >= base ? `(${t("fine clip")})` : ""}</span>
                          <input type="range" min={0.3} max={base} step={0.1} value={a}
                            onChange={(e) => aggiornaSeg(corrente.i, { a: Number(e.target.value) >= base ? null : Number(e.target.value) } as Partial<Segmento>, `a-${corrente.i}`)} />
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
                        <label className="ve-riga">
                          <span>{t("Avvicina")} ×{(seg.zoom ?? 1).toFixed(2)}{(seg.zoom ?? 1) > 1 ? "" : ` (${t("com'è")})`}</span>
                          <input type="range" min={1} max={ZOOM_MAX} step={0.02} value={seg.zoom ?? 1}
                            onChange={(e) => {
                              const z = Number(e.target.value);
                              aggiornaSeg(corrente.i, { zoom: z > 1.005 ? z : undefined } as Partial<Segmento>, `zoom-${corrente.i}`);
                            }} />
                        </label>
                        {/* La copertura: un inserto che si vede SOPRA questo pezzo
                            mentre sotto continua la sua voce. Prima gli inserti
                            di questa battuta, poi il resto del girato dell'ad. */}
                        <label className="ve-riga">
                          <span>{t("Coperto da")}</span>
                          <select value={seg.copertura?.scena_id ?? ""}
                            onChange={(e) => {
                              const id = Number(e.target.value);
                              aggiornaSeg(corrente.i, { copertura: id ? { scena_id: id } : undefined } as Partial<Segmento>);
                            }}>
                            <option value="">{t("nessuno — si vede la clip")}</option>
                            {coperturePossibili(scene, seg.scena_id).map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.parent_scene_id === seg.scena_id ? `▸ ${t("inserto di questa battuta")}` : c.parent_scene_id ? t("inserto") : `${t("scena")} ${c.idx}`}
                                {" · "}{(c.speech ?? "").trim().slice(0, 30) || `#${c.id}`}{c.video_url ? "" : ` (${t("solo frame")})`}
                              </option>
                            ))}
                          </select>
                        </label>
                        {seg.copertura && (
                          <label className="ve-riga">
                            <span>{t("copre per")} {(seg.copertura.dura ?? attivo.durata).toFixed(1)}s</span>
                            <input type="range" min={0.5} max={Math.max(0.6, attivo.durata)} step={0.1} value={seg.copertura.dura ?? attivo.durata}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                aggiornaSeg(corrente.i, { copertura: { ...seg.copertura!, dura: v >= attivo.durata - 0.05 ? undefined : v } } as Partial<Segmento>, `cop-${corrente.i}`);
                              }} />
                          </label>
                        )}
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
                <input value={o.testo} onChange={(e) => aggiornaOverlay(i, { testo: e.target.value }, `testo-scritta-${i}`)} />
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

                {/* Lo sfondo: serve a leggersi su un girato chiaro, e a
                    COPRIRE un testo già inciso nel video. Per il secondo uso
                    la misura non dipende dal testo nuovo — dipende da quello
                    vecchio, che è più largo. Per questo il margine è una
                    manopola e non un valore cucito addosso al testo. */}
                <div className="ve-ov-sfondo">
                  <select value={o.sfondo ?? "nessuno"}
                    onChange={(e) => aggiornaOverlay(i, { sfondo: e.target.value as Overlay["sfondo"] })}>
                    <option value="nessuno">{t("senza sfondo")}</option>
                    <option value="riquadro">{t("riquadro")}</option>
                    <option value="banda">{t("banda piena")}</option>
                  </select>
                  {o.sfondo && o.sfondo !== "nessuno" && (
                    <>
                      <label title={t("colore dello sfondo")}>
                        <input type="color" value={o.sfondoColore ?? SFONDO_DEFAULT.colore}
                          onChange={(e) => aggiornaOverlay(i, { sfondoColore: e.target.value }, `sf-col-${i}`)} />
                      </label>
                      <label title={t("colore del testo")}>
                        <input type="color" value={o.colore ?? SFONDO_DEFAULT.testo}
                          onChange={(e) => aggiornaOverlay(i, { colore: e.target.value }, `tx-col-${i}`)} />
                      </label>
                      <span>{t("largo")}
                        <input type="range" min={0} max={30} step={0.5}
                          value={o.padX ?? SFONDO_DEFAULT.padX} disabled={o.sfondo === "banda"}
                          onChange={(e) => aggiornaOverlay(i, { padX: Number(e.target.value) }, `padx-${i}`)} />
                      </span>
                      <span>{t("alto")}
                        <input type="range" min={0} max={24} step={0.5} value={o.padY ?? SFONDO_DEFAULT.padY}
                          onChange={(e) => aggiornaOverlay(i, { padY: Number(e.target.value) }, `pady-${i}`)} />
                      </span>
                      <span>{t("opacità")}
                        <input type="range" min={0.2} max={1} step={0.05}
                          value={o.sfondoOpacita ?? SFONDO_DEFAULT.opacita}
                          onChange={(e) => aggiornaOverlay(i, { sfondoOpacita: Number(e.target.value) }, `op-${i}`)} />
                      </span>
                      {(o.sfondoOpacita ?? 1) < 1 && (
                        <em className="ve-ov-nota">
                          {t("sotto l’opacità piena non copre: attenua, e il testo sotto si legge ancora")}
                        </em>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
            <label className="ve-check" style={{ marginTop: 6 }}>
              <input type="checkbox" checked={mont.sottotitoli}
                onChange={(e) => cambia((m) => ({ ...m, sottotitoli: e.target.checked }))} />
              <span>{t("Sottotitoli automatici dalle battute")}</span>
            </label>
            {mont.sottotitoli && (
              <div className="ve-sott-stile">
                <p className="tk-muted" style={{ fontSize: 12, margin: "6px 0 4px" }}>
                  {t("Trascinali direttamente sull'anteprima — le guide del centro agganciano — o regola qui:")}
                </p>
                <label className="ve-riga"><span>X {(mont.sottotitoli_stile?.x ?? 50).toFixed(0)}%</span>
                  <input type="range" min={2} max={98} step={0.5} value={mont.sottotitoli_stile?.x ?? 50}
                    onChange={(e) => cambia((m) => ({ ...m, sottotitoli_stile: { x: Number(e.target.value), y: m.sottotitoli_stile?.y ?? 82, size: m.sottotitoli_stile?.size ?? 1, font: m.sottotitoli_stile?.font ?? "Inter" } }))} />
                </label>
                <label className="ve-riga"><span>Y {(mont.sottotitoli_stile?.y ?? 82).toFixed(0)}%</span>
                  <input type="range" min={2} max={98} step={0.5} value={mont.sottotitoli_stile?.y ?? 82}
                    onChange={(e) => cambia((m) => ({ ...m, sottotitoli_stile: { x: m.sottotitoli_stile?.x ?? 50, y: Number(e.target.value), size: m.sottotitoli_stile?.size ?? 1, font: m.sottotitoli_stile?.font ?? "Inter" } }))} />
                </label>
                <label className="ve-riga"><span>{t("Dimensione")} ×{(mont.sottotitoli_stile?.size ?? 1).toFixed(2)}</span>
                  <input type="range" min={0.5} max={2} step={0.05} value={mont.sottotitoli_stile?.size ?? 1}
                    onChange={(e) => cambia((m) => ({ ...m, sottotitoli_stile: { x: m.sottotitoli_stile?.x ?? 50, y: m.sottotitoli_stile?.y ?? 82, size: Number(e.target.value), font: m.sottotitoli_stile?.font ?? "Inter" } }))} />
                </label>
                <label className="ve-riga"><span>{t("Font")}</span>
                  <select value={mont.sottotitoli_stile?.font ?? "Inter"}
                    onChange={(e) => cambia((m) => ({ ...m, sottotitoli_stile: { x: m.sottotitoli_stile?.x ?? 50, y: m.sottotitoli_stile?.y ?? 82, size: m.sottotitoli_stile?.size ?? 1, font: e.target.value } }))}>
                    {FONT_SOTTOTITOLI.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
                  </select>
                </label>
                {mont.sottotitoli_stile && (
                  <button className="skl-ghost" type="button"
                    onClick={() => cambia((m) => ({ ...m, sottotitoli_stile: null }))}>
                    ↺ {t("Torna al classico (basso, centrato)")}
                  </button>
                )}
              </div>
            )}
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

      {/* ── La timeline: il tavolo di montaggio ─────────────────────────────
          Scala fissa (la durata SI VEDE), righello cliccabile, playhead,
          filmstrip di fotogrammi veri, onda dell'audio, e le MANIGLIE ai
          bordi per tagliare o riallungare col trascinamento — il linguaggio
          di CapCut, sul nostro documento. */}
      <div className="tl-scroll">
        <div className="tl-mondo" style={{ width: Math.max(300, durataTot * PX_SEC + 40) }}>
          {/* righello: click = seek, e il trascinamento fa scrubbing */}
          <div className="tl-righello" onPointerDown={(e) => trascinaSeek(e)}>
            {Array.from({ length: Math.ceil(durataTot) + 1 }, (_, s) => (
              <span key={s} className={`tl-tacca ${s % 5 === 0 ? "grossa" : ""}`} style={{ left: s * PX_SEC }}>
                {s % 5 === 0 ? <i>{mmss(s)}</i> : null}
              </span>
            ))}
          </div>

          {/* traccia video */}
          <div className="tl-traccia video" role="list" aria-label={t("Scaletta")}>
            {scaletta.map((s, i) => {
              const w = Math.max(34, s.durata * PX_SEC);
              const base = Math.max(1, s.scena?.duration_s || 8);
              // Il narrowing non sopravvive alle closure: si fissa qui.
              const segScena = s.seg.tipo === "scena" ? s.seg : null;
              return (
                <div
                  key={i} role="listitem"
                  className={`tl-seg ${i === corrente.i ? "ora" : ""} ${i === sel ? "sel" : ""} ${s.seg.tipo}`}
                  style={{ width: w }}
                  title={s.seg.tipo === "testo" ? s.seg.testo : `${t("scena")} ${s.scena?.idx} · ${s.durata.toFixed(1)}s`}
                  onClick={() => { setSel(i); setPlayhead(s.inizio + 0.01); }}
                >
                  {s.seg.tipo === "scena" && s.scena?.video_url ? (
                    <Filmstrip url={s.scena.video_url} poster={s.scena.start_image_url}
                      da={s.seg.da ?? 0} durata={s.durata} larghezza={w} />
                  ) : s.seg.tipo === "testo" ? (
                    <span className="tl-card">T · {s.seg.testo.slice(0, 22)}</span>
                  ) : (
                    <span className="tl-card">{s.scena?.idx ?? "?"}</span>
                  )}
                  {segScena && (
                    <>
                      {/* le maniglie: sinistra = da, destra = a. Trascinare
                          oltre il bordo RIALLUNGA, dentro la clip taglia. */}
                      <span className="tl-mano sx" onPointerDown={(e) => {
                        e.stopPropagation(); e.preventDefault();
                        const seg = segScena; const x0 = e.clientX; const da0 = seg.da ?? 0;
                        const muovi = (ev: PointerEvent) => {
                          const da = Math.min(Math.max(0, da0 + (ev.clientX - x0) / PX_SEC), (seg.a ?? base) - 0.3);
                          aggiornaSeg(i, { da: Math.round(da * 10) / 10 } as Partial<Segmento>, `mano-sx-${i}`);
                        };
                        const su = () => { window.removeEventListener("pointermove", muovi); window.removeEventListener("pointerup", su); };
                        window.addEventListener("pointermove", muovi); window.addEventListener("pointerup", su);
                      }} />
                      <span className="tl-mano dx" onPointerDown={(e) => {
                        e.stopPropagation(); e.preventDefault();
                        const seg = segScena; const x0 = e.clientX; const a0 = seg.a ?? base;
                        const muovi = (ev: PointerEvent) => {
                          const a = Math.max((seg.da ?? 0) + 0.3, Math.min(base, a0 + (ev.clientX - x0) / PX_SEC));
                          aggiornaSeg(i, { a: a >= base ? null : Math.round(a * 10) / 10 } as Partial<Segmento>, `mano-dx-${i}`);
                        };
                        const su = () => { window.removeEventListener("pointermove", muovi); window.removeEventListener("pointerup", su); };
                        window.addEventListener("pointermove", muovi); window.addEventListener("pointerup", su);
                      }} />
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* traccia audio: l'onda di ciò che si sente */}
          <div className="tl-traccia audio">
            {scaletta.map((s, i) => {
              const w = Math.max(34, s.durata * PX_SEC);
              return (
                <div key={i} className="tl-onda" style={{ width: w }}
                  onClick={() => { setSel(i); setPlayhead(s.inizio + 0.01); }}>
                  {s.seg.tipo === "scena" && sorgenteVoce(s.scena) ? (
                    // L'onda di quello che SI SENTE: la voce separata dove
                    // c'è, altrimenti la clip. «Muta» spegne solo la clip.
                    <Onda url={sorgenteVoce(s.scena)!} da={s.seg.da ?? 0} durata={s.durata}
                      larghezza={w} muta={s.seg.muta === true && !s.scena?.audio_url} />
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* il playhead attraversa tutto — e si TRASCINA, non solo si clicca */}
          <div className="tl-playhead" style={{ left: Math.min(playhead, durataTot) * PX_SEC }}
            onPointerDown={(e) => { e.stopPropagation(); trascinaSeek(e, e.currentTarget.parentElement); }} />
        </div>
      </div>
      <div className="ve-timeline" style={{ borderTop: "none", paddingTop: 0 }}>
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
