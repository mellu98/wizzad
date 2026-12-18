// File PURO: costruisce testo (props.json, sorgenti Remotion), niente I/O —
// per questo si prova (`scripts/prova-pacchetto.ts`) come le altre regole.
import { durataSegmento, intervalliParlato, stileSfondo, nativoMuto, sorgenteVoce, voceDa, sottotitoliDaParole, type Montaggio, type ParolaTempo, type ScenaPerMontaggio } from "./montaggio";

// Il montaggio, che finora finiva a mano in CapCut.
//
// Jarvis non renderizza il video: renderizzarlo su una funzione serverless
// vorrebbe dire tenere occupato un processo per minuti e pagare un container
// per fare quello che il tuo computer fa gratis. Jarvis produce il PROGETTO —
// una cartella Remotion pronta, con dentro le clip, il copy diviso in
// sottotitoli e i tempi già calcolati — e tu lanci un comando.
//
// È lo stesso schema del flusso Claude Code + Remotion: la parte creativa la
// decide il sistema, il render lo fa la macchina che ce l'ha già.
//
// Tre scelte che vale la pena spiegare:
//
//   1. i sottotitoli sono cronometrati per LUNGHEZZA delle parole, non per
//      riconoscimento audio. È un'approssimazione, ed è dichiarata: una parola
//      lunga resta a schermo più a lungo di una corta, che è quasi sempre
//      giusto e non costa niente. Chi vuole la precisione al fotogramma passa
//      da Whisper e sostituisce props.json.
//
//   2. gli URL dei provider scadono. Il pacchetto include uno script che
//      scarica tutto in locale e riscrive i percorsi: senza, fra tre giorni
//      renderizzi un video di schermate nere.
//
//   3. una scena senza clip non blocca il montaggio: diventa una card di testo
//      animata. È la stessa idea del "motion graphic al posto della clip" —
//      costa zero e in alcuni beat funziona meglio di un video generato.

export type ScenaExport = {
  id?: number;
  idx: number;
  beat: string | null;
  speech: string | null;
  duration_s: number;
  start_image_url: string | null;
  video_url: string | null;
  audio_url: string | null;
  /** con la voce unica: dove sta questa scena dentro la presa, e le sue parole */
  vo_start?: number | null;
  vo_end?: number | null;
  vo_words?: { testo: string; da: number; a: number }[] | null;
  /** un inserto b-roll: senza montaggio non entra in fila (vedi sotto) */
  parent_scene_id?: number | null;
};

const FPS = 30;

/** Le parole in gruppi da 3, con quanto resta a schermo ciascuno. */
function sottotitoli(speech: string, durataFrame: number) {
  const parole = (speech ?? "").trim().split(/\s+/).filter(Boolean);
  if (parole.length === 0) return [];

  const gruppi: string[][] = [];
  for (let i = 0; i < parole.length; i += 3) gruppi.push(parole.slice(i, i + 3));

  // Il peso è la lunghezza in caratteri: «immediatamente» resta più a lungo
  // di «e poi». Non è preciso al fotogramma, ma è giusto nella proporzione.
  const pesi = gruppi.map((g) => g.join(" ").length);
  const totale = pesi.reduce((a, b) => a + b, 0) || 1;

  let da = 0;
  return gruppi.map((g, i) => {
    const quanti = i === gruppi.length - 1
      ? durataFrame - da
      : Math.max(6, Math.round((pesi[i] / totale) * durataFrame));
    const riga = { testo: g.join(" "), da, durata: quanti };
    da += quanti;
    return riga;
  });
}

/**
 * I sottotitoli dalla voce vera: gruppi da tre parole, con l'istante esatto in
 * cui vengono pronunciate. Niente stima — questi tempi sono misurati.
 */
function sottotitoliDaVoce(parole: { testo: string; da: number; a: number }[], offset: number) {
  const righe: { testo: string; da: number; durata: number }[] = [];
  for (let i = 0; i < parole.length; i += 3) {
    const g = parole.slice(i, i + 3);
    const da = Math.round((g[0].da - offset) * FPS);
    const a = Math.round((g[g.length - 1].a - offset) * FPS);
    righe.push({ testo: g.map((p) => p.testo).join(" "), da: Math.max(0, da), durata: Math.max(4, a - da) });
  }
  return righe;
}

/** I sottotitoli di un pezzo dalle parole vere, in frame. [] = non ci sono: si stima. */
function sottotitoliEsatti(parole: ParolaTempo[] | undefined, daSec: number, durataSec: number) {
  return sottotitoliDaParole(parole, daSec, daSec + durataSec).map((r) => ({
    testo: r.testo,
    da: Math.round(r.da * FPS),
    durata: Math.max(4, Math.round((r.a - r.da) * FPS)),
  }));
}

