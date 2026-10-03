// La scelta del brand attivo — pura, nessun cookie, nessuna query.
//
// Il confine fra profili si decide qui: con quale brand lavora chi è
// collegato. Il cookie è una preferenza, il biglietto firmato è il permesso;
// questa funzione mette insieme le due cose e non ha eccezioni nascoste.
//
// Prove in `scripts/prova-brand-conti.ts`.

/** Un brand che non esiste: ogni lettura torna vuota, ogni scrittura fallisce. */
export const NESSUN_BRAND = "_nessuno";

export const slugValido = (v: string | undefined | null): v is string =>
  !!v && /^[a-z0-9_-]{1,32}$/.test(v);

/**
 * Il brand con cui si lavora.
 *
 * - `consentiti === null` è il superadmin (o l'ambiente senza accesso): vale
 *   il cookie, se è uno slug sensato, altrimenti il predefinito;
 * - un brand chiesto e tuo → quello;
 * - un brand chiesto e non tuo → il primo dei tuoi, senza errore: non si
 *   conferma nemmeno che l'altro esiste;
 * - **nessun brand tuo → nessun brand.** Prima si ricadeva sul predefinito
 *   (ONYX): una sessione senza posti vedeva le ads, le clip e la Bibbia di
 *   ONYX. Ora vede una libreria vuota, che è la verità.
 */
export function sceltaBrand(richiesto: string | null | undefined, consentiti: string[] | null, predefinito: string): string {
  if (consentiti === null) return slugValido(richiesto) ? richiesto : predefinito;
  const miei = consentiti.filter(slugValido);
  if (slugValido(richiesto) && miei.includes(richiesto)) return richiesto;
  return miei[0] ?? NESSUN_BRAND;
}
