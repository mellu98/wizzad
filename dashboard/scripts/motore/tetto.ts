// Il tetto AI del brand nel motore: quanto vale di solito e come si alza, in modo
// dichiarato. Solo funzioni pure, con le prove in `scripts/prova-motore-tetto.ts`.
//
// «prepara» riscrive il tetto del brand a ogni lancio (prepara.sql: daily_cap e
// weekly_cap = tetto). Senza una via dichiarata per alzarlo, un tetto superato
// fermava il ritratto, e un tetto alzato a mano veniva rimesso a 7 € al lancio
// dopo. `--tetto N` è quella via: vale solo per «prepara» e solo nel vero, e il
// valore sta fra 0,01 e TETTO_MAX_EUR. Chi lo alza lo rimette a 7 € a fine lavoro
// rilanciando «prepara --vero» senza --tetto (su una cartella già preparata non
// crea né spende niente).

/** Il tetto del brand nella prova finta: la rete è chiusa, non si spende niente. */
export const TETTO_FINTO_EUR = 50;
/** Il tetto del brand nel vero, di solito. */
export const TETTO_VERO_EUR = 7;
/** Il più alto che --tetto accetta: un refuso («200» per «20») non deve aprire il conto. */
export const TETTO_MAX_EUR = 25;

/** Il valore di --tetto: euro, con al massimo due decimali, da 0,01 a TETTO_MAX_EUR. */
export function leggiTetto(testo: string | undefined): number {
  const t = (testo ?? "").trim().replace(",", ".");
  const n = /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : Number.NaN;
  if (!Number.isFinite(n) || n < 0.01 || n > TETTO_MAX_EUR) {
    throw new Error(`--tetto vuole un importo in euro da 0,01 a ${TETTO_MAX_EUR}, con al massimo due decimali (ricevuto «${testo ?? ""}»)`);
  }
  return n;
}

/**
 * Il tetto che il motore scrive sul brand: quello di sempre, o quello chiesto con
 * --tetto. La richiesta si ferma con un messaggio se non è per «prepara» o se non
 * è nel vero, perché è lì, e solo lì, che il tetto si scrive e che si spende.
 */
export function tettoDelBrand(comando: string, vero: boolean, richiesto: number | null): number {
  if (richiesto !== null) {
    if (comando !== "prepara") throw new Error("--tetto vale solo per «prepara»: è lì che il tetto del brand si scrive.");
    if (!vero) throw new Error("--tetto vale solo con --vero: nella prova finta il tetto è fisso e non si spende niente.");
    return richiesto;
  }
  return vero ? TETTO_VERO_EUR : TETTO_FINTO_EUR;
}
