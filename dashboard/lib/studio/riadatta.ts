// «Riadatta un testo»: un copy che esiste — tuo, di un concorrente, di un
// altro settore — diventa il copione per il NOSTRO prodotto.
//
// File PURO — nessuna query, nessun I/O — prove in `scripts/prova-riadatta.ts`.
//
// È la stessa dottrina dei due tool di /tools/copy (`riscrivi-competitor` e
// `trapianto-struttura`), portata dentro lo Studio con una differenza sola:
// quello che esce è un **copione da girare**, una battuta per riga, che
// diventa un'ad con un clic. Là esce un documento da leggere.
//
// Cosa si può portare via dipende da DA DOVE viene il testo, e non è una
// sfumatura: un diretto si porta via il formato e mai l'argomento, un
// indiretto proprio l'argomento, un altro settore solo lo scheletro. Sbagliare
// origine non fa fallire niente: produce un'ad che copia un concorrente, o
// una che butta via l'unica cosa che valeva.
//
// I controlli qui sotto sono quelli che si CONTANO; se la riscrittura è
// convincente lo dice chi la legge.

import { contaParole } from "@/lib/studio/prompting";
import { durataTesto } from "@/lib/studio/lungo";

/**
 * Quanto dura un parlato. È `durataTesto` del formato lungo, non una stima
 * sua: il copione riadattato finisce spesso lì, e due stime diverse dello
 * stesso copione vorrebbero dire che una delle due pagine mente.
 * `durataPerSpeech` non va bene: si ferma a 30 secondi perché misura una clip.
 */
export function secondiParlato(testo: string, lingua?: string): number {
  return durataTesto(testo, lingua);
}

export type Origine = "mio" | "diretto" | "indiretto" | "altro_settore";
export type Formato = "vsl" | "breve" | "stesso";

export const ORIGINI: { id: Origine; nome: string; aiuto: string; regole: string }[] = [
  {
    id: "mio", nome: "È un testo nostro",
    aiuto: "Una vecchia ad, una bozza, un copione scritto male: si riscrive per il formato scelto.",
    regole: "Il testo è del brand: tieni argomento, prove e numeri che contiene, se il contesto brand non li smentisce. Riscrivi per ritmo, struttura e formato.",
  },
  {
    id: "diretto", nome: "Di un concorrente diretto",
    aiuto: "Vende la stessa cosa allo stesso cliente: si porta via il FORMATO, mai l'argomento.",
    regole: "Concorrente DIRETTO: trasporta il formato (tipo di apertura, sequenza, ritmo, dove cadono le prove), MAI l'argomento — sullo stesso terreno vince chi ha l'offerta migliore. Dichiara il suo angolo e costruisci il nostro dalla differenza che il contesto brand dà.",
  },
  {
    id: "indiretto", nome: "Di un concorrente indiretto",
    aiuto: "Risolve lo stesso problema in un altro modo: l'argomento è la cosa di valore.",
    regole: "Concorrente INDIRETTO: l'argomento è la cosa di valore — il cliente lo ha già in testa e nella nostra categoria non lo dice nessuno. Portalo, e fallo arrivare al NOSTRO prodotto come risposta.",
  },
  {
    id: "altro_settore", nome: "Di un altro settore",
    aiuto: "Funziona altrove: si tiene solo lo scheletro, il resto si ricostruisce con la Bibbia.",
    regole: "ALTRO SETTORE: butta tutto tranne lo scheletro — tipo di apertura, sequenza dei passaggi, arco emotivo, posizione delle prove, come insegna il meccanismo. Ogni contenuto si ricostruisce dal contesto brand.",
  },
];

export const FORMATI: { id: Formato; nome: string; aiuto: string; secondi: [number, number] | null; regole: string }[] = [
  {
    id: "vsl", nome: "VSL", secondi: [60, 240],
    aiuto: "Da uno a quattro minuti: problema, meccanismo, prove, offerta.",
    regole: "Formato VSL parlata, da 1 a 4 minuti: gancio nei primi 3 secondi, problema vissuto, meccanismo unico, soluzioni già provate che falliscono, prodotto, prove, offerta, garanzia, invito. Ogni battuta è una frase che si dice in camera.",
  },
  {
    id: "breve", nome: "Ad breve", secondi: [15, 45],
    aiuto: "Da 15 a 45 secondi: un gancio, un'idea, un invito.",
    regole: "Formato AD BREVE, da 15 a 45 secondi: un gancio, UNA idea, una prova, un invito. Niente che non stia in quel tempo.",
  },
  {
    id: "stesso", nome: "Stesso formato dell'originale", secondi: null,
    aiuto: "Stessa lunghezza e stessa forma di quello che incolli.",
    regole: "Stesso formato e stessa lunghezza dell'originale (±15%).",
  },
];

