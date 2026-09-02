// Quando il piano morde, dire QUALE piano lo alza.
//
// «Tetto raggiunto» è un vicolo cieco se non dice la leva. La leva, quando
// il tetto è quello del piano, è un piano più alto — e va detto con i
// numeri: da quanto a quanto, a che prezzo. Un invito a «fare upgrade»
// senza il numero è pubblicità; con il numero è un'informazione.
//
// Funzione pura: riceve i piani, restituisce il suggerimento o null. Le
// prove stanno in `scripts/prova-piani-upgrade.ts`.

export type PianoRiga = {
  slug: string; nome: string; prezzo_mese: number; tetto_ai: number | null;
  attivo: boolean; pubblico: boolean; gratuito?: boolean;
};

export type Suggerimento = {
  slug: string; nome: string; prezzo_mese: number;
  /** da → a, nella stessa unità del tetto del piano */
  da: number; a: number;
  testo: string;
};

/**
 * Il piano pubblico più economico che alza il tetto rispetto a quello
 * attuale. `null` quando non esiste (già al massimo, piano privato, piano
 * senza tetto dichiarato): meglio nessun consiglio di un consiglio a vuoto.
 */
export function pianoSuperiore(piani: PianoRiga[], attualeSlug: string | null | undefined): Suggerimento | null {
  const attuale = piani.find((p) => p.slug === attualeSlug);
  if (!attuale || attuale.tetto_ai == null) return null;
  const candidati = piani
    .filter((p) => p.attivo && p.pubblico && !p.gratuito && p.tetto_ai != null && p.tetto_ai > (attuale.tetto_ai as number) && p.prezzo_mese > attuale.prezzo_mese)
    .sort((a, b) => a.prezzo_mese - b.prezzo_mese);
  const p = candidati[0];
  if (!p) return null;
  const fmt = (n: number) => n.toFixed(n % 1 === 0 ? 0 : 2).replace(".", ",");
  return {
    slug: p.slug, nome: p.nome, prezzo_mese: p.prezzo_mese,
    da: attuale.tetto_ai as number, a: p.tetto_ai as number,
    testo: `Con il piano «${p.nome}» (${fmt(p.prezzo_mese)} €/mese) il tetto AI passa da ${fmt(attuale.tetto_ai as number)} a ${fmt(p.tetto_ai as number)} €: Impostazioni → Cambia piano.`,
  };
}
