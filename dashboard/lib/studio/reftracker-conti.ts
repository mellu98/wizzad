// Il segnale di un'ad altrui — la matematica, senza database.
//
// Il numero che conta in un'ad di un competitor NON è quanti like ha: è da
// quanto tempo gira. Nessuno tiene in aria per sei settimane un'inserzione che
// non paga. Ma «da quanto gira» è una misura che si può fare solo guardandola
// più volte, e questo file esiste per dire una cosa sola in modo verificabile:
// **quando quel numero è ancora troppo poco per crederci.**
//
// Puro: nessuna query, nessun I/O, la data di oggi arriva come parametro.
// Prove in `scripts/prova-reftracker.ts`.

/** Sei settimane: oltre, un'inserzione ha superato ogni test del brand. */
export const GIORNI_PILASTRO = 42;
/** Due settimane: ha passato la fase in cui si spegne quasi tutto. */
export const GIORNI_REGGE = 14;
/** Oltre questi giorni senza guardarla, la durata smette di crescere. */
export const GIORNI_STANTIO = 7;

export type Livello = "nuova" | "indizio" | "regge" | "pilastro" | "spenta";

export type Segnale = {
  livello: Livello;
  /** Cosa autorizza a fare, in una riga. */
  perche: string;
  /** Se il numero è una prova o solo un indizio: non si presentano uguali. */
  prova: boolean;
};

/**
 * Che cosa dice questa ad, oggi.
 *
 * Regola ferma: **una sola fotografia non è una durata.** Un'ad aggiunta
 * stamattina ha zero giorni, e zero giorni non significa «appena lanciata» —
 * significa «non l'ho ancora guardata due volte». Chiamarla nuova e non
 * debole è la differenza fra un dato e un'impressione.
 */
export function segnale(a: {
  giorni: number; avvistamenti: number; attiva: boolean;
  /**
   * La data di partenza è di Meta (dall'API, o letta sulla pagina dell'ad:
   * «in onda dal…»). Allora la durata è un fatto, non un'inferenza sugli
   * avvistamenti, e una sola fotografia basta a dire che gira ancora.
   */
  certa?: boolean;
}): Segnale {
  if (!a.attiva) {
    return a.giorni >= GIORNI_REGGE
      ? { livello: "spenta", prova: true, perche: `Spenta dopo ${a.giorni} giorni: ha pagato finché è girata, e il brand l'ha ritirata comunque.` }
      : { livello: "spenta", prova: false, perche: "Spenta presto: probabilmente non funzionava." };
  }
  if (a.avvistamenti < 2 && !a.certa) {
    return { livello: "nuova", prova: false, perche: "Vista una volta sola: non dice ancora niente. Rifotografala fra qualche giorno." };
  }
  if (a.giorni >= GIORNI_PILASTRO) {
    return { livello: "pilastro", prova: true, perche: `Gira da ${a.giorni} giorni: è un pilastro del loro account, non un test.` };
  }
  if (a.giorni >= GIORNI_REGGE) {
    return { livello: "regge", prova: true, perche: `Gira da ${a.giorni} giorni: ha passato la fase in cui si spegne quasi tutto.` };
  }
  return { livello: "indizio", prova: false, perche: `Gira da ${a.giorni} giorni: ancora dentro la finestra di test.` };
}

/**
 * Quali ads vanno rifotografate.
 *
 * La longevità non cresce da sola: se non guardi più, `ultima_vista` resta
 * ferma e un'ad che gira da tre mesi continua a dichiararne dieci. È l'unico
 * modo in cui questo tracker può mentire, quindi lo dichiara invece di
 * aspettare che qualcuno se ne accorga.
 */
export function daFotografare<T extends { id: number; ultima_vista: string; attiva: boolean }>(
  ads: T[], oggi: string
): T[] {
  const o = Date.parse(`${oggi}T00:00:00Z`);
  return ads.filter((a) => {
    if (!a.attiva) return false;
    const u = Date.parse(`${a.ultima_vista}T00:00:00Z`);
    if (!Number.isFinite(u) || !Number.isFinite(o)) return false;
    return Math.round((o - u) / 86_400_000) > GIORNI_STANTIO;
  });
}

