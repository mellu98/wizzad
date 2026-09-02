// Da dove viene la VOCE di una clip parlata.
//
// Misurato sui dati veri: 486 scene parlate su 491 passavano dall'audio
// nativo del modello video (Kling 3.0, `sound: true`). In inglese quella voce
// è buona; in italiano no — pronuncia storpiata, cadenza da lettura, e una
// voce diversa a ogni clip. La strada che rende la voce italiana buona
// esisteva già (ElevenLabs legge la battuta, il lip-sync rifà le labbra) ma
// era un'opzione da scegliere a mano, ed è stata scelta due volte.
//
// Qui la scelta diventa una regola: **la lingua è forzata dall'audio, non dal
// prompt**. Un modello video a cui si scrive «in ITALIAN» può ignorarlo; un
// file audio in italiano non si può fraintendere. Il modello video fa quello
// che fa bene — la recitazione, i gesti, il ritmo — e la voce arriva da un
// motore vocale con una voce italiana vera.
//
// Tre strade, più la muta:
//
//   - `nativa`: la clip nasce con la voce del modello video. Va bene in
//     inglese, e per l'oggetto parlante (il lip-sync lavora su volti umani);
//   - `doppiata`: la clip nasce nativa, poi ElevenLabs legge la battuta con
//     la voce del brand e il lip-sync sostituisce voce e labbra. La
//     recitazione resta quella del modello video, la lingua è garantita.
//     Costa una generazione di lip-sync in più (~0,10 €) e qualche minuto;
//   - `voce`: la clip nasce DALLA voce (audio-first, InfiniTalk). È la scelta
//     esplicita del CEO, non un default: si è misurata poco.
//
// Le regole, in ordine di forza: una scelta esplicita vince sempre; il muto
// resta muto; in automatico decide la lingua. Se ElevenLabs non è collegato
// non si inventa una voce: si torna alla nativa e lo si DICHIARA.
//
// Funzione pura: nessuna query. Le prove stanno in `scripts/prova-strada-audio.ts`.

/** Le lingue in cui la voce nativa del modello video è abbastanza buona da non doppiare. */
export const LINGUE_NATIVE_BUONE: readonly string[] = ["en"];

export type Strada = "nativa" | "doppiata" | "voce" | "muta";

export type EsitoStrada = {
  strada: Strada;
  /** perché, detto a chi guarda */
  motivo: string;
  /** cosa il CEO deve sapere prima che parta — solo quando serve */
  avviso: string | null;
};

export function stradaAudio(i: {
  /** lingua del progetto (id di `lib/lingue.ts`) */
  lingua: string;
  /** `studio_scenes.audio_mode`: auto | parlata | voce | muta */
  modo: string | null | undefined;
  /** c'è una battuta e la clip deve dirla */
  parla: boolean;
  /** è un volto umano (il lip-sync non lavora su oggetti) */
  voltoUmano: boolean;
  /** ElevenLabs è collegato per questo brand */
  elevenPronto: boolean;
  /** è un inserto (b-roll): non parla mai */
  inserto: boolean;
}): EsitoStrada {
  const modo = String(i.modo ?? "auto");
  if (i.inserto || modo === "muta" || !i.parla) {
    return { strada: "muta", motivo: i.inserto ? "è un inserto: non parla" : "la clip è muta", avviso: null };
  }
  if (modo === "voce") {
    return {
      strada: "voce",
      motivo: "scelta esplicita: la clip nasce dalla voce (audio-first)",
      avviso: i.elevenPronto ? null : "Con «voce standard» serve ElevenLabs collegato: senza, la clip non parte.",
    };
  }
  if (modo === "parlata") {
    return { strada: "nativa", motivo: "scelta esplicita: voce nativa del modello video", avviso: null };
  }
  // automatico
  if (!i.voltoUmano) {
    return {
      strada: "nativa",
      motivo: "oggetto parlante: il lip-sync lavora su volti umani",
      avviso: LINGUE_NATIVE_BUONE.includes(i.lingua) ? null : "La voce e la pronuncia sono quelle del modello video: su un oggetto parlante non si può doppiare.",
    };
  }
  if (LINGUE_NATIVE_BUONE.includes(i.lingua)) {
    return { strada: "nativa", motivo: "in inglese la voce nativa del modello video è buona", avviso: null };
  }
  if (!i.elevenPronto) {
    return {
      strada: "nativa",
      motivo: "ElevenLabs non è collegato: resta la voce del modello video",
      avviso: "La voce di questa clip è quella del modello video, che in questa lingua non è buona. Collega ElevenLabs in Integrazioni e le clip nuove verranno doppiate con la voce del brand.",
    };
  }
  return {
    strada: "doppiata",
    motivo: "la lingua non è l'inglese: la clip nasce nativa e viene ridoppiata con la voce del brand",
    avviso: "La clip nasce con la voce del modello video e poi viene ridoppiata con la voce del brand (una generazione di lip-sync in più): finché il ridoppio non arriva la scena resta «da ridoppiare».",
  };
}
