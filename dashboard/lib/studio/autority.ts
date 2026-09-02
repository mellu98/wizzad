// Il formato «autority»: una persona che spiega, e sotto la prova.
//
// È l'architettura delle ads divulgative che vendono senza sembrare ads: un
// volto credibile parla dritto in camera per tutta la durata, e ogni volta
// che dice qualcosa di dimostrabile parte un inserto — l'anatomia, la macro,
// il numero. Il parlato non si interrompe: l'inserto ci va SOPRA.
//
// Perché il greenscreen è la scelta giusta e non un vezzo: il parlante
// generato su fondo verde si monta in mezzo schermo, in un angolo, sopra
// l'inserto o dentro una cornice, e la stessa clip serve per tre montaggi
// diversi. Con lo sfondo cotto dentro la clip, quella clip fa una cosa sola.
//
// Le due estetiche restano separate — chi parla in un mondo, le prove in un
// altro — perché è il contrasto a dire «questa è una prova», e perché una
// sezione anatomica in plastilina non dimostra niente.

/** Come si presenta chi parla: cambia il montaggio, non solo l'estetica. */
export type ModoAutority = "greenscreen" | "ambiente";

export function promptParlante(opts: {
  modo: ModoAutority;
  descrizione?: string | null;
  /** Dove si trova, nel modo «ambiente». Senza, ogni posa nasce in una stanza a caso. */
  luogo?: string | null;
  formato: string;
}): string {
  const g = opts.modo === "greenscreen";
  const dove = (opts.luogo ?? "").trim();
  return [
    g
      ? "Full-body or medium shot of the presenter standing against a PURE CHROMA GREEN backdrop (#00b140), evenly lit, no shadows falling on the background."
      : `Medium shot of the presenter in their real environment${dove ? `: ${dove}` : ""}, natural light, shallow depth of field.`,
    opts.descrizione?.trim() ? `Wardrobe and look, identical in every shot: ${opts.descrizione.trim()}.` : "",
    "The subject is centred with clean space around the body, looking straight into the camera, natural authoritative posture.",
    g
      ? "Hard clean edges around hair and shoulders — this footage will be keyed, so no motion blur on the silhouette and no green spill on skin or clothes."
      : "",
    "No text, no captions, no logos, no watermarks.",
    opts.formato === "9:16" ? "Vertical 9:16 framing." : opts.formato === "1:1" ? "Square framing." : "Horizontal framing.",
  ].filter(Boolean).join(" ");
}

/**
 * Il piano di un'ad autority: chi parla, e dove serve la prova.
 *
 * Puro: prende le battute e restituisce cosa creare. Le prove stanno in
 * scripts/prova-autority.ts.
 */
export type BattutaAutority = { speech: string; durata: number; prova: string | null };

export type PianoAutority = {
  scene: { speech: string; durata: number; inserto: string | null }[];
  /** quante clip in tutto: il parlato più gli inserti */
  clip: number;
  avvisi: string[];
};

/** Il massimo che il motore regge per clip. */
const DURATA_MAX = 15;

export function pianoAutority(battute: BattutaAutority[]): PianoAutority {
  const avvisi: string[] = [];
  const scene = battute
    .filter((b) => b.speech.trim())
    .map((b) => ({
      speech: b.speech.trim(),
      durata: Math.min(DURATA_MAX, Math.max(2, Math.round(b.durata) || 6)),
      inserto: b.prova?.trim() || null,
    }));

  // Due inserti di fila si perdono: chi guarda smette di vedere la faccia, e
  // la faccia è quello che rende credibile il resto.
  let consecutivi = 0;
  for (let i = 0; i < scene.length; i++) {
    if (scene[i].inserto) {
      consecutivi++;
      if (consecutivi > 1) {
        scene[i].inserto = null;
        avvisi.push(`Scena ${i + 1}: due inserti di fila — il secondo è stato tolto, si perdeva chi parla.`);
      }
    } else consecutivi = 0;
  }

  const conInserto = scene.filter((s) => s.inserto).length;
  if (scene.length > 0 && conInserto === 0) {
    avvisi.push("Nessuna prova da mostrare: senza inserti questa è un'ad a un volto solo, e va bene — ma il formato autority vive sulla dimostrazione.");
  }
  if (conInserto > scene.length / 2) {
    avvisi.push("Più di metà delle battute ha un inserto: il volto sparisce e con lui l'autorevolezza. Tienine i più forti.");
  }

  return { scene, clip: scene.length + conInserto, avvisi };
}
