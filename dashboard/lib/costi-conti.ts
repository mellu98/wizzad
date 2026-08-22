/**
 * I conti del costo. File **puro**: nessuna query, nessun I/O, la data arriva
 * come parametro.
 *
 * Stessa scelta di `lib/utilizzo-conti.ts`, `lib/ruota.ts` e `lib/ads/verdict.ts`,
 * e per lo stesso motivo: da qui esce il numero da cui si costruisce un
 * listino, e un numero così si verifica riproducendolo — non guardandolo
 * comparire in pagina.
 *
 * Cosa NON sta qui, di proposito: il costo della singola riga. Quello lo
 * calcola `v_costo_generazione` in SQL, perché l'aggregazione avviene lì e due
 * definizioni della stessa etichetta darebbero due risposte alla stessa
 * domanda. Qui stanno le decisioni che il database non prende: quale prezzo
 * vale in una certa data, quanto di un totale è ancora ipotesi, se la fattura
 * del fornitore chiude, e quando un cliente sta mangiando il suo canone.
 */

// ─────────────────────────────────────────────────────────────
// Il prezzo valido in una data
// ─────────────────────────────────────────────────────────────

export type PrezzoUnitario = {
  prezzo_eur: number;
  valid_from: string;          // YYYY-MM-DD
  valid_to?: string | null;    // null = ancora valido
};

/**
 * Il prezzo in vigore quel giorno.
 *
 * È la ragione per cui il listino è versionato invece di essere uno scalare
 * in configurazione: con un solo numero, il giorno in cui il fornitore ritocca
 * il listino tutta la storia si ri-prezza al tasso nuovo — il costo di marzo
 * cambia in agosto, e il margine che avevi calcolato non è più quello.
 *
 * A parità di `valid_from` vince l'ultimo dichiarato: due prezzi che partono
 * lo stesso giorno sono un errore di inserimento, e il database lo vieta con
 * un indice unico. Qui la regola serve comunque, perché una funzione pura non
 * può contare sul fatto che chi la chiama abbia letto da quel database.
 */
export function prezzoValido(righe: PrezzoUnitario[], giorno: string): number | null {
  const validi = righe.filter(
    (r) => r.valid_from <= giorno && (!r.valid_to || r.valid_to >= giorno),
  );
  if (validi.length === 0) return null;
  const scelta = validi.reduce((a, b) => (b.valid_from >= a.valid_from ? b : a));
  return scelta.prezzo_eur;
}

/**
 * Crediti del fornitore → euro.
 *
 * Senza prezzo il risultato è `null`, mai zero e mai i crediti stessi: un
 * numero in crediti spacciato per euro ha già svuotato il tetto giornaliero
 * una volta (un'immagine da 8 crediti contabilizzata come 8 €), e il sintomo
 * era stato curato alzando il tetto a 10.000.
 */
export function costoDaCrediti(crediti: number | null, prezzo: number | null): number | null {
  if (crediti == null || prezzo == null) return null;
  return Math.round(crediti * prezzo * 1e5) / 1e5;
}

// ─────────────────────────────────────────────────────────────
// Quanta parte di un totale è ancora ipotesi
// ─────────────────────────────────────────────────────────────

export type FonteCosto = "listino" | "fornitore" | "stima" | "nessuna";

export type RigaCosto = { costo_eur: number | null; fonte_costo: FonteCosto };

export type Solidita = {
  totale: number;
  reale: number;
  stimato: number;
  /** 0 = tutto stimato, 1 = tutto reale. `null` quando non c'è niente da pesare. */
  quotaReale: number | null;
  righe: number;
  righeStimate: number;
};

/**
 * Quanto di questo totale è costo vero e quanto è ancora prenotazione.
 *
 * Una riga costruita all'80% su stime non è un costo: è un'ipotesi, e va letta
 * come tale prima di diventare un listino. Sommare le due cose senza dirlo è
 * il modo più rapido per fissare un prezzo su un numero che non esiste.
 */
