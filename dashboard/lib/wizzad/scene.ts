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

export type Azione = { id: "battuta" | "immagine" | "video"; etichetta: string; spende: boolean; motivo: string | null };

/** Le azioni su questa clip sola. Una che non si può fare dice perché. */
export function azioni(s: ScenaUI): Azione[] {
  const st = statoDi(s);
  const occupata = st === "in_corso" ? "Sta già lavorando: aspetta che finisca." : null;
  return [
    { id: "battuta", etichetta: "Cambia la battuta", spende: false, motivo: occupata },
    { id: "immagine", etichetta: s.start_image_url ? "Rifai il fotogramma" : "Fai il fotogramma", spende: true, motivo: occupata },
    {
      id: "video", etichetta: s.video_url ? "Rifai la clip" : "Fai la clip", spende: true,
      motivo: occupata ?? (s.start_image_url ? null : "Prima serve il fotogramma: tiene uguale il volto."),
    },
  ];
}

export function avanzamento(scene: ScenaUI[]): { pronte: number; totale: number; tutte: boolean } {
  const pronte = scene.filter((s) => statoDi(s) === "pronta").length;
  return { pronte, totale: scene.length, tutte: scene.length > 0 && pronte === scene.length };
}