/**
 * L'angolo che il brand usa davvero.
 *
 * Un angolo visto una volta è un tentativo; visto in sei ads è la strategia. E
 * i giorni contano più delle occorrenze: sei ads da due giorni sono un test in
 * corso, due ads da due mesi sono la cosa che gli sta pagando l'account.
 */
export function angoliOrdinati<T extends { angolo: string; ads: number; giorni_totali: number }>(righe: T[]): T[] {
  return [...righe].sort((a, b) =>
    b.giorni_totali - a.giorni_totali || b.ads - a.ads || a.angolo.localeCompare(b.angolo));
}

// ─────────────────────────────────────────────────────────────
// Diretti, indiretti, riferimenti — e perché non è tassonomia
// ─────────────────────────────────────────────────────────────

export type Relazione = "diretto" | "indiretto" | "riferimento";

export const RELAZIONI: { id: Relazione; nome: string; cosa: string; serve: string }[] = [
  {
    id: "diretto",
    nome: "Concorrente diretto",
    cosa: "Vende la stessa cosa allo stesso cliente.",
    serve: "Si confronta testa a testa: offerta, prezzo, promessa.",
  },
  {
    id: "indiretto",
    nome: "Concorrente indiretto",
    cosa: "Risolve lo stesso problema in un altro modo, o si prende gli stessi soldi.",
    serve: "Non gli copi l'offerta: gli leggi l'angolo. È il modo in cui il cliente inquadra già il problema.",
  },
  {
    id: "riferimento",
    nome: "Riferimento",
    cosa: "Non compete con te: lo segui per come fa le ads.",
    serve: "Vale come mestiere, non come prova: un angolo che funziona in un'altra categoria non è provato nella tua.",
  },
];

export const nomeRelazione = (r: string): string =>
  RELAZIONI.find((x) => x.id === r)?.nome ?? "Concorrente diretto";

/**
 * Dove vive un angolo — ed è la sola ragione per cui vale la pena separare
 * diretti e indiretti.
 *
 * Messi nello stesso conto, un angolo di un indiretto si legge come «angolo
 * provato nella tua categoria». Separati, la stessa riga dice quattro cose
 * diverse, e una sola delle quattro è una scoperta:
 *
 *   * `categoria` — vive fra i diretti E fra gli indiretti: parla del
 *     PROBLEMA, non del prodotto. Funziona, e proprio per questo non
 *     distingue nessuno;
 *   * `posizionamento` — solo fra i diretti: è il terreno dello scontro
 *     frontale, e lo vince chi ha l'offerta migliore, non l'ad migliore;
 *   * `varco` — solo fra gli indiretti: il cliente ce l'ha già in testa e
 *     nella tua categoria non lo usa nessuno. È l'unico che vale come
 *     scoperta;
 *   * `fuori` — solo fra i riferimenti: viene da un'altra categoria, quindi
 *     non è una prova. Si può rubare il mestiere, non l'argomento.
 */
export type TipoArena = "categoria" | "posizionamento" | "varco" | "fuori" | "vuoto";

export type Arena = {
  tipo: TipoArena;
  titolo: string;
  cosa: string;
  mossa: string;
  /** Un varco su una sola ad appena vista non è un varco: è un'ad. */
  solido: boolean;
};

/**
 * La prova minima perché un angolo di un indiretto valga come varco: o due
 * ads distinte, o una che regge da due settimane. Sotto, resta un indizio —
 * e lo dice, invece di promuoversi da solo.
 */
export const ADS_PER_VARCO = 2;