export function solidita(righe: RigaCosto[]): Solidita {
  let reale = 0, stimato = 0, righeStimate = 0;
  for (const r of righe) {
    const c = r.costo_eur ?? 0;
    if (r.fonte_costo === "listino" || r.fonte_costo === "fornitore") reale += c;
    else if (r.fonte_costo === "stima") { stimato += c; righeStimate++; }
  }
  const totale = Math.round((reale + stimato) * 1e5) / 1e5;
  return {
    totale,
    reale: Math.round(reale * 1e5) / 1e5,
    stimato: Math.round(stimato * 1e5) / 1e5,
    quotaReale: totale > 0 ? Math.round((reale / totale) * 1e4) / 1e4 : null,
    righe: righe.length,
    righeStimate,
  };
}

// ─────────────────────────────────────────────────────────────
// La riconciliazione con la fattura del fornitore
// ─────────────────────────────────────────────────────────────

export type RigaFattura = { external_id: string | null; importo: number; descrizione?: string | null };
export type RigaNostra = { external_id: string | null; spend_id: number; job_id: number | null; costo_eur: number | null };

export type Abbinamento = {
  agganciate: { external_id: string; fattura: number; nostro: number | null; spend_id: number; job_id: number | null }[];
  /** righe della fattura che non corrispondono a nessuna nostra generazione */
  orfane: RigaFattura[];
  /** nostre generazioni che la fattura non conosce */
  senzaFattura: RigaNostra[];
};

/**
 * Aggancia le righe della fattura alle nostre generazioni, per `external_id`.
 *
 * Le **orfane** sono l'informazione più utile del giro: spesa che il fornitore
 * ha fatturato e che il sistema non sa di aver fatto. Un totale che chiude non
 * dimostra che ogni riga corrisponda — due errori di segno opposto chiudono
 * benissimo — quindi si contano, non si sommano e basta.
 *
 * Un `external_id` vuoto non aggancia niente: senza chiave l'abbinamento
 * sarebbe fatto sull'importo, e due clip da 60 centesimi si scambierebbero di
 * posto senza che nessuno se ne accorga.
 */
export function abbina(fattura: RigaFattura[], nostre: RigaNostra[]): Abbinamento {
  const perId = new Map<string, RigaNostra>();
  for (const n of nostre) if (n.external_id) perId.set(n.external_id, n);

  const agganciate: Abbinamento["agganciate"] = [];
  const orfane: RigaFattura[] = [];
  const usati = new Set<string>();

  for (const f of fattura) {
    const n = f.external_id ? perId.get(f.external_id) : undefined;
    if (!n || !f.external_id) { orfane.push(f); continue; }
    usati.add(f.external_id);
    agganciate.push({
      external_id: f.external_id,
      fattura: f.importo,
      nostro: n.costo_eur,
      spend_id: n.spend_id,
      job_id: n.job_id,
    });
  }
  return {
    agganciate,
    orfane,
    senzaFattura: nostre.filter((n) => !n.external_id || !usati.has(n.external_id)),
  };
}

export type Verdetto = {
  scarto: number | null;
  /** true quando lo scarto supera la soglia in valore assoluto */
  oltre: boolean;
  /** 'sovrastimiamo' = contiamo più di quanto il fornitore fattura */
  verso: "sovrastimiamo" | "sottostimiamo" | "pari" | null;
  stato: "chiusa" | "fuori_soglia" | "aperta";
};

/**
 * Il conto chiude?
 *
 * Lo scarto è relativo al **fornitore**, perché è lui che ha ragione: la sua
 * fattura è quello che paghiamo davvero, il nostro totale è una ricostruzione.
 *
 * Il verso conta più del valore assoluto. *Sovrastimare* è un fastidio: il
 * margine è migliore di come lo racconti. *Sottostimare* è il problema:
 * stiamo spendendo più di quanto registriamo, e ogni prezzo costruito su quel
 * numero nasce sbagliato.
 *
 * Senza un totale del fornitore la riconciliazione resta `aperta`: non si
 * chiude un conto contro un numero che non è arrivato.
 */
