// Il testo che finisce DENTRO l'immagine, e la lingua che lo scrive.
//
// Su una statica il testo non è una didascalia: è l'ad. Un hook con una
// lettera storta non si pubblica, e il punto in cui i motori sbagliano non è
// quello che si immagina — non le lettere, ma la PUNTEGGIATURA TIPOGRAFICA:
// l'apostrofo curvo, le virgolette basse, i puntini di sospensione, il trattino
// lungo. Sono caratteri che nella nostra scrittura arrivano dai correttori
// automatici senza che nessuno li digiti, e che il modello rende come glifi
// diversi o come rettangoli vuoti.
//
// Due regole diverse per due problemi diversi, ed è la distinzione che conta:
//
//   1. la punteggiatura tipografica si NORMALIZZA. «perché» con l'apostrofo
//      curvo e con quello dritto sono la stessa parola: sostituirlo non tocca
//      quello che c'è scritto, e toglie un modo di sbagliare;
//   2. gli accenti NON si toccano. «perche'» non è italiano, è un ripiego da
//      tastiera anni Novanta, e in un'ad si legge come un errore di chi l'ha
//      scritta. Gli accenti restano e si DICHIARANO — al modello, perché li
//      scriva come sono, e a chi guarda il risultato, perché li verifichi.
//
// Puro: nessuna query, nessun I/O. Prove in `scripts/prova-testo-immagine.ts`.

/** Le sostituzioni sicure: cambiano il glifo, non la parola. */
const TIPOGRAFICI: [RegExp, string][] = [
  [/[‘’‚‛′]/g, "'"],   // apostrofi e virgolette singole curve
  [/[“”„‟″]/g, '"'],   // virgolette doppie curve
  [/[«»]/g, '"'],                     // caporali « »
  [/…/g, "..."],                           // puntini di sospensione
  [/[–—―]/g, "-"],               // trattini en/em
  [/ /g, " "],                             // spazio unificatore
  [/[​-‍﻿]/g, ""],               // spazi a larghezza zero
];

/** Le vocali accentate dell'italiano, più quelle delle altre lingue latine. */
const ACCENTATE = /[àáâäãèéêëìíîïòóôöõùúûüçñÀÁÂÄÃÈÉÊËÌÍÎÏÒÓÔÖÕÙÚÛÜÇÑ]/g;

/**
 * Il testo pronto per finire in un'immagine.
 *
 * Tocca solo i glifi che non cambiano la parola. Quello che resta — accenti
 * compresi — è esattamente quello che deve comparire.
 */
export function normalizzaPerImmagine(testo: string): string {
  let t = String(testo ?? "");
  for (const [re, con] of TIPOGRAFICI) t = t.replace(re, con);
  return t.replace(/[ \t]+/g, " ").trim();
}

export type RischioTesto = {
  /** il testo già normalizzato: è quello che va nel prompt */
  testo: string;
  /** i caratteri tipografici sostituiti, con il loro rimpiazzo */
  sostituiti: { da: string; a: string }[];
  /** le lettere accentate rimaste: restano, ma vanno verificate a occhio */
  accenti: string[];
  /** una riga per chi guarda, o null se non c'è niente da dire */
  avviso: string | null;
};

/**
 * Cosa può andare storto in questo testo, prima di pagare l'immagine.
 *
 * Non blocca niente: un avviso che ferma il lavoro su un rischio si impara a
 * scavalcare. Dice cosa è stato sistemato da solo e cosa va guardato.
 */
export function rischiTesto(testo: string): RischioTesto {
  const originale = String(testo ?? "");
  const testoOk = normalizzaPerImmagine(originale);

  const sostituiti: { da: string; a: string }[] = [];
  for (const [re, con] of TIPOGRAFICI) {
    const trovati = originale.match(new RegExp(re.source, "g"));
    if (!trovati) continue;
    for (const c of new Set(trovati)) sostituiti.push({ da: c, a: con });
  }

  const accenti = [...new Set(testoOk.match(ACCENTATE) ?? [])];

  const parti: string[] = [];
  if (sostituiti.length) {
    parti.push(`punteggiatura sistemata (${sostituiti.map((s) => `${s.da}→${s.a === " " ? "spazio" : s.a}`).join(", ")}): i caratteri tipografici escono spesso storti`);
  }
  if (accenti.length) {
    parti.push(`accenti da verificare nell'immagine: ${accenti.join(", ")} — restano come sono, ma è il punto in cui i motori sbagliano`);
  }
  return { testo: testoOk, sostituiti, accenti, avviso: parti.length ? parti.join("; ") : null };
}

/**
 * La riga da mettere nel prompt quando il testo porta accenti.
 *
 * Dire «scrivi gli accenti» non basta: il modello li vede come decorazione.
 * Elencare i caratteri esatti, uno per uno, è quello che li fa comparire.
 * Vuota quando non ci sono accenti: una riga in più nel prompt è spazio in
 * meno per la scena.
 */
export function istruzioneAccenti(testi: string[]): string {
  const accenti = [...new Set(testi.join(" ").match(ACCENTATE) ?? [])];
  if (accenti.length === 0) return "";
  return `These exact accented characters must appear, drawn correctly and not replaced by their unaccented letter: ${accenti.join(" ")}.`;
}
