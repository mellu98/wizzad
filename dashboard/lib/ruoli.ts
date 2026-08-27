// Quale ruolo, quando una persona ne ha più d'uno.
//
// File **puro**, prove in `scripts/prova-ruoli.ts`.
//
// Nasce da un bug vero: l'accesso prendeva `membri[0].role` da una query
// senza `order by`. Con un posto solo funziona sempre; con due — la stessa
// email owner su un brand e coach su un altro — il ruolo che ti arriva è
// quello che il database ha restituito per primo, cioè indefinito. Un
// confine che dipende dall'ordine di una query non è un confine.
//
// La regola: **vince il più alto**. È l'unica che non sorprende nessuno, ed
// è già quella che il codice applicava al superadmin come caso speciale.
//
// Conseguenza dichiarata: chi è owner da qualche parte NON può vedere la
// vista del coach col proprio account. Per provarla serve un'identità
// separata — è così in qualunque sistema, e provarlo dall'account
// dell'amministratore darebbe comunque una vista falsa.

export const SCALA = ["superadmin", "owner", "member", "coach", "ospite"] as const;
export type Ruolo = (typeof SCALA)[number];

export function ruoloPiuAlto(ruoli: (string | null | undefined)[]): string | null {
  let vinto: number | null = null;
  for (const r of ruoli) {
    const i = (SCALA as readonly string[]).indexOf((r ?? "").trim().toLowerCase());
    if (i < 0) continue;
    if (vinto === null || i < vinto) vinto = i;
  }
  // Un ruolo che non sta nella scala non è «basso»: è sconosciuto, e non
  // deve diventare il ruolo di nessuno per caso.
  if (vinto !== null) return SCALA[vinto];
  const primo = ruoli.find((r) => (r ?? "").trim());
  return primo ? primo.trim() : null;
}
