// Il tema dell'interfaccia: chiaro o scuro.
//
// Il chiaro è il predefinito: lo Studio si usa di giorno, per ore, e su un
// fondo scuro testo grigio e bordi a 7% di bianco non si leggevano. Lo
// scuro resta una scelta, ed è la stessa pagina con altre variabili: ogni
// colore dell'app passa dai token di `globals.css`, quindi un tema è un
// blocco di variabili e non un secondo foglio di stile.
//
// Il tema vive in un cookie e non nel localStorage: lo legge il server, che
// scrive `data-tema` sull'<html> prima di mandare la pagina. Letto nel
// browser, ogni pagina nascerebbe del colore sbagliato e cambierebbe un
// istante dopo — il lampo bianco su chi lavora al buio.
//
// Puro: nessun cookie letto qui. Prove in `scripts/prova-tema.ts`.

export type Tema = "chiaro" | "scuro";

export const COOKIE_TEMA = "wz_tema";
export const TEMA_PREDEFINITO: Tema = "chiaro";

/** Il tema da un valore di cookie: qualunque cosa non sia «scuro» è chiaro. */
export function temaDa(valore: string | null | undefined): Tema {
  return valore === "scuro" ? "scuro" : TEMA_PREDEFINITO;
}

/** L'altro tema: è quello che il bottone propone. */
export function altroTema(t: Tema): Tema {
  return t === "scuro" ? "chiaro" : "scuro";
}

/** Il cookie da scrivere: un anno, tutto il sito, niente di sensibile dentro. */
export function cookieTema(t: Tema): string {
  return `${COOKIE_TEMA}=${t}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}
