// Il segnale di un'ad altrui — la matematica, senza database.
//
// Il numero che conta in un'ad di un competitor NON è quanti like ha: è da
// quanto tempo gira. Nessuno tiene in aria per sei settimane un'inserzione che
// non paga. Ma «da quanto gira» è una misura che si può fare solo guardandola
// più volte, e questo file esiste per dire una cosa sola in modo verificabile:
// **quando quel numero è ancora troppo poco per crederci.**
//
// Puro: nessuna query, nessun I/O, la data di oggi arriva come parametro.
// Prove in `scripts/prova-reftracker.ts`.

/** Sei settimane: oltre, un'inserzione ha superato ogni test del brand. */
export const GIORNI_PILASTRO = 42;
/** Due settimane: ha passato la fase in cui si spegne quasi tutto. */
export const GIORNI_REGGE = 14;
/** Oltre questi giorni senza guardarla, la durata smette di crescere. */
export const GIORNI_STANTIO = 7;

export type Livello = "nuova" | "indizio" | "regge" | "pilastro" | "spenta";

export type Segnale = {
  livello: Livello;
  /** Cosa autorizza a fare, in una riga. */
  perche: string;
  /** Se il numero è una prova o solo un indizio: non si presentano uguali. */
  prova: boolean;
};

/**
 * Che cosa dice questa ad, oggi.
 *
 * Regola ferma: **una sola fotografia non è una durata.** Un'ad aggiunta
 * stamattina ha zero giorni, e zero giorni non significa «appena lanciata» —
 * significa «non l'ho ancora guardata due volte». Chiamarla nuova e non
 * debole è la differenza fra un dato e un'impressione.
 */
export function segnale(a: { giorni: number; avvistamenti: number; attiva: boolean }): Segnale {
  if (!a.attiva) {
    return a.giorni >= GIORNI_REGGE
      ? { livello: "spenta", prova: true, perche: `Spenta dopo ${a.giorni} giorni: ha pagato finché è girata, e il brand l'ha ritirata comunque.` }
      : { livello: "spenta", prova: false, perche: "Spenta presto: probabilmente non funzionava." };
  }
  if (a.avvistamenti < 2) {
    return { livello: "nuova", prova: false, perche: "Vista una volta sola: non dice ancora niente. Rifotografala fra qualche giorno." };
  }
  if (a.giorni >= GIORNI_PILASTRO) {
    return { livello: "pilastro", prova: true, perche: `Gira da ${a.giorni} giorni: è un pilastro del loro account, non un test.` };
  }
  if (a.giorni >= GIORNI_REGGE) {
    return { livello: "regge", prova: true, perche: `Gira da ${a.giorni} giorni: ha passato la fase in cui si spegne quasi tutto.` };
  }
  return { livello: "indizio", prova: false, perche: `Gira da ${a.giorni} giorni: ancora dentro la finestra di test.` };
}

/**
 * Quali ads vanno rifotografate.
 *
 * La longevità non cresce da sola: se non guardi più, `ultima_vista` resta
 * ferma e un'ad che gira da tre mesi continua a dichiararne dieci. È l'unico
 * modo in cui questo tracker può mentire, quindi lo dichiara invece di
 * aspettare che qualcuno se ne accorga.
 */
export function daFotografare<T extends { id: number; ultima_vista: string; attiva: boolean }>(
  ads: T[], oggi: string
): T[] {
  const o = Date.parse(`${oggi}T00:00:00Z`);
  return ads.filter((a) => {
    if (!a.attiva) return false;
    const u = Date.parse(`${a.ultima_vista}T00:00:00Z`);
    if (!Number.isFinite(u) || !Number.isFinite(o)) return false;
    return Math.round((o - u) / 86_400_000) > GIORNI_STANTIO;
  });
}

/**
 * L'angolo che il brand usa davvero.
 *
 * Un angolo visto una volta è un tentativo; visto in sei ads è la strategia. E
 * i giorni contano più delle occorrenze: sei ads da due giorni sono un test in
 * corso, due ads da due mesi sono la cosa che gli sta pagando l'account.
 */
export function angoliOrdinati<T extends { angolo: string; ads: number; giorni_totali: number }>(righe: T[]): T[] {
  return [...righe].sort((a, b) =>
    b.giorni_totali - a.giorni_totali || b.ads - a.ads || a.angolo.localeCompare(b.angolo));
}
