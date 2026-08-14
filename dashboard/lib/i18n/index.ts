import { dizionario } from "./voci";
import { LINGUA_DEFAULT, LINGUE } from "@/lib/lingue";

// La traduzione dell'interfaccia.
//
// Una funzione sola, `t(testo)`, che prende l'italiano e restituisce la lingua
// scelta. Se quella stringa non è ancora tradotta esce l'italiano: una parte
// non tradotta resta leggibile invece di diventare un codice.
//
// Non c'è libreria: `t` è una lookup su un oggetto e il dizionario di una
// lingua sta in pochi kilobyte. Una dipendenza di i18n qui porterebbe
// namespace, plurali e caricamento asincrono per risolvere problemi che questa
// interfaccia non ha.

export type T = (testo: string) => string;

export const traduci = (id: string): T => {
  const d = dizionario(id);
  return (testo: string) => d[testo] ?? testo;
};

export const linguaValida = (id: string | null | undefined): string =>
  LINGUE.some((l) => l.id === id) ? (id as string) : LINGUA_DEFAULT;

/** Il codice per l'attributo `lang` dell'HTML: conta per screen reader e traduttori. */
export const tagHtml = (id: string): string => LINGUE.find((l) => l.id === id)?.locale ?? "it-IT";

export { dizionario, copertura } from "./voci";
