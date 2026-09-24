// Il filo fra un'ad dello Studio e le sue inserzioni su Meta.
//
// File PURO — prove in `scripts/prova-meta-legame.ts`.
//
// La fase dopo (collegare le campagne e farsi dire cosa migliorare, o farsi
// creare le varianti da solo) ha bisogno di una cosa sola per partire: sapere
// quale inserzione è quale ad. Il nome dell'inserzione è l'unico campo che
// passa da Jarvis a Meta e torna indietro senza API, senza token e senza che
// nessuno debba ricordarsi di compilare niente dopo: `meta_entities` lo
// salva già a ogni sincronizzazione.
//
// Quindi il filo si tende OGGI, dal nome: «J66 · Dieci volte meno» è
// l'inserzione dell'ad 66. Le ads caricate da qui in avanti col nome giusto
// saranno già legate il giorno in cui Meta si collega — quelle senza il tag
// resteranno da legare a mano, e questo non si recupera dopo.
//
// Un'etichetta e non un id Meta salvato sul progetto: un'ad dello Studio
// diventa più inserzioni (formati, pubblici, duplicazioni per il test), e
// Meta crea gli id solo dopo il caricamento. Il nome viaggia con ogni copia.

/** Il nome da dare all'inserzione su Meta. */
export function etichettaAd(progettoId: number, nome: string): string {
  const pulito = (nome ?? "").replace(/\s+/g, " ").replace(/[\[\]]/g, "").trim().slice(0, 60);
  return pulito ? `J${progettoId} · ${pulito}` : `J${progettoId}`;
}

/**
 * Il progetto dietro un nome di inserzione, o null.
 *
 * Il tag vale solo come parola intera: «J66» sì, «J66v2» no (non si indovina
 * cosa sia), «AJ66» e «J2EE» no. Se il nome ne porta due diversi, non si
 * sceglie a caso: null — un legame sbagliato attribuisce i numeri di un'ad
 * a un'altra, ed è peggio di nessun legame.
 */
export function progettoDaNomeAd(nome: string | null | undefined): number | null {
  const trovati = new Set<number>();
  const re = /(?:^|[^A-Za-z0-9])J(\d{1,7})(?=[^A-Za-z0-9]|$)/g;
  for (const m of (nome ?? "").matchAll(re)) trovati.add(Number(m[1]));
  return trovati.size === 1 ? [...trovati][0] : null;
}

export type EntitaMeta = { entity_id: string; level: string; name: string | null };

/**
 * Le inserzioni di ogni progetto, dalle righe di `meta_entities`. Solo il
 * livello `ad`: una campagna col tag nel nome non dice quale ad c'è dentro.
 */
export function legamiProgetti(entita: EntitaMeta[]): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const e of entita) {
    if (e.level !== "ad") continue;
    const pid = progettoDaNomeAd(e.name);
    if (pid == null) continue;
    out.set(pid, [...(out.get(pid) ?? []), e.entity_id]);
  }
  return out;
}
