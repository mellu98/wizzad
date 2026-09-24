// Il passamano del copione fra strumenti.
//
// «Trascrivi» → «Riadatta» → «Nuova ad» sono tre pagine, e il testo deve
// arrivare dall'una all'altra senza che qualcuno lo copi e lo incolli: è il
// passaggio in cui si perde la metà di un copione lungo. Un copione di minuti
// non sta in un URL, quindi viaggia nella sessione del browser.
//
// È una comodità, non un archivio: `sessionStorage` può mancare (finestra
// privata, anteprima) o lanciare, e allora la pagina di arrivo si apre vuota
// come sempre. Nessuno stato che conta vive qui.

const CHIAVE = "jarvis:copione";

export function lasciaCopione(testo: string, da: string): void {
  try {
    sessionStorage.setItem(CHIAVE, JSON.stringify({ testo, da, il: Date.now() }));
  } catch { /* senza sessione il testo si incolla a mano */ }
}

/**
 * Prende il copione lasciato da un'altra pagina, e lo toglie: letto una
 * volta, non deve ricomparire nella pagina successiva aperta per altro.
 * Dopo mezz'ora non vale più — è di un altro giro di lavoro.
 */
export function prendiCopione(): { testo: string; da: string } | null {
  try {
    const grezzo = sessionStorage.getItem(CHIAVE);
    if (!grezzo) return null;
    sessionStorage.removeItem(CHIAVE);
    const j = JSON.parse(grezzo) as { testo?: string; da?: string; il?: number };
    if (!j.testo || !j.il || Date.now() - j.il > 30 * 60_000) return null;
    return { testo: j.testo, da: j.da ?? "" };
  } catch {
    return null;
  }
}
