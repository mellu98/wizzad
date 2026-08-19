// Il montaggio: cosa va in scena, in che ordine, tagliato dove.
//
// File PURO — nessuna query, nessun I/O — per la stessa ragione di
// `variante.ts`: da queste funzioni dipende cosa finisce nel video, e una
// decisione così si verifica riproducendola. Attraversa il confine
// client/server: l'anteprima nel browser e il pacchetto Remotion leggono lo
// STESSO documento con le STESSE regole, o l'anteprima mentirebbe sul render.

/** Un pezzo della scaletta: una scena (eventualmente tagliata) o una card di testo. */
export type Segmento =
  | {
      tipo: "scena";
      scena_id: number;
      /** taglio dentro la clip, in secondi dal suo inizio. 0 = dall'inizio */
      da?: number;
      /** fine del taglio in secondi; null/assente = fino in fondo */
      a?: number | null;
      /** true = la clip va muta (resta la voce unica o il silenzio) */
      muta?: boolean;
    }
  | {
      tipo: "testo";
      testo: string;
      durata: number;
    };

export type Overlay = {
  testo: string;
  /** in secondi sul tempo del MONTAGGIO, non della clip */
  da: number;
  a: number;
  pos: "alto" | "centro" | "basso";
};

export type Montaggio = {
  versione: 1;
  segmenti: Segmento[];
  overlay: Overlay[];
  sottotitoli: boolean;
};

export type ScenaPerMontaggio = {
  id: number;
  idx: number;
  beat: string | null;
  speech: string | null;
  duration_s: number;
  video_url: string | null;
  start_image_url: string | null;
  audio_url: string | null;
};

/** Il montaggio di partenza: tutte le scene, in ordine, intere. */
export function montaggioDaScene(scene: ScenaPerMontaggio[]): Montaggio {
  return {
    versione: 1,
    segmenti: scene
      .filter((s) => (s.speech ?? "").trim() || s.video_url || s.start_image_url)
      .sort((a, b) => a.idx - b.idx)
      .map((s) => ({ tipo: "scena", scena_id: s.id })),
    overlay: [],
    sottotitoli: true,
  };
}

/** Quanto dura un segmento, in secondi. La verità sui tagli sta qui, una volta. */
export function durataSegmento(seg: Segmento, scena: ScenaPerMontaggio | null): number {
  if (seg.tipo === "testo") return Math.max(1, Math.min(30, seg.durata || 3));
  const base = Math.max(1, scena?.duration_s || 8);
  const da = Math.max(0, seg.da ?? 0);
  const a = seg.a == null ? base : Math.min(base, seg.a);
  return Math.max(0.2, a - da);
}

/**
 * Ripulisce un montaggio arrivato da fuori — dal browser o dal modello.
 *
 * Nessuno dei due si crede sulla parola: gli id devono esistere fra le scene,
 * i tagli stare dentro la clip, i tempi degli overlay essere ordinati. Un
 * montaggio che punta a una scena eliminata non deve rompere il render fra tre
 * giorni: si scarta il segmento e si dichiara.
 */
export function normalizzaMontaggio(
  grezzo: unknown,
  scene: ScenaPerMontaggio[],
): { montaggio: Montaggio; scartati: string[] } {
  const perId = new Map(scene.map((s) => [s.id, s]));
  const scartati: string[] = [];
  const g = (grezzo ?? {}) as Partial<Montaggio>;

  const segmenti: Segmento[] = [];
  for (const raw of Array.isArray(g.segmenti) ? g.segmenti : []) {
    const s = raw as Segmento;
    if (s?.tipo === "testo") {
      const testo = String((s as { testo?: unknown }).testo ?? "").trim().slice(0, 300);
      if (!testo) { scartati.push("card di testo vuota"); continue; }
      segmenti.push({ tipo: "testo", testo, durata: Math.max(1, Math.min(30, Number(s.durata) || 3)) });
      continue;
    }
    if (s?.tipo === "scena") {
      const scena = perId.get(Number(s.scena_id));
      if (!scena) { scartati.push(`segmento su scena inesistente (${String(s.scena_id)})`); continue; }
      const base = Math.max(1, scena.duration_s || 8);
      const da = Math.min(Math.max(0, Number(s.da) || 0), base - 0.2);
      const aRaw = s.a == null ? null : Number(s.a);
      const a = aRaw == null || !Number.isFinite(aRaw) ? null : Math.min(Math.max(aRaw, da + 0.2), base);
      segmenti.push({ tipo: "scena", scena_id: scena.id, ...(da > 0 ? { da } : {}), ...(a != null && a < base ? { a } : {}), ...(s.muta ? { muta: true } : {}) });
      continue;
    }
    scartati.push("segmento di tipo ignoto");
  }

  const overlay: Overlay[] = [];
  for (const raw of Array.isArray(g.overlay) ? g.overlay : []) {
    const o = raw as Overlay;
    const testo = String(o?.testo ?? "").trim().slice(0, 200);
    const da = Math.max(0, Number(o?.da) || 0);
    const a = Math.max(da + 0.3, Number(o?.a) || da + 3);
    if (!testo) { scartati.push("scritta vuota"); continue; }
    overlay.push({ testo, da, a, pos: o?.pos === "alto" || o?.pos === "centro" ? o.pos : "basso" });
  }

  return {
    montaggio: {
      versione: 1,
      // Un montaggio senza segmenti non è un montaggio: si riparte da tutte le
      // scene invece di consegnare un video vuoto.
      segmenti: segmenti.length ? segmenti : montaggioDaScene(scene).segmenti,
      overlay,
      sottotitoli: g.sottotitoli !== false,
    },
    scartati,
  };
}