export const origine = (id: string | null | undefined): (typeof ORIGINI)[number] =>
  ORIGINI.find((o) => o.id === id) ?? ORIGINI[1];
export const formato = (id: string | null | undefined): (typeof FORMATI)[number] =>
  FORMATI.find((f) => f.id === id) ?? FORMATI[0];

/**
 * Le regole di scrittura del copione. Stanno qui e non nel prompt della
 * rotta perché sono le stesse che `controlla()` verifica: se una cambia,
 * cambia anche l'altra.
 */
export function istruzioni(o: Origine, f: Formato): string {
  return [
    origine(o).regole,
    formato(f).regole,
    "IL COPIONE: una battuta per riga, solo le parole che si DICONO. Le indicazioni visive, se servono, fra parentesi tonde in una riga a parte — «(mostra il prodotto in mano)». Niente titoli, niente numerazione, niente «Scena 1».",
    "Scrivi come parla il cliente nel contesto brand, non come un'azienda.",
    "Ogni numero, studio, testimone, garanzia o certificazione viene dal CONTESTO BRAND. Dove non c'è, scrivi `[MANCA: cosa servirebbe]` e vai avanti: un dato inventato è peggio di un buco dichiarato.",
    o === "mio" ? "" : "I numeri, il nome del meccanismo, i testimoni e i termini di garanzia dell'originale NON attraversano: sono suoi e non li puoi dimostrare.",
  ].filter(Boolean).join("\n");
}

// ─────────────────────────────────────────────────────────────
// Il ponte: cosa dice l'originale, e cosa corrisponde nel NOSTRO prodotto
// ─────────────────────────────────────────────────────────────
//
// Riadattare non è sostituire il nome del prodotto. La prima versione chiedeva
// il copione direttamente, e il modello faceva la cosa più corta: stessa
// sequenza, parole del nostro brand dentro — un'ad in cui «il cerotto che ti
// apre il naso» diventava «il bite che ti apre il naso». Grammaticalmente
// giusta, logicamente falsa: un claim che il prodotto non può mantenere.
//
// Adesso il lavoro ha un passo prima, dichiarato e visibile: l'originale si
// smonta nei suoi PASSAGGI (cosa dice e che lavoro fa nella vendita), e per
// ognuno si cerca il corrispettivo nel nostro prodotto che regge per la
// stessa ragione — stesso problema, stesso desiderio, stessa causa, stessa
// obiezione. Il copione si scrive da lì. Un passaggio senza corrispettivo non
// si forza: si scarta e si dice perché.

export type EsitoPonte = "regge" | "adattato" | "scartato";

export type Ponte = {
  /** cosa dice l'originale in quel passaggio, in breve */
  originale: string;
  /** il lavoro che quel passaggio fa nella vendita (gancio, problema, causa, meccanismo, prova, obiezione, offerta…) */
  ruolo: string;
  /** cosa corrisponde nel nostro prodotto, dal contesto brand ("" se scartato) */
  nostro: string;
  /** perché il corrispettivo regge: la ragione comune, non una somiglianza di parole */
  perche: string;
  esito: EsitoPonte;
};

export const ESITI_PONTE: { id: EsitoPonte; nome: string }[] = [
  { id: "regge", nome: "regge" },
  { id: "adattato", nome: "adattato" },
  { id: "scartato", nome: "scartato" },
];

/** Le istruzioni del ponte: stanno qui perché `controllaPonti` verifica le stesse cose. */
export const ISTRUZIONI_PONTI = [
  "PRIMA DI SCRIVERE UNA BATTUTA, STUDIA L'ORIGINALE E COSTRUISCI I PONTI (campo `ponti`).",
  "1. Smonta l'originale nei suoi passaggi, in ordine: per ognuno cosa DICE e che LAVORO fa nella vendita (gancio, problema vissuto, causa, nemico, meccanismo, soluzioni fallite, prova, obiezione, offerta, invito).",
  "2. Per ogni passaggio cerca il corrispettivo nel NOSTRO prodotto che funziona per la STESSA RAGIONE: stesso problema del cliente, stesso desiderio, stessa causa, stessa obiezione. Non una parola simile: una logica uguale. Se l'originale dice che il suo prodotto agisce su una causa, il nostro corrispettivo deve agire davvero su quella causa (o su quella che la Bibbia dichiara) — altrimenti la frase è falsa.",
  "3. Dai un esito: `regge` (il corrispettivo esiste ed è vero per noi), `adattato` (serve un'altra forma, ma il lavoro del passaggio si può fare con i nostri fatti — spiega come), `scartato` (nel nostro prodotto non c'è niente che lo sostenga: NON forzarlo, lascialo fuori e scrivi perché).",
  "4. In `perche` scrivi la ragione comune in una frase, come la spiegheresti a un collega scettico. Se per scriverla ti serve un dato che la Bibbia non ha, `nostro` contiene [MANCA: …].",
  "5. Il copione si scrive SOLO dai ponti `regge` e `adattato`, nell'ordine che il formato chiede.",
].join("\n");