export function arena(r: {
  ads_dirette: number; ads_indirette: number; ads_riferimento: number;
  giorni_max_diretti?: number; giorni_max_indiretti?: number;
}): Arena {
  const d = r.ads_dirette ?? 0;
  const i = r.ads_indirette ?? 0;
  const f = r.ads_riferimento ?? 0;
  const gd = r.giorni_max_diretti ?? 0;
  const gi = r.giorni_max_indiretti ?? 0;

  if (d === 0 && i === 0 && f === 0) {
    return { tipo: "vuoto", titolo: "Nessuna ad", cosa: "Nessuna ad letta porta questo angolo.", mossa: "", solido: false };
  }

  if (d > 0 && i > 0) {
    return {
      tipo: "categoria",
      titolo: "Verità di categoria",
      cosa: `Lo usano sia i diretti (${d}) sia gli indiretti (${i}): parla del problema, non del prodotto.`,
      mossa: "Si può usare, ma non ti distingue: qui si vince sull'esecuzione, non sull'argomento.",
      solido: d >= ADS_PER_VARCO || i >= ADS_PER_VARCO || Math.max(gd, gi) >= GIORNI_REGGE,
    };
  }

  if (d > 0) {
    return {
      tipo: "posizionamento",
      titolo: "Scontro frontale",
      cosa: `Vive solo fra i concorrenti diretti (${d} ad${d > 1 ? "s" : ""}${gd > 0 ? `, la più longeva da ${gd} giorni` : ""}).`,
      mossa: "Usarlo significa competere sullo stesso terreno: lo vince chi ha l'offerta migliore, non l'ad migliore.",
      solido: d >= ADS_PER_VARCO || gd >= GIORNI_REGGE,
    };
  }

  if (i > 0) {
    const solido = i >= ADS_PER_VARCO || gi >= GIORNI_REGGE;
    return {
      tipo: "varco",
      titolo: "Varco",
      cosa: `Lo usano solo gli indiretti (${i} ad${i > 1 ? "s" : ""}${gi > 0 ? `, la più longeva da ${gi} giorni` : ""}): il cliente lo ha già in testa, e nella tua categoria non lo dice nessuno.`,
      mossa: solido
        ? "È il posto da testare per primo: argomento già validato, e nessun diretto ci sta parlando sopra."
        : `Ancora un indizio, non una prova: serve una seconda ad o una che regga ${GIORNI_REGGE} giorni.`,
      solido,
    };
  }

  return {
    tipo: "fuori",
    titolo: "Fuori categoria",
    cosa: `Viene solo da brand di riferimento (${f}), che non competono con te.`,
    mossa: "Si ruba il mestiere — il montaggio, il ritmo — non l'argomento: qui non è una prova.",
    solido: false,
  };
}

/**
 * L'ordine in cui si leggono: prima i varchi solidi (l'unica cosa che non
 * sapevi), poi lo scontro frontale, poi le verità di categoria — e in coda il
 * fuori categoria, che non è una prova.
 *
 * A parità, vince la longevità: un argomento che regge da più tempo ha già
 * passato più test di quello che lo eguaglia da ieri.
 */
const PESO: Record<TipoArena, number> = { varco: 0, posizionamento: 1, categoria: 2, fuori: 3, vuoto: 4 };

export function arenaOrdinata<T extends {
  ads_dirette: number; ads_indirette: number; ads_riferimento: number;
  giorni_max_diretti?: number; giorni_max_indiretti?: number; giorni_max?: number;
}>(righe: T[]): (T & { arena: Arena })[] {
  return righe
    .map((r) => ({ ...r, arena: arena(r) }))
    .sort((a, b) => {
      // Un varco che non è ancora solido scende di un gradino intero, non di
      // mezzo: «forse» non batte «misurato», e mezzo gradino non basta mai a
      // superare il confine fra due categorie. È lo stesso principio di
      // `segnale()` — una fotografia sola non diventa una durata perché è
      // interessante.
      const pa = PESO[a.arena.tipo] + (a.arena.solido ? 0 : 1);
      const pb = PESO[b.arena.tipo] + (b.arena.solido ? 0 : 1);
      if (pa !== pb) return pa - pb;
      return (b.giorni_max ?? 0) - (a.giorni_max ?? 0);
    });
}
