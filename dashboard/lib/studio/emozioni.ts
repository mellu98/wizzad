// Le emozioni della scena.
//
// «Esausto» non si ottiene scrivendo "exhausted" e basta: il modello vuole i
// SINTOMI — palpebre pesanti, spalle crollate, movimenti lenti. Ogni voce del
// catalogo è l'emozione tradotta in espressione facciale + linguaggio del
// corpo, in inglese, già pronta per immagine e clip. Il default è neutro:
// nessuna iniezione, la regia comanda da sola.

export type Emozione = {
  id: string;
  label: string;
  gruppo: "negativa" | "positiva";
  /** il frammento che entra nel prompt: espressione + corpo, in inglese */
  prompt: string;
};

export const EMOZIONI: Emozione[] = [
  // ── Negative: il problema si deve VEDERE addosso ──────────────────────────
  { id: "esausto", label: "😩 Esausto", gruppo: "negativa",
    prompt: "utterly exhausted: heavy drooping eyelids, dark circles under the eyes, slack facial muscles, slumped shoulders, slow drained movements, barely holding themselves up" },
  { id: "stanco", label: "🥱 Stanco", gruppo: "negativa",
    prompt: "visibly tired: soft unfocused gaze, occasional slow blink, shoulders slightly dropped, sluggish posture, suppressing a yawn" },
  { id: "frustrato", label: "😤 Frustrato", gruppo: "negativa",
    prompt: "frustrated: tight jaw, furrowed brow, sharp exhale through the nose, tense hands, small abrupt movements of irritation" },
  { id: "stressato", label: "😰 Stressato", gruppo: "negativa",
    prompt: "stressed and overwhelmed: tense forehead, shallow quick breathing, restless fidgeting hands, hunched defensive posture" },
  { id: "preoccupato", label: "😟 Preoccupato", gruppo: "negativa",
    prompt: "worried: raised inner eyebrows, tight lips, distant anxious gaze, self-soothing gestures like touching the neck or rubbing hands" },
  { id: "triste", label: "😞 Abbattuto", gruppo: "negativa",
    prompt: "dejected: downcast eyes, corners of the mouth pulled down, collapsed chest posture, slow heavy movements, sighing" },
  { id: "scettico", label: "🤨 Scettico", gruppo: "negativa",
    prompt: "skeptical: one raised eyebrow, slight head tilt, arms crossed, half-smile of doubt, evaluating gaze" },
  { id: "sofferente", label: "😖 Sofferente", gruppo: "negativa",
    prompt: "in discomfort: winced eyes, clenched jaw, a hand instinctively moving toward the source of pain, guarded stiff posture" },

  // ── Positive: la soluzione si deve VEDERE addosso ─────────────────────────
  { id: "riposato", label: "😌 Riposato", gruppo: "positiva",
    prompt: "well-rested and fresh: bright open eyes, relaxed facial muscles, healthy skin tone, upright easy posture, calm unhurried movements" },
  { id: "sollevato", label: "😮‍💨 Sollevato", gruppo: "positiva",
    prompt: "deeply relieved: releasing a long-held breath, shoulders dropping from tension into ease, softening face, grateful faint smile" },
  { id: "felice", label: "😄 Felice", gruppo: "positiva",
    prompt: "genuinely happy: warm authentic smile reaching the eyes (crow's feet), lifted cheeks, open expansive body language, light movements" },
  { id: "fiducioso", label: "😎 Fiducioso", gruppo: "positiva",
    prompt: "confident: steady direct gaze, chin slightly raised, grounded stance, deliberate calm gestures, relaxed assured half-smile" },
  { id: "energico", label: "⚡ Energico", gruppo: "positiva",
    prompt: "energized: alert sparkling eyes, animated expressive face, quick springy movements, forward-leaning engaged posture" },
  { id: "sereno", label: "🧘 Sereno", gruppo: "positiva",
    prompt: "serene and at peace: soft relaxed gaze, gentle natural smile, slow even breathing, completely unclenched posture" },
  { id: "orgoglioso", label: "🏆 Orgoglioso", gruppo: "positiva",
    prompt: "quietly proud: chest slightly lifted, satisfied knowing smile, composed posture of someone who earned the result" },
  { id: "entusiasta", label: "🤩 Entusiasta", gruppo: "positiva",
    prompt: "enthusiastic: wide bright eyes, big open smile, expressive hand gestures, barely-contained excitement in the whole body" },
];

export function emozioneById(id: string | null | undefined): Emozione | null {
  if (!id) return null;
  return EMOZIONI.find((e) => e.id === id) ?? null;
}

/** Il frammento per il prompt, o null se neutro. Ripete l'istruzione chiave:
 *  l'emozione deve leggersi su viso E corpo, non essere una didascalia. */
export function promptEmozione(id: string | null | undefined): string | null {
  const e = emozioneById(id);
  if (!e) return null;
  return `Emotional state — ${e.prompt}. The emotion must read clearly on the face and in the body language, not as a caption.`;
}
