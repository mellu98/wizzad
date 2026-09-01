// Quando la card deve accendersi.
//
// L'effetto è piccolo e la regola no: **ogni interazione accende, tranne
// aggiungere uno spazio**. Uno spazio è la pausa fra due parole, non un
// pensiero nuovo — accendere lì fa lampeggiare la barra a metà di ogni frase,
// e l'effetto smette di voler dire «il motore ti sta seguendo» per diventare
// rumore che si impara a non guardare.
//
// Sta in una funzione pura per la stessa ragione di sempre: è una regola con
// dei casi limite — incollare, cancellare, sostituire una selezione — e messa
// dentro un `onChange` si rompe senza che nessuno se ne accorga, perché un
// bagliore che non parte non produce nessun errore.
//
// Prove in `scripts/prova-scintilla.ts`.

/**
 * Il testo INSERITO fra due versioni, tolti prefisso e suffisso comuni.
 *
 * Non è un diff completo e non serve che lo sia: qui interessa solo cosa è
 * comparso, e su una battitura è sempre un pezzo solo in mezzo.
 */
export function inserito(prima: string, dopo: string): string {
  if (dopo.length <= prima.length) return "";
  let i = 0;
  while (i < prima.length && prima[i] === dopo[i]) i++;
  let j = 0;
  while (
    j < prima.length - i &&
    prima[prima.length - 1 - j] === dopo[dopo.length - 1 - j]
  ) j++;
  return dopo.slice(i, dopo.length - j);
}

/**
 * Questa modifica accende la card?
 *
 * - testo uguale → no, non è successo niente;
 * - si è aggiunto solo spazio (o a capo, o tabulazione) → no;
 * - tutto il resto — una lettera, un incollaggio, una cancellazione → sì.
 *
 * La cancellazione accende di proposito: è un'interazione col motore quanto
 * scrivere, e spegnersi mentre si corregge darebbe la sensazione opposta a
 * quella che serve.
 */
export function scintilla(prima: string, dopo: string): boolean {
  if (prima === dopo) return false;
  const agg = inserito(prima, dopo);
  // Niente di aggiunto = cancellazione o sostituzione più corta: accende.
  if (agg === "") return true;
  return agg.trim() !== "";
}

/**
 * Ogni bagliore parte da un punto diverso.
 *
 * Un'animazione identica ripetuta a ogni tasto si legge come un ciclo, non
 * come una reazione: dopo tre lettere l'occhio la prevede e smette di
 * guardarla. Spostare il punto caldo è ciò che rende «irregolare» una parola
 * vera invece del nome di una classe CSS.
 *
 * `caso` arriva come parametro — la funzione resta pura e la si prova
 * riproducendola, come per la ruota dei premi.
 */
export function puntoCaldo(caso: number): { x: number; y: number } {
  const c = Math.min(0.999999, Math.max(0, caso));
  return {
    // Il punto resta dentro la card e lontano dai bordi corti, dove i due
    // fari fissi stanno già accesi: al centro si vede il movimento.
    x: Math.round((18 + c * 64) * 10) / 10,
    // Poco verticale: la card è bassa e larga, e un punto che sale e scende
    // troppo esce dall'alone invece di illuminarlo.
    y: Math.round((34 + ((c * 7) % 1) * 32) * 10) / 10,
  };
}

/**
 * Fra un bagliore e l'altro passa almeno questo, in millisecondi.
 *
 * Sotto, a velocità di battitura il flash non finisce mai e la card resta
 * accesa fissa — che è il contrario di «reagisce a quello che scrivi». Sopra,
 * le lettere veloci non si vedono più.
 */
export const PAUSA_MS = 90;

/** È passato abbastanza per riaccendere? */
export function puoRiaccendere(ultimo: number, adesso: number, pausa = PAUSA_MS): boolean {
  return adesso - ultimo >= pausa;
}
