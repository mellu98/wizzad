/**
 * I modelli da risviluppare.
 *
 * Un framework dice in che ORDINE le informazioni devono arrivare. Un modello
 * dice da COSA si parte: un video vero che ha già funzionato — un competitor,
 * o uno girato da noi — che si rifà col proprio prodotto e la propria lingua.
 *
 * Le due cose non si sostituiscono: il modello si appoggia a un flow quando
 * ce l'ha, e quando non ce l'ha resta comunque utile perché il video c'è.
 *
 * Questo file è PURO fino alla riga delle query: le regole di quante card
 * vede un piano e di quali sono pronte si provano riproducendole, non
 * guardando la pagina.
 */

export type TipoModello = "organico" | "ads";

export type Modello = {
  id: number;
  brand: string | null;
  tipo: TipoModello;
  nome: string;
  descrizione: string | null;
  video_url: string | null;
  cover_url: string | null;
  fonte: string | null;
  flow: string | null;
  durata_s: number | null;
  tag: string[];
  attivo: boolean;
  sort: number;
};

/** Quante card di ciascun tipo vede un piano. `null` = tutte. */
export type Tetti = { organico: number | null; ads: number | null };

/**
 * Una card è pronta per essere mostrata a un cliente?
 *
 * Il video di riferimento è il punto: senza, la card promette un modello e
 * consegna un titolo. Una card attiva ma senza video è una bozza di chi la
 * cura, non un'offerta — e va vista da lui, non dal cliente.
 */
export function pronta(m: Pick<Modello, "attivo" | "video_url">): boolean {
  return m.attivo && !!m.video_url && m.video_url.trim() !== "";
}

/**
 * Le card che questo piano vede, per tipo, già tagliate al tetto.
 *
 * L'ordine è quello di `sort` e poi di `id`: deterministico, perché un
 * cliente che apre la pagina due volte deve vedere le stesse quindici card.
 * Se fossero in ordine casuale, «quel modello di ieri» non si ritroverebbe.
 *
 * Il taglio prende le PRIME, non le migliori: chi cura decide l'ordine, e
 * quello che sta sopra è quello che vuole far vedere per primo. Un piano che
 * mostrasse un sottoinsieme a caso renderebbe l'ordinamento inutile.
 */
export function vetrina(tutti: Modello[], tipo: TipoModello, tetto: number | null): Modello[] {
  const filtrati = tutti
    .filter((m) => m.tipo === tipo && pronta(m))
    .sort((a, b) => (a.sort - b.sort) || (a.id - b.id));
  return tetto == null ? filtrati : filtrati.slice(0, Math.max(0, tetto));
}

/**
 * Quante ne restano fuori dal piano. Serve a dirlo, non a nasconderlo:
 * «altre 85 con il piano superiore» è un'informazione, «non le vedi» è un muro.
 */
export function oltreIlTetto(tutti: Modello[], tipo: TipoModello, tetto: number | null): number {
  if (tetto == null) return 0;
  const disponibili = tutti.filter((m) => m.tipo === tipo && pronta(m)).length;
  return Math.max(0, disponibili - tetto);
}

/**
 * Il catalogo di un brand: le sue card più quelle di piattaforma.
 *
 * A parità di nome vince la sua — stessa regola degli stili, e per la stessa
 * ragione: chi si è scritto un modello suo non vuole vederselo scavalcare da
 * quello generico ogni volta che il catalogo di piattaforma cresce.
 */
export function unisci(piattaforma: Modello[], delBrand: Modello[]): Modello[] {
  const perNome = new Map<string, Modello>();
  for (const m of piattaforma) perNome.set(`${m.tipo}::${m.nome.toLowerCase()}`, m);
  for (const m of delBrand) perNome.set(`${m.tipo}::${m.nome.toLowerCase()}`, m);
  return [...perNome.values()];
}

/** I tetti di un piano, con i valori sciolti che arrivano dal database. */
export function tettiDelPiano(p: { max_modelli_organici?: number | null; max_modelli_ads?: number | null } | null): Tetti {
  return {
    organico: p?.max_modelli_organici ?? null,
    ads: p?.max_modelli_ads ?? null,
  };
}