export type Pacchetto = {
  files: Record<string, string>;
  durataSecondi: number;
  scene: number;
  avvisi: string[];
};

export function costruisciPacchetto(opts: {
  nome: string;
  formato: string;
  scene: ScenaExport[];
  /** la presa unica: se c'è, i tempi sono quelli veri e i sottotitoli esatti */
  voceUnica?: { url: string; durata: number } | null;
  /** il montaggio dell'editor: scaletta, tagli, card, scritte. null = tutte le scene in ordine */
  montaggio?: Montaggio | null;
  /** le parole coi tempi veri, per file della voce: sottotitoli esatti invece che stimati */
  parole?: Record<string, ParolaTempo[]>;
}): Pacchetto {
  const [larghezzaRatio, altezzaRatio] = (opts.formato || "9:16").split(":").map(Number);
  const verticale = (larghezzaRatio || 9) < (altezzaRatio || 16);
  const width = verticale ? 1080 : altezzaRatio === larghezzaRatio ? 1080 : 1920;
  const height = verticale ? 1920 : altezzaRatio === larghezzaRatio ? 1080 : 1080;

  const avvisi: string[] = [];
  const scene = opts.scene
    .filter((s) => (s.speech ?? "").trim() || s.video_url || s.start_image_url)
    .sort((a, b) => a.idx - b.idx);
  // Senza montaggio le scene vanno in fila: un inserto lì dentro sarebbe un
  // buco di voce (e con la voce unica sfaserebbe la presa). Gli inserti
  // entrano dal montaggio, sopra la loro battuta — `montaggioPerRender`.
  const inFila = scene.filter((s) => s.parent_scene_id == null);
  if (!opts.montaggio && inFila.length < scene.length) {
    avvisi.push(`${scene.length - inFila.length} inserti b-roll non montati: senza montaggio non hanno dove stare. Aprili nell'editor e mettili come copertura sulla loro battuta.`);
  }

  if (scene.length === 0) avvisi.push("Nessuna scena con contenuto: il montaggio sarebbe vuoto.");

  // ── Il montaggio dell'editor, se c'è ─────────────────────────────────────
  //
  // I props nascono dai SEGMENTI e non dalle scene: l'ordine è la scaletta,
  // i tagli diventano `taglioDa` + durata, le card di testo diventano scene
  // di tipo testo. Con un montaggio custom i sottotitoli esatti della voce
  // unica NON valgono più — erano cronometrati sull'ordine naturale — quindi
  // si torna alla stima, e lo si dichiara.
  const mont = opts.montaggio ?? null;
  const perId = new Map(scene.map((s) => [s.id ?? -1, s]));

  const sceneMontate = mont
    ? mont.segmenti.map((seg, i) => {
        if (seg.tipo === "testo") {
          const durataFrame = Math.max(FPS, Math.round(durataSegmento(seg, null) * FPS));
          return {
            idx: i + 1, beat: "card", tipo: "testo" as const, src: null, audio: null,
            taglioDa: 0, muto: false, durata: durataFrame, speech: seg.testo,
            sottotitoli: [] as { testo: string; da: number; durata: number }[], esatti: false,
          };
        }
        const s = perId.get(seg.scena_id) ?? null;
        const durataSec = durataSegmento(seg, (s as ScenaPerMontaggio | null));
        const durataFrame = Math.max(Math.round(FPS / 3), Math.round(durataSec * FPS));
        const tipo = s?.video_url ? ("video" as const) : s?.start_image_url ? ("immagine" as const) : ("testo" as const);
        if (!s) avvisi.push(`Un segmento del montaggio punta a una scena eliminata: saltato.`);
        if (tipo === "testo" && s) avvisi.push(`Scena ${s.idx} senza clip né frame: diventa una card di testo.`);
        // Un segmento può essere un PEZZO di clip (una stretta sui silenzi la
        // spezza in N): allora il sottotitolo è quello che si sente qui, non
        // la battuta intera — che su venti frammenti comparirebbe venti volte.
        const detto = (seg.parlato ?? "").trim() || (s?.speech ?? "");
        // Dalle parole vere quando «Togli i buchi» le ha lette: esatti.
        // Altrimenti la stima di sempre, e `esatti` lo dichiara.
        const voce = sorgenteVoce(s as ScenaPerMontaggio | null);
        const esatte = mont.sottotitoli && voce && !opts.voceUnica
          ? sottotitoliEsatti(opts.parole?.[voce], voceDa(seg), durataSec) : [];
        const righe = !mont.sottotitoli ? [] : esatte.length ? esatte : sottotitoli(detto, durataFrame);
        return {
          idx: i + 1, beat: s?.beat ?? "", tipo,
          src: s?.video_url ?? s?.start_image_url ?? null,
          // «Muta» spegne l'audio NATIVO della clip, non la traccia voce
          // della scena: quella è nostra, e muta+voce è esattamente il
          // DOPPIAGGIO — la via delle voci nei cartoni, dove le bocche
          // rubber-hose perdonano e il lip-sync non serve.
          audio: opts.voceUnica ? null : (s?.audio_url ?? null),
          taglioDa: Math.round(Math.max(0, seg.da ?? 0) * FPS),
          // La voce separata parte da `voceDa`: di solito è il taglio stesso,
          // nel doppiaggio è l'inizio del suo file (la voce nuova ha un tempo suo).
          voceDa: Math.round(voceDa(seg) * FPS),
          // La voce separata SOSTITUISCE l'audio della clip: insieme erano due
          // parlati sovrapposti (nativoMuto, la stessa regola dell'anteprima).
          muto: nativoMuto(seg, s as ScenaPerMontaggio | null, !!opts.voceUnica),
          durata: durataFrame,
          speech: detto.trim(),
          sottotitoli: righe,
          esatti: esatte.length > 0,
          ...(seg.zoom ? { zoom: seg.zoom } : {}),
          fade: seg.stacco === "morbido",
          // La copertura si risolve QUI in un src: il documento di montaggio
          // porta un id di scena, e un id non si puo' renderizzare.
          copertura: (() => {
            const c = seg.copertura;
            if (!c) return null;
            const cs = perId.get(c.scena_id);
            const src = cs?.video_url ?? cs?.start_image_url ?? null;
            if (!src) { avvisi.push(`La copertura del segmento ${i + 1} punta a una scena senza clip ne' frame: saltata.`); return null; }
            return {
              src,
              // Un inserto di cui c'è solo il frame è un'IMMAGINE: dato a un
              // lettore video, il render si fermava su quel pezzo.
              tipo: cs?.video_url ? ("video" as const) : ("immagine" as const),
              taglioDa: Math.round(Math.max(0, c.da ?? 0) * FPS),
              durata: c.dura ? Math.max(1, Math.round(c.dura * FPS)) : durataFrame,
            };
          })(),
        };
      }).filter((s) => s.tipo === "testo" ? !!s.speech : !!s.src || !!s.speech)
    : null;
  if (mont && opts.voceUnica) {
    // Con i sottotitoli spenti le scritte le ha messe chi ha montato (il
    // rifacimento le cronometra sulla presa stessa): dire «stimati» sarebbe falso.
    avvisi.push(`Montaggio custom con la voce unica: la presa era cronometrata sull'ordine naturale delle scene — se hai riordinato o tagliato, i tempi non tornano.${mont.sottotitoli ? " I sottotitoli sono stimati." : ""}`);
  }

  const props = {
    titolo: opts.nome,
    fps: FPS,
    width, height,
    voce: opts.voceUnica ? { src: opts.voceUnica.url, durata: Math.round(opts.voceUnica.durata * FPS) } : null,
    overlay: (mont?.overlay ?? []).map((o) => ({
      testo: o.testo, da: Math.round(o.da * FPS),
      durata: Math.max(6, Math.round((o.a - o.da) * FPS)), pos: o.pos,
      ...(o.x != null && o.y != null ? { x: o.x, y: o.y } : {}),
      ...(o.size != null ? { size: o.size } : {}),
      ...(() => {
        const sf = stileSfondo(o);
        return sf ? { sfondo: { colore: sf.sfondo, padX: sf.padX, padY: sf.padY, raggio: sf.raggio, testo: sf.colore, banda: sf.banda } } : {};
      })(),
    })),
    scene: sceneMontate ?? inFila.map((s) => {
      const durataFrame = Math.max(FPS, Math.round((s.duration_s || 8) * FPS));
      const tipo = s.video_url ? "video" : s.start_image_url ? "immagine" : "testo";
      if (tipo === "testo") {
        avvisi.push(`Scena ${s.idx} (${s.beat ?? "senza beat"}) non ha né clip né frame: diventa una card di testo.`);
      }
      // Con la voce unica i sottotitoli non si stimano: si leggono. Ogni
      // parola ha il suo istante vero, misurato sull'audio generato.
      const conVoce = !!opts.voceUnica && (s.vo_words?.length ?? 0) > 0 && s.vo_start != null;
      const voce = sorgenteVoce(s as unknown as ScenaPerMontaggio);
      const esatte = !conVoce && voce ? sottotitoliEsatti(opts.parole?.[voce], 0, durataFrame / FPS) : [];
      const righe = conVoce
        ? sottotitoliDaVoce(s.vo_words!, s.vo_start!)
        : esatte.length ? esatte : sottotitoli(s.speech ?? "", durataFrame);

      return {
        idx: s.idx,
        beat: s.beat ?? "",
        tipo,
        src: s.video_url ?? s.start_image_url ?? null,
        // Con la presa unica l'audio è uno solo, sopra tutto: le voci per
        // scena non servono più e sovrapporle darebbe due parlati.
        audio: opts.voceUnica ? null : (s.audio_url ?? null),
        taglioDa: 0,
        muto: !!opts.voceUnica || !!s.audio_url,
        durata: conVoce
          ? Math.max(FPS, Math.round(((s.vo_end ?? 0) - (s.vo_start ?? 0)) * FPS))
          : durataFrame,
        speech: (s.speech ?? "").trim(),
        sottotitoli: righe,
        esatti: conVoce || esatte.length > 0,
      };
    }),
  };

  const durataTotale = props.scene.reduce((t, s) => t + s.durata, 0);

  // La musica del montaggio: la traccia del cliente coi due volumi, e gli
  // intervalli di parlato in FRAME. Con la voce unica il parlato copre tutto
  // (la presa non ha buchi dichiarati): la musica resta bassa dall'inizio
  // alla fine, che è comunque il comportamento giusto sotto una narrazione.
  const musica = mont?.musica
    ? {
        src: mont.musica.url,
        volume: mont.musica.volume,
        sottoParlato: mont.musica.sotto_parlato,
        parlato: opts.voceUnica
          ? [{ da: 0, a: durataTotale }]
          : intervalliParlato(mont.segmenti, opts.scene as unknown as ScenaPerMontaggio[])
              .map((iv) => ({ da: Math.round(iv.da * FPS), a: Math.round(iv.a * FPS) })),
      }
    : null;

  const propsCompleti = { ...props, musica, sottotitoliStile: mont?.sottotitoli_stile ?? null };
  const slug = opts.nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "ad";

  const files: Record<string, string> = {
    "props.json": JSON.stringify(propsCompleti, null, 2),

    "package.json": JSON.stringify({
      name: `onyx-${slug}`,
      version: "1.0.0",
      private: true,
      scripts: {
        assets: "node scarica-assets.mjs",
        studio: "remotion studio src/index.ts",
        render: `remotion render src/index.ts Ad out/${slug}.mp4 --props=props.json`,
      },
      dependencies: {
        "@remotion/cli": "^4.0.0",
        remotion: "^4.0.0",
        react: "^18.3.1",
        "react-dom": "^18.3.1",
      },
      devDependencies: { "@types/react": "^18.3.1", typescript: "^5.5.0" },
    }, null, 2),

    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        target: "ES2020", module: "ESNext", moduleResolution: "bundler",
        jsx: "react-jsx", strict: true, esModuleInterop: true, skipLibCheck: true,
        resolveJsonModule: true, noEmit: true,
      },
      include: ["src"],
    }, null, 2),

    "src/index.ts": `import { registerRoot } from "remotion";
import { Root } from "./Root";

registerRoot(Root);
`,

    "src/Root.tsx": `import { Composition } from "remotion";
import { Ad, type Props } from "./Ad";
import props from "../props.json";

// La durata totale non si scrive a mano: è la somma delle scene. Cambi una
// durata in props.json e il video si allunga da solo.
const durata = (props.scene as Props["scene"]).reduce((t, s) => t + s.durata, 0);

export const Root: React.FC = () => (
  <Composition
    id="Ad"
    component={Ad}
    durationInFrames={Math.max(durata, 30)}
    fps={props.fps}
    width={props.width}
    height={props.height}
    defaultProps={props as Props}
  />
);
`,

    "src/Ad.tsx": `import React from "react";
import {
  AbsoluteFill, Audio, Img, OffthreadVideo, Sequence,
  interpolate, useCurrentFrame, useVideoConfig,
} from "remotion";

export type Sottotitolo = { testo: string; da: number; durata: number };
export type Scena = {
  idx: number;
  beat: string;
  tipo: "video" | "immagine" | "testo";
  src: string | null;
  audio: string | null;
  /** il taglio dell'editor: da quale FRAME della clip partire */
  taglioDa?: number;
  /** da quale FRAME della voce separata partire; assente = come il taglio */
  voceDa?: number;
  /** true = la clip va senza il suo audio nativo */
  muto?: boolean;
  durata: number;
  speech: string;
  sottotitoli: Sottotitolo[];
  /** true se i tempi vengono dalla voce vera, non da una stima */
  esatti?: boolean;
  /** true = si entra con una dissolvenza da nero (stacco morbido dell'editor) */
  fade?: boolean;
  /**
   * L'inserto che COPRE questo pezzo: si vede lui, si continua a sentire
   * l'audio di sotto.
   *
   * E' il livello che rende montabile un long form. La clip che copre e'
   * sempre muta: due audio sovrapposti non sono un montaggio, sono un
   * errore che si sente al primo ascolto.
   */
  copertura?: { src: string; tipo?: "video" | "immagine"; taglioDa?: number; durata?: number } | null;
  /** l'avvicinamento dell'editor (1 = com'è): nasconde i tagli nel parlato */
  zoom?: number;
};
export type Voce = { src: string; durata: number } | null;
export type Scritta = {
  testo: string; da: number; durata: number; pos: "alto" | "centro" | "basso";
  x?: number; y?: number; size?: number;
  /** lo sfondo dietro la scritta, gia' risolto in CSS dall'editor: colore
   *  composito, margini e raggio. Arriva calcolato e non ricalcolato qui,
   *  perche' due implementazioni dello stesso riquadro divergono — e la
   *  prima cosa che diverge e' il margine, cioe' l'unica ragione per cui
   *  questo sfondo esiste (coprire un testo inciso nel video). */
  sfondo?: { colore: string; padX: string; padY: string; raggio: number; testo: string; banda: boolean };
};
export type SottStile = { x: number; y: number; size: number; font: string } | null;
/** la musica di sottofondo: si abbassa da sola negli intervalli di parlato */
export type Musica = { src: string; volume: number; sottoParlato: number; parlato: { da: number; a: number }[] } | null;
export type Props = { titolo: string; fps: number; width: number; height: number; scene: Scena[]; voce: Voce; overlay?: Scritta[]; musica?: Musica; sottotitoliStile?: SottStile };

// I sottotitoli sono la parte che fa la differenza sul feed: chi guarda senza
// audio deve poter seguire lo stesso. Grandi, in basso ma non sul bordo, con
// il contorno scuro perché il testo bianco su un frame chiaro sparisce.
const Sottotitoli: React.FC<{ righe: Sottotitolo[]; stile?: SottStile }> = ({ righe, stile }) => {
  const frame = useCurrentFrame();
  const riga = righe.find((r) => frame >= r.da && frame < r.da + r.durata);
  if (!riga) return null;

  const entrata = interpolate(frame - riga.da, [0, 4], [0.9, 1], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  const testoStile: React.CSSProperties = {
    maxWidth: "86%", textAlign: "center",
    fontFamily: stile ? \`\${stile.font}, Inter, Helvetica, Arial, sans-serif\` : "Inter, Helvetica, Arial, sans-serif",
    fontWeight: 800, fontSize: Math.round(74 * (stile?.size ?? 1)), lineHeight: 1.15, color: "#fff",
    textShadow: "0 4px 18px rgba(0,0,0,0.85), 0 0 3px rgba(0,0,0,0.9)",
    letterSpacing: "-0.02em",
  };

  // Con uno stile dell'editor la posizione è un punto (x, y in %): la stessa
  // geometria dell'anteprima, o l'anteprima mentirebbe sul render.
  if (stile) {
    return (
      <AbsoluteFill>
        <div style={{
          position: "absolute", left: \`\${stile.x}%\`, top: \`\${stile.y}%\`,
          transform: \`translate(-50%, -50%) scale(\${entrata})\`,
          ...testoStile, width: "max-content",
        }}>
          {riga.testo}
        </div>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: "14%" }}>
      <div style={{ transform: \`scale(\${entrata})\`, ...testoStile }}>
        {riga.testo}
      </div>
    </AbsoluteFill>
  );
};

// Una scena senza clip non blocca il montaggio: diventa una card di testo.
// Costa zero, e su alcuni beat (elenchi, smentite, numeri) rende meglio di
// una clip generata.
const CardTesto: React.FC<{ scena: Scena }> = ({ scena }) => {
  const frame = useCurrentFrame();
  const su = interpolate(frame, [0, 12], [40, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: "#0b0b12", justifyContent: "center", alignItems: "center", padding: "8%" }}>
      <div
        style={{
          transform: \`translateY(\${su}px)\`,
          fontFamily: "Inter, Helvetica, Arial, sans-serif",
          fontWeight: 800, fontSize: 82, lineHeight: 1.2, color: "#fff", textAlign: "center",
        }}
      >
        {scena.speech || scena.beat}
      </div>
    </AbsoluteFill>
  );
};

// Un'immagine ferma per otto secondi è morta: un lento avvicinamento basta a
// tenerla viva senza sembrare un effetto.
const Immagine: React.FC<{ src: string; durata: number; base?: number }> = ({ src, durata, base = 1 }) => {
  const frame = useCurrentFrame();
  const zoom = base * interpolate(frame, [0, durata], [1, 1.08], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: "#000" }}>
      <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover", transform: \`scale(\${zoom})\` }} />
    </AbsoluteFill>
  );
};

// Le scritte dell'editor: sopra il video, ai tempi del MONTAGGIO. Brevi e
// bianche col contorno, come i sottotitoli — su un frame chiaro spariscono.
const Scritte: React.FC<{ righe: Scritta[] }> = ({ righe }) => (
  <>
    {righe.map((o, i) => {
      const testoStile: React.CSSProperties = {
        maxWidth: "84%", textAlign: "center",
        fontFamily: "Inter, Helvetica, Arial, sans-serif",
        fontWeight: 800, fontSize: Math.round(64 * (o.size ?? 1)), lineHeight: 1.15, color: "#fff",
        textShadow: "0 4px 18px rgba(0,0,0,0.85), 0 0 3px rgba(0,0,0,0.9)",
      };
      // Lo sfondo arriva gia' risolto dall'editor. Con uno sfondo pieno
      // l'ombra del testo non serve piu': su un fondo opaco e' sporcizia.
      if (o.sfondo) {
        testoStile.background = o.sfondo.colore;
        testoStile.padding = \`\${o.sfondo.padY} \${o.sfondo.padX}\`;
        testoStile.borderRadius = o.sfondo.raggio;
        testoStile.color = o.sfondo.testo;
        testoStile.textShadow = "none";
        if (o.sfondo.banda) { testoStile.maxWidth = "100%"; testoStile.width = "100%"; }
      }
      // Posizione libera dell'editor (x, y in %): stessa geometria
      // dell'anteprima. Senza, restano le tre fasce di sempre.
      if (o.x != null && o.y != null) {
        return (
          <Sequence key={i} from={o.da} durationInFrames={o.durata}>
            <AbsoluteFill>
              <div style={{
                position: "absolute", left: o.sfondo?.banda ? 0 : \`\${o.x}%\`, top: \`\${o.y}%\`,
                // La banda e' larga quanto il fotogramma: centrarla anche in
                // orizzontale la spingerebbe fuori schermo per meta' della sua
                // larghezza. E la larghezza va DOPO lo stile, o «max-content»
                // vince sul 100% della banda.
                transform: o.sfondo?.banda ? "translateY(-50%)" : "translate(-50%, -50%)",
                ...testoStile,
                width: o.sfondo?.banda ? "100%" : "max-content",
              }}>
                {o.testo}
              </div>
            </AbsoluteFill>
          </Sequence>
        );
      }
      return (
        <Sequence key={i} from={o.da} durationInFrames={o.durata}>
          <AbsoluteFill style={{
            justifyContent: o.pos === "alto" ? "flex-start" : o.pos === "centro" ? "center" : "flex-end",
            alignItems: "center",
            paddingTop: o.pos === "alto" ? "10%" : 0,
            paddingBottom: o.pos === "basso" ? "26%" : 0,
          }}>
            <div style={testoStile}>{o.testo}</div>
          </AbsoluteFill>
        </Sequence>
      );
    })}
  </>
);

// La dissolvenza da nero: lo stacco morbido dell'editor. Otto frame, poi
// sparisce — è un respiro fra due mondi visivi, non un effetto.
const FadeIn: React.FC = () => {
  const frame = useCurrentFrame();
  const alpha = interpolate(frame, [0, 8], [1, 0], { extrapolateRight: "clamp" });
  if (alpha <= 0) return null;
  return <AbsoluteFill style={{ background: "#000", opacity: alpha }} />;
};

// La musica di sottofondo si ABBASSA sotto il parlato invece di competere
// con la voce: gli intervalli arrivano dai props, calcolati dalla stessa
// funzione che governa l'anteprima — i due devono abbassarla negli stessi
// punti, o l'anteprima mentirebbe sul suono.
const MusicaSotto: React.FC<{ m: NonNullable<Musica> }> = ({ m }) => (
  <Audio
    src={m.src}
    loop
    volume={(f) => (m.parlato.some((iv) => f >= iv.da && f < iv.a) ? m.sottoParlato : m.volume)}
  />
);

export const Ad: React.FC<Props> = ({ scene, voce, overlay, musica, sottotitoliStile }) => {
  const { fps } = useVideoConfig();
  let da = 0;

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {/* La presa unica sta sopra tutto e non si taglia: è lei l'orologio.
          Le clip sotto sono mute e cambiano ai suoi tempi. */}
      {voce ? <Audio src={voce.src} /> : null}
      {musica ? <MusicaSotto m={musica} /> : null}

      {scene.map((s) => {
        const inizio = da;
        da += s.durata;
        return (
          <Sequence key={s.idx} from={inizio} durationInFrames={s.durata}>
            {s.tipo === "video" && s.src ? (
              <OffthreadVideo src={s.src} startFrom={s.taglioDa ?? 0} muted={s.muto === true}
                style={{ width: "100%", height: "100%", objectFit: "cover", transform: s.zoom ? \`scale(\${s.zoom})\` : undefined }} />
            ) : s.tipo === "immagine" && s.src ? (
              <Immagine src={s.src} durata={s.durata} base={s.zoom ?? 1} />
            ) : (
              <CardTesto scena={s} />
            )}

            {/* La copertura: sta SOPRA il video e sotto le scritte, ed e'
                muta per costruzione — l'audio resta quello di sotto. */}
            {s.copertura?.src ? (
              <Sequence from={0} durationInFrames={s.copertura.durata ?? s.durata}>
                {s.copertura.tipo === "immagine" ? (
                  <Immagine src={s.copertura.src} durata={s.copertura.durata ?? s.durata} base={1} />
                ) : (
                  <OffthreadVideo src={s.copertura.src} startFrom={s.copertura.taglioDa ?? 0} muted
                    style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                )}
              </Sequence>
            ) : null}

            {/* La voce separata copre la clip: serve quando il modello video
                ha generato un audio che non ti convince. */}
            {/* Dal punto di taglio: un pezzo dopo un taglio non ricomincia
                la battuta da capo. */}
            {s.audio ? <Audio src={s.audio} startFrom={s.voceDa ?? s.taglioDa ?? 0} /> : null}

            {s.fade ? <FadeIn /> : null}
            <Sottotitoli righe={s.sottotitoli} stile={sottotitoliStile} />
          </Sequence>
        );
      })}
      {overlay?.length ? <Scritte righe={overlay} /> : null}
      {/* fps è dichiarato per chiarezza: le durate in props sono già in frame */}
      <AbsoluteFill style={{ display: "none" }}>{fps}</AbsoluteFill>
    </AbsoluteFill>
  );
};
`,

    "scarica-assets.mjs": `// Gli URL dei provider scadono. Questo porta tutto in locale e riscrive
// props.json sui percorsi scaricati: dopo, il progetto renderizza anche fra
// un mese, e senza rete.
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { basename } from "node:path";

const props = JSON.parse(await readFile("props.json", "utf8"));
await mkdir("public", { recursive: true });

let scaricati = 0, falliti = 0;

async function porta(url, nome) {
  if (!url || url.startsWith("/")) return url;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error("HTTP " + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    const est = (basename(new URL(url).pathname).split(".").pop() || "bin").slice(0, 4);
    const file = \`\${nome}.\${est}\`;
    await writeFile(\`public/\${file}\`, buf);
    scaricati++;
    return file;                    // staticFile() lo risolve da public/
  } catch (e) {
    console.error(\`  ✗ \${nome}: \${e.message}\`);
    falliti++;
    return url;                     // resta remoto: meglio che rompere
  }
}

for (const s of props.scene) {
  const n = String(s.idx).padStart(2, "0");
  if (s.src) s.src = await porta(s.src, \`scena-\${n}\`);
  if (s.audio) s.audio = await porta(s.audio, \`voce-\${n}\`);
  // Anche la clip che COPRE il pezzo (b-roll sopra il parlato): senza,
  // restava un indirizzo remoto che scade e il render non la trovava.
  if (s.copertura?.src) s.copertura.src = await porta(s.copertura.src, \`copertura-\${n}\`);
}
// Anche le tracce di TUTTA l'ad: la voce unica e la musica di sottofondo.
if (props.voce?.src) props.voce.src = await porta(props.voce.src, "voce-unica");
if (props.musica?.src) props.musica.src = await porta(props.musica.src, "musica");

await writeFile("props.json", JSON.stringify(props, null, 2));
console.log(\`\\n\${scaricati} file in public/\${falliti ? \`, \${falliti} non scaricati (restano remoti)\` : ""}\`);
if (falliti) console.log("I file non scaricati potrebbero essere scaduti: rigenerali in wizzadd.ai.");
`,

    "LEGGIMI.md": `# ${opts.nome} — montaggio

Progetto Remotion generato da wizzadd.ai. Il video **non è ancora renderizzato**:
qui c'è tutto il necessario perché lo faccia il tuo computer in un comando.

Durata: **${(durataTotale / FPS).toFixed(1)}s** · ${props.scene.length} scene · ${width}×${height}

## Tre comandi

\`\`\`bash
npm install
npm run assets     # scarica clip e voci in locale (gli URL dei provider scadono)
npm run render     # produce out/${slug}.mp4
\`\`\`

Per vedere il montaggio prima di renderizzare, e spostare le cose a mano:

\`\`\`bash
npm run studio
\`\`\`

## Cosa c'è dentro

- \`props.json\` — le scene: sorgente, durata in frame, speech, sottotitoli già cronometrati. **Modifica questo file per cambiare tempi e testi**: non serve toccare il codice.
- \`src/Ad.tsx\` — il montaggio: clip a pieno schermo, immagini con avvicinamento lento, card di testo per le scene senza materiale, sottotitoli in basso.
- \`scarica-assets.mjs\` — porta tutto in locale.

## I sottotitoli

Sono cronometrati sulla **lunghezza delle parole**, non sull'audio reale: una
parola lunga resta a schermo più a lungo. È un'approssimazione onesta e
gratuita, giusta nella proporzione ma non al fotogramma.

Se ti serve la precisione esatta, trascrivi l'audio con timestamp per parola
(Whisper o ElevenLabs Scribe) e sostituisci i campi \`sottotitoli\` in
\`props.json\`: il formato è \`{ testo, da, durata }\` in frame a ${FPS}fps.

## Da qui in avanti

Il montaggio è codice React: aprilo con Claude Code e chiedi quello che vuoi —
un logo in sovrimpressione, una barra di avanzamento, una X rossa animata sul
punto in cui smentisci un'obiezione, un effetto sonoro sul taglio. Sono tutte
modifiche a \`src/Ad.tsx\`.
${avvisi.length ? `\n## Avvisi\n\n${avvisi.map((a) => `- ${a}`).join("\n")}\n` : ""}`,

    "CLAUDE.md": `# Montaggio di «${opts.nome}»

Progetto Remotion generato da wizzadd.ai. Chi legge questo file sta per modificare
un montaggio già funzionante: non ricostruirlo, estendilo.

## Regole

- \`props.json\` è il dato, \`src/Ad.tsx\` è la forma. Per cambiare tempi, testi o
  ordine si tocca **props.json**; per cambiare come appare, **Ad.tsx**.
- Le durate sono in **frame a ${FPS}fps**. La durata totale della composizione è
  calcolata dalla somma delle scene: non va scritta a mano.
- I sottotitoli sono già cronometrati. Se li rigeneri, mantieni il formato
  \`{ testo, da, durata }\`, con \`da\` cumulativo dall'inizio della scena.
- Prima di renderizzare, esegui \`npm run assets\`: gli URL dei provider scadono
  e un render con le sorgenti remote scadute produce schermate nere senza
  segnalare errori.
- Verifica con \`npm run studio\` prima di \`npm run render\`: il render è lento,
  lo studio è immediato.

## Cose che ha senso aggiungere

- effetti sonori sui tagli (ElevenLabs sound effects, pochi centesimi);
- una X rossa animata sulle obiezioni smentite, una spunta verde sui benefici;
- logo e claim negli ultimi due secondi;
- barra di avanzamento sottile in alto: alza il tempo di visione;
- b-roll al posto di una clip parlata dove il copy descrive una scena.

## Cosa NON fare

- non allungare una scena senza allungare anche i suoi sottotitoli;
- non mettere sottotitoli sopra il 12% inferiore: su Instagram li copre la UI;
- non sostituire \`OffthreadVideo\` con \`Video\`: in render è più lento e perde frame.
`,
  };

  return { files, durataSecondi: durataTotale / FPS, scene: props.scene.length, avvisi: [...new Set(avvisi)] };
}
