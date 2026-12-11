// Lo stato di una scena come lo legge chi lavora, e cosa si può fare su
// quella scena sola (regola 4: rifarne una non tocca le altre).

export type ScenaUI = {
  id: number;
  idx: number;
  speech: string | null;
  prompt: string | null;
  direttive: string | null;
  duration_s: number;
  start_image_url: string | null;
  video_url: string | null;
  audio_url: string | null;
  status: string;
  error: string | null;
  /** emozione del volto (catalogo dello Studio) e riferimenti visivi della scena: opzionali, li legge la scheda avanzata */
  mood?: string | null;
  ref_urls?: string[];
  avatar_id?: number | null;
};

export type Stato = "da_fare" | "frame" | "in_corso" | "pronta" | "errore";

export function statoDi(s: ScenaUI): Stato {
  if (s.status === "generating") return "in_corso";
  if (s.status === "error") return "errore";
  if (s.video_url) return "pronta";
  if (s.start_image_url) return "frame";
  return "da_fare";
}

export const ETICHETTA: Record<Stato, string> = {
  da_fare: "Da fare",
  frame: "Fotogramma pronto",
  in_corso: "In lavorazione",
  pronta: "Pronta",
  errore: "Da rifare",
};

export type Azione = { id: "battuta" | "immagine" | "video"; etichetta: string; spende: boolean; motivo: string | null; nota?: string };

/**
 * Il posto della scena nella ripresa unica: la prima parte parte dal suo
 * fotogramma, l'allungamento parte dalla prima parte già fatta.
 */
export type Ruolo = { ruolo: "base" | "allunga"; baseFatta: boolean; allungaFatto: boolean } | null;

/** Le azioni su questa clip sola. Una che non si può fare dice perché. */
export function azioni(s: ScenaUI, r: Ruolo = null): Azione[] {
  const st = statoDi(s);
  const occupata = st === "in_corso" ? "Sta già lavorando: aspetta che finisca." : null;
  const battuta: Azione = { id: "battuta", etichetta: "Cambia la battuta", spende: false, motivo: occupata };
  if (r?.ruolo === "allunga") {
    return [battuta, {
      id: "video", etichetta: s.video_url ? "Rifai l'allungamento" : "Fai l'allungamento", spende: true,
      motivo: occupata ?? (r.baseFatta ? null : "Prima serve la prima parte della ripresa: l'allungamento parte da lì."),
      nota: "La prima parte non si tocca.",
    }];
  }
  return [
    battuta,
    { id: "immagine", etichetta: s.start_image_url ? "Rifai il fotogramma" : "Fai il fotogramma", spende: true, motivo: occupata },
    {
      id: "video",
      etichetta: r?.ruolo === "base" ? (s.video_url ? "Rifai la ripresa" : "Fai la ripresa") : s.video_url ? "Rifai la clip" : "Fai la clip",
      spende: true,
      motivo: occupata ?? (s.start_image_url ? null : "Prima serve il fotogramma: tiene uguale il volto."),
      nota: r?.ruolo === "base" && r.allungaFatto ? "Poi va rifatto anche l'allungamento, che parte da questa." : undefined,
    },
  ];
}

/** Un'ad fatta prima di wizzad non ha la ricetta del formato: rifarne una
 * clip andrebbe sul motore di default. Lì si guarda e si scarica, non si spende. */
export const MOTIVO_VECCHIA = "Ad fatta prima di wizzad: qui si guarda e si scarica, non si rifà.";
export function soloLettura(az: Azione[], vecchia: boolean): Azione[] {
  return vecchia ? az.map((a) => (a.spende ? { ...a, motivo: MOTIVO_VECCHIA, nota: undefined } : a)) : az;
}

export function avanzamento(scene: ScenaUI[]): { pronte: number; totale: number; tutte: boolean } {
  const pronte = scene.filter((s) => statoDi(s) === "pronta").length;
  return { pronte, totale: scene.length, tutte: scene.length > 0 && pronte === scene.length };
}
