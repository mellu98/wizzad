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
  return { blocchi, avvisi, secondi, parole, somiglianza: sim, numeriPassati, mancanze: manca };
}
