// Le valute: conversione e formato.
//
// Solo funzioni pure — il catalogo coi tassi sta in `billing_valute` e lo
// governa il superadmin, a mano. Niente cambio live: un canone che si muove
// col mercato è un prezzo che nessuno ha promesso.
//
// I coupon restano in percentuale proprio per questo: una percentuale non ha
// valuta, e gli sconti non si rompono quando un tasso viene aggiornato.
//
// Questo file attraversa il confine client/server.

export type Valuta = { codice: string; nome: string; tasso: number; attiva: boolean };

/** Da euro alla valuta scelta, col tasso manuale del catalogo. */
export function converti(eur: number, tasso: number): number {
  return Math.round(eur * tasso * 100) / 100;
}

/**
 * Formato locale della cifra. `Intl` conosce i simboli meglio di qualunque
 * tabella nostra: non se ne mantiene una seconda.
 */
export function formatta(importo: number, codice: string): string {
  try {
    return new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: codice }).format(importo);
  } catch {
    return `${importo.toFixed(2)} ${codice}`;
  }
}

/** Il prezzo in valuta, già formattato. Con tasso mancante si resta in euro. */
export function prezzoIn(eur: number, valuta: string | null | undefined, tasso: number | null | undefined): string {
  if (!valuta || valuta === "EUR" || !tasso) return formatta(eur, "EUR");
  return formatta(converti(eur, tasso), valuta);
}
