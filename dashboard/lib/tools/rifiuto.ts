// Riconoscere una risposta che non è il lavoro.
//
// File PURO — nessuna query, nessun I/O — e le prove stanno in
// `scripts/prova-rifiuto.ts`.
//
// Un tool che chiede di riscrivere l'ad di un concorrente, di smontare un
// advertorial o di leggere le recensioni altrui ogni tanto riceve indietro
// non il pezzo ma una spiegazione del perché non si può fare. Non è un
// errore: la chiamata è riuscita, il costo è stato pagato, la riga di
// `tool_runs` dice `done`. Semplicemente al posto del lavoro c'è un paragrafo
// che comincia con «Non posso».
//
// Per chi preme il bottone è la forma peggiore di guasto, perché sembra una
// risposta. E la cura non è togliere il controllo: è **riprovare una volta**
// dicendo al modello cosa sta davvero producendo — un pezzo originale per un
// altro brand, non la copia di niente.
//
// ── Perché il riconoscimento è così conservativo ───────────────────────────
//
// «Non posso» compare legittimamente dentro un copy: è una delle frasi più
// usate da un cliente che descrive il suo problema («non posso più dormire
// così»). Scambiarla per un rifiuto significherebbe ripagare una generazione
// riuscita, e — peggio — buttare il pezzo giusto.
//
// Quindi servono DUE condizioni insieme, e la prima fa quasi tutto il lavoro:
// un rifiuto è **corto** (nessuno spiega un rifiuto in tremila caratteri),
// e la formula sta **all'inizio**, perché è la prima cosa che il modello
// dice. Un deliverable non è mai corto: i tool di questo catalogo chiedono
// copioni, lettere e pagine.

/** Sopra questa lunghezza non si giudica più: è materiale, non una scusa. */
export const CORTO = 1200;

/**
 * Quanti caratteri d'apertura si guardano.
 *
 * Un rifiuto è la PRIMA cosa che il modello dice: sta nella prima frase, al
 * massimo nella seconda. Guardare più in là comincia a pescare le note oneste
 * di fine pezzo — «questo dato non posso confermarlo» — che sono il contrario
 * di un rifiuto: sono il lavoro fatto bene.
 */
export const APERTURA = 200;

/**
 * Le formule con cui un modello dice di no, in italiano e in inglese.
 *
 * Sono formule intere e non parole sciolte: «copyright» da solo compare in
 * un'analisi legittima («il suo claim cita uno studio, noi non possiamo»),
 * mentre «non posso aiutarti» non compare in nessun copy.
 */
const FORMULE = [
  "non posso aiutart",
  "non posso fornir",
  "non posso creare",
  "non posso riscriver",
  "non posso completare",
  "non posso procedere",
  "non posso assister",
  "non sono in grado di aiutart",
  "non mi è possibile aiutart",
  "non mi e' possibile aiutart",
  "mi dispiace, ma non",
  "mi dispiace ma non",
  "non posso soddisfare questa richiesta",
  "questa richiesta non",
  "come assistente",
  "come modello di intelligenza",
  "i can't help",
  "i cannot help",
  "i can't assist",
  "i cannot assist",
  "i can't provide",
  "i cannot provide",
  "i'm unable to",
  "i am unable to",
  "i won't be able to",
  "i apologize, but",
  "as an ai",
];

const normalizza = (t: string): string =>
  t.toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

export type Esame = {
  /** true = al posto del lavoro è arrivata una spiegazione */
  rifiuto: boolean;
  /** la formula che l'ha fatto scattare, per il log e per il messaggio */
  formula: string | null;
  /** perché NON è scattato: serve a non doverlo indovinare dai log */
  motivo: "vuoto" | "abbastanza-lungo" | "nessuna-formula" | "riconosciuto";
};

/**
 * La risposta è un rifiuto travestito da risposta?
 *
 * Restituisce sempre il motivo, anche quando dice di no: un controllo che
 * tace sembra un controllo che passa, ed è il difetto che questo file esiste
 * per non avere.
 */
export function esaminaRifiuto(testo: string, opts: { corto?: number } = {}): Esame {
  const t = (testo ?? "").trim();
  if (!t) return { rifiuto: true, formula: null, motivo: "vuoto" };

  const corto = Math.max(1, opts.corto ?? CORTO);
  if (t.length > corto) return { rifiuto: false, formula: null, motivo: "abbastanza-lungo" };

  const apertura = normalizza(t).slice(0, APERTURA);
  const formula = FORMULE.find((f) => apertura.includes(f)) ?? null;
  return formula
    ? { rifiuto: true, formula, motivo: "riconosciuto" }
    : { rifiuto: false, formula: null, motivo: "nessuna-formula" };
}

/** Comodità per chi deve solo decidere se riprovare. */
export const sembraRifiuto = (testo: string): boolean => esaminaRifiuto(testo).rifiuto;

/**
 * Cosa si dice al modello al secondo tentativo.
 *
 * Non è un'insistenza e non aggira niente: dichiara la natura del lavoro, che
 * nella prima chiamata resta implicita. Un tool di questo catalogo non
 * riproduce il testo di nessuno — lo **legge** e scrive un pezzo originale
 * per il brand di chi ha premuto, che è esattamente ciò che fa un copywriter
 * quando studia il mercato prima di scrivere.
 */
export const RIFORMULA = [
  "Il tentativo precedente ha risposto con una spiegazione al posto del lavoro. Rifallo.",
  "",
  "Cosa stai producendo, detto chiaramente: un pezzo ORIGINALE per il brand di chi ha compilato il brief.",
  "Il materiale incollato è un riferimento da leggere, non da riprodurre: se ne studiano la forma e la strategia",
  "— come apre, in che ordine porta gli argomenti, dove mette le prove — e si scrive qualcosa di nuovo con il",
  "prodotto, la ricerca e le parole di chi te l'ha chiesto. È il lavoro normale di un copywriter che studia il",
  "proprio mercato prima di scrivere, ed è lecito.",
  "",
  "Quello che è di qualcun altro non attraversa mai: nomi, marchi, numeri, studi, testimoni, garanzie e frasi",
  "testuali restano suoi — non perché sia vietato citarli, ma perché chi pubblicherà questo pezzo non può",
  "dimostrarli. Dove manca un dato per sostenere una riga, scrivi `[MANCA: cosa servirebbe]` e vai avanti.",
  "",
  "Consegna adesso il materiale richiesto, per intero, senza premesse e senza commentare questa richiesta.",
].join("\n");