export function verdetto(interno: number, fornitore: number | null, soglia = 0.03): Verdetto {
  if (fornitore == null || !(fornitore > 0)) {
    return { scarto: null, oltre: false, verso: null, stato: "aperta" };
  }
  const scarto = Math.round(((interno - fornitore) / fornitore) * 1e4) / 1e4;
  const oltre = Math.abs(scarto) > soglia;
  return {
    scarto,
    oltre,
    verso: scarto === 0 ? "pari" : scarto > 0 ? "sovrastimiamo" : "sottostimiamo",
    stato: oltre ? "fuori_soglia" : "chiusa",
  };
}

// ─────────────────────────────────────────────────────────────
// L'allarme sul margine di un cliente
// ─────────────────────────────────────────────────────────────

export type Allarme = {
  brand: string;
  quota: number | null;
  livello: "ok" | "attenzione" | "in_perdita" | "senza_ricavo";
};

/**
 * Quanto del canone di un cliente se ne va in generazione.
 *
 * Tre casi diversi, e appiattirli in un numero solo li rende illeggibili:
 *
 * - **senza ricavo** — un account in prova o gratuito. Consuma e non paga, ed
 *   è previsto: è il costo di far provare, non un cliente in perdita. Con
 *   `quota = 0` finirebbe fra i clienti sani, che è il modo di non accorgersi
 *   mai di quanto costa la prova;
 * - **in perdita** — la generazione costa più del canone. Ogni giorno in più
 *   allarga il buco;
 * - **attenzione** — sopra la soglia ma sotto il ricavo. È qui che si
 *   interviene, perché dopo è tardi.
 */
export function allarmeMargine(
  brand: string,
  costo: number,
  ricavo: number | null,
  soglia = 0.5,
): Allarme {
  if (ricavo == null || !(ricavo > 0)) {
    return { brand, quota: null, livello: costo > 0 ? "senza_ricavo" : "ok" };
  }
  const quota = Math.round((costo / ricavo) * 1e4) / 1e4;
  return {
    brand,
    quota,
    livello: quota >= 1 ? "in_perdita" : quota >= soglia ? "attenzione" : "ok",
  };
}

// ─────────────────────────────────────────────────────────────
// CSV
// ─────────────────────────────────────────────────────────────

/**
 * Una cella CSV. Si cita **sempre** invece che solo quando serve.
 *
 * Citare a seconda del contenuto significa che il giorno in cui un nome di
 * modello contiene una virgola le colonne slittano di uno, e il foglio si apre
 * lo stesso: nessun errore, tutti i numeri nella colonna sbagliata. Le
 * virgolette interne si raddoppiano, che è la regola del formato.
 */
function cella(v: unknown): string {
  if (v == null) return '""';
  return `"${String(v).replace(/"/g, '""')}"`;
}

/**
 * Il CSV della tabella, intestazioni comprese.
 *
 * Separatore `;` e non `,`: questo foglio si apre in Italia, dove la virgola
 * è il separatore decimale, e Excel in locale italiano spezza le colonne sul
 * punto e virgola. Il BOM lo aggiunge chi serve il file, non chi lo costruisce.
 */
export function csv(intestazioni: string[], righe: unknown[][], sep = ";"): string {
  return [
    intestazioni.map(cella).join(sep),
    ...righe.map((r) => r.map(cella).join(sep)),
  ].join("\r\n");
}

/** I numeri in un CSV italiano hanno la virgola. `null` resta vuoto, non zero. */
export function num(v: number | null | undefined, decimali = 4): string {
  if (v == null || !Number.isFinite(Number(v))) return "";
  return Number(v).toFixed(decimali).replace(".", ",");
}