const RIGA_MAX = 400;

/** I ponti come arrivano dal modello, ripuliti: senza testo non sono ponti, un esito inventato diventa «adattato». */
export function normalizzaPonti(raw: unknown): Ponte[] {
  if (!Array.isArray(raw)) return [];
  const esiti = new Set<string>(ESITI_PONTE.map((e) => e.id));
  return raw.slice(0, 24).flatMap((r) => {
    const x = (r ?? {}) as Record<string, unknown>;
    const t = (k: string) => String(x[k] ?? "").trim().slice(0, RIGA_MAX);
    const originale = t("originale");
    if (!originale) return [];
    const esito = esiti.has(String(x.esito)) ? (x.esito as EsitoPonte) : "adattato";
    return [{ originale, ruolo: t("ruolo"), nostro: esito === "scartato" ? "" : t("nostro"), perche: t("perche"), esito }];
  });
}

export type ControlloPonti = {
  reggono: number; adattati: number; scartati: number;
  /** ponti usati nel copione senza una ragione scritta: una somiglianza di parole, non una logica */
  senzaPerche: number;
  blocchi: string[];
  avvisi: string[];
};

/**
 * Quello che dei ponti si CONTA. Se la logica di un ponte è buona lo giudica
 * chi legge — per questo i ponti si mostrano, non si nascondono.
 */
export function controllaPonti(ponti: Ponte[]): ControlloPonti {
  const usati = ponti.filter((p) => p.esito !== "scartato");
  const reggono = ponti.filter((p) => p.esito === "regge").length;
  const adattati = ponti.filter((p) => p.esito === "adattato").length;
  const scartati = ponti.length - usati.length;
  const senzaPerche = usati.filter((p) => !p.perche || !p.nostro).length;
  const blocchi: string[] = [];
  const avvisi: string[] = [];
  if (ponti.length === 0) {
    avvisi.push("La riscrittura non dice come ha letto l'originale: rifalla, o controlla riga per riga che ogni frase sia vera per il tuo prodotto.");
  } else if (usati.length === 0) {
    blocchi.push("Nessun passaggio dell'originale ha un corrispettivo logico nel tuo prodotto: il copione sarebbe un'ad inventata con la forma di un'altra. Parti da un'ad più vicina al tuo problema.");
  } else if (ponti.length >= 4 && scartati / ponti.length > 0.5) {
    avvisi.push(`${scartati} passaggi su ${ponti.length} dell'originale non reggono per il tuo prodotto: l'ad di partenza è lontana, e il copione ne tiene poco. Valuta un riferimento più vicino.`);
  }
  if (senzaPerche > 0) {
    avvisi.push(`${senzaPerche} ${senzaPerche === 1 ? "passaggio è stato portato" : "passaggi sono stati portati"} senza dire perché regge: controlla che non sia solo il nome del prodotto cambiato.`);
  }
  return { reggono, adattati, scartati, senzaPerche, blocchi, avvisi };
}

/**
 * I numeri di un testo, nella forma in cui si riconoscono ripetuti:
 * «87%», «30 giorni», «10.000», «49,90 €». Si normalizzano spazi e
 * separatori perché «10.000» e «10000» sono lo stesso numero ricopiato.
 */
export function numeriDi(testo: string): string[] {
  const trovati = testo.match(/\d+(?:[.,]\d+)*\s*(?:%|€|euro|giorni|notti|settimane|mesi|anni|ore|minuti|volte|persone|clienti|x)?/gi) ?? [];
  const norma = trovati
    .map((n) => n.toLowerCase().replace(/\s+/g, " ").trim().replace(/(\d)[.,](?=\d{3}\b)/g, "$1"))
    // una cifra sola («1», «3») è quasi sempre un elenco o un «in 3 passi»,
    // non un dato: segnalarla griderebbe su ogni testo.
    .filter((n) => /\d{2,}|%|€|euro/.test(n));
  return [...new Set(norma)];
}

function bigrammi(testo: string): Set<string> {
  const p = testo.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const s = new Set<string>();
  for (let i = 0; i < p.length - 1; i++) s.add(`${p[i]} ${p[i + 1]}`);
  return s;
}

/** Somiglianza di Dice sulle coppie di parole: 1 = stesso testo, 0 = niente in comune. */
export function somiglianza(a: string, b: string): number {
  const x = bigrammi(a), y = bigrammi(b);
  if (x.size === 0 || y.size === 0) return 0;
  let comuni = 0;
  for (const g of x) if (y.has(g)) comuni += 1;
  return (2 * comuni) / (x.size + y.size);
}

/** Oltre questa somiglianza un testo altrui non è stato riscritto: è stato copiato. */
export const SOGLIA_COPIA = 0.45;

/** Le battute di un copione: righe non vuote, senza le indicazioni fra parentesi. */
export function battute(copione: string): string[] {
  return copione.split(/\r?\n/).map((r) => r.trim()).filter((r) => r && !/^\(.*\)$/.test(r));
}

/** Quello che la riscrittura dichiara di non poter sostenere. */
export function mancanze(copione: string): string[] {
  return [...new Set([...copione.matchAll(/\[MANCA:\s*([^\]]+)\]/gi)].map((m) => m[1].trim()))];
}

export type Controllo = {
  /** fermano: l'ad non va girata così */
  blocchi: string[];
  /** si guardano prima di girare */
  avvisi: string[];
  secondi: number;
  parole: number;
  somiglianza: number;
  numeriPassati: string[];
  mancanze: string[];
};

export function controlla(i: {
  originale: string; copione: string; origine: Origine; formato: Formato;
  /** numeri che compaiono nel contesto brand: se sono anche nostri, non sono «suoi» */
  numeriNostri?: string[]; lingua?: string;
  /** i ponti fra l'originale e il nostro prodotto; assenti = non controllati (testi nostri) */
  ponti?: Ponte[] | null;
}): Controllo {
  const blocchi: string[] = [];
  const avvisi: string[] = [];
  const parlato = battute(i.copione).join(" ");
  const parole = contaParole(parlato);
  const secondi = secondiParlato(parlato, i.lingua);
  const sim = somiglianza(i.originale, i.copione);
  const nostri = new Set((i.numeriNostri ?? []).map((n) => n.toLowerCase()));
  const loro = numeriDi(i.originale);
  const numeriPassati = i.origine === "mio" ? [] : numeriDi(i.copione).filter((n) => loro.includes(n) && !nostri.has(n));
  const manca = mancanze(i.copione);

  if (!parlato) blocchi.push("La riscrittura è vuota: nessuna battuta da girare.");
  if (numeriPassati.length > 0) {
    blocchi.push(`Questi numeri vengono dal testo originale e non dalla tua Bibbia: ${numeriPassati.join(", ")}. Sono suoi e non li puoi dimostrare — toglili o sostituiscili con i tuoi.`);
  }
  if (i.origine !== "mio" && sim >= SOGLIA_COPIA) {
    blocchi.push(`La riscrittura somiglia all'originale per il ${Math.round(sim * 100)}%: è una copia con un altro nome, non un'ad nostra.`);
  }
  const f = formato(i.formato);
  if (f.secondi && parlato) {
    const [min, max] = f.secondi;
    if (secondi < min) avvisi.push(`Dura circa ${Math.round(secondi)} secondi: per una ${f.nome} ne servono almeno ${min}.`);
    if (secondi > max) avvisi.push(`Dura circa ${Math.round(secondi)} secondi: per una ${f.nome} il massimo è ${max}.`);
  }
  if (i.formato === "stesso" && parlato) {
    const orig = contaParole(i.originale);
    if (orig > 0 && Math.abs(parole - orig) / orig > 0.25) {
      avvisi.push(`L'originale ha ${orig} parole, la riscrittura ${parole}: non è più lo stesso formato.`);
    }
  }
  if (manca.length > 0) {
    avvisi.push(`${manca.length} ${manca.length === 1 ? "dato manca" : "dati mancano"} alla Bibbia perché il copione regga: riempili prima di girare.`);
  }
  // Il ponte vale per un testo ALTRUI: il nostro non ha niente da trasportare.
  if (i.origine !== "mio" && i.ponti != null) {
    const cp = controllaPonti(i.ponti);
    blocchi.push(...cp.blocchi);
    avvisi.push(...cp.avvisi);
  }
  return { blocchi, avvisi, secondi, parole, somiglianza: sim, numeriPassati, mancanze: manca };
}
