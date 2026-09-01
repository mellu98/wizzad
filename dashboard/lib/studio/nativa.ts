// L'ad nativa lunga: la metà meccanica del controllo, e il conto del lancio.
//
// Il metodo di partenza è una catena di otto prompt — smonta un'ad che gira,
// diagnostica il mercato, trova cinque desideri, blocca il desiderio e scegli
// l'angolo, scrivi l'ad, controlla, scrivi gli altri quattro hook, scrivi i
// cinque titoli. È tutto lavoro di modello tranne due pezzi, e sono proprio i
// due che un modello sbaglia.
//
// **Il primo è il controllo.** Il prompt 6 chiede a un modello dodici
// verifiche. Sei sono deterministiche: contare le parole, trovare un trattino
// lungo, vedere se una riga porta due frasi, se un numero è scritto a lettere,
// se il titolo Meta sta sotto i trenta caratteri. Un modello a cui si chiede
// «segnala ogni paragrafo più lungo di 3 righe» ogni tanto ne salta uno, e un
// controllo che qualche volta lascia passare un'ad sbagliata è peggio di
// nessun controllo — perché intanto ci si è fidati. Quella metà sta qui: costa
// zero, si rilegge riga per riga e dà sempre la stessa risposta. L'altra metà
// — se suona scritto o parlato, se il meccanismo della soluzione risponde
// davvero a quello del problema, dove si sente la maschera — resta al modello,
// che è l'unico che la sa fare.
//
// **Il secondo è il lancio.** Tre ad set, uno per desiderio, e l'unica cosa
// che deve cambiare fra loro è il desiderio. Se si muove anche l'offerta, o la
// landing, o le immagini, un ad set che perde non dice niente: potrebbe aver
// perso sull'offerta. È un confronto di campi, non un giudizio, quindi non si
// chiede a un modello.
//
// Cosa questo file NON fa, di proposito: non decide quando scalare o staccare.
// Quella funzione esiste già ed è `lib/ads/verdict.ts` — Poisson, soglie del
// brand, leva diagnostica. Due strade verso la stessa decisione sono due
// decisioni diverse il giorno in cui una delle due non viene aggiornata.
//
// Tutto puro: qui non si chiama niente. Le prove stanno in
// `scripts/prova-nativa.ts`.

import { somiglianza } from "@/lib/studio/variante";
import type { Verdetto } from "@/lib/ads/verdict";

// ─────────────────────────────────────────────────────────────
// I rilievi
// ─────────────────────────────────────────────────────────────

/**
 * `ferma` = l'ad non si pubblica così. `avvisa` = guardalo, potrebbe essere
 * voluto.
 *
 * La distinzione non è di tono: un rilievo che ferma la consegna deve essere
 * uno di cui non esiste il caso legittimo. «Un punto interrogativo nell'hook»
 * lo è, perché la regola è secca. «Una parola in maiuscolo di troppo» quasi
 * sempre lo è ma non sempre, e fermare un'ad per quello insegna a ignorare i
 * rilievi.
 */
export type Gravita = "ferma" | "avvisa";

export type Rilievo = {
  /** la regola violata, in una riga: è quello che si legge in pagina */
  regola: string;
  gravita: Gravita;
  /** il pezzo di testo incriminato, così non si va a cercarlo */
  cosa: string;
  /** numero di riga (1-based) quando ha senso, altrimenti null */
  riga: number | null;
};

const ril = (regola: string, gravita: Gravita, cosa: string, riga: number | null = null): Rilievo =>
  ({ regola, gravita, cosa, riga });

/** Un solo rilievo che ferma basta a non pubblicare. */
export function pubblicabile(r: Rilievo[]): boolean {
  return !r.some((x) => x.gravita === "ferma");
}

// ─────────────────────────────────────────────────────────────
// Righe, frasi, parole
// ─────────────────────────────────────────────────────────────

/** Le righe non vuote, ripulite. È l'unità del formato: una riga = un pensiero. */
export function righe(t: string): string[] {
  return t.split(/\r?\n/).map((r) => r.trim()).filter((r) => r !== "");
}

/** Le righe come stanno, vuote comprese: servono a vedere dove sono i blocchi. */
export function righeGrezze(t: string): string[] {
  return t.split(/\r?\n/).map((r) => r.trim());
}

// Un carattere che in un copione non compare mai: nasconde il punto decimale
// mentre si spezza sulle frasi, e viene rimesso subito dopo.
const SEGNAPOSTO = "\u0001";

/**
 * Le frasi di una riga.
 *
 * Il punto fra due cifre è un decimale, non una fine frase: «1.2 volt» è una
 * frase sola, e senza questa cura ogni numero decimale finirebbe segnalato
 * come «due frasi sulla stessa riga». Stessa cosa per le ore, che in questo
 * formato ci sono sempre: «3.20».
 */
export function frasi(riga: string): string[] {
  const t = riga.trim();
  if (t === "") return [];
  const protetto = t.replace(/(\d)[.,:](\d)/g, (_m, a, b) => `${a}${SEGNAPOSTO}${b}`);
  const pezzi = protetto
    .split(/[.!?]+(?:\s+|$)/)
    .map((p) => p.split(SEGNAPOSTO).join(".").trim())
    .filter((p) => p !== "");
  return pezzi.length === 0 ? [t] : pezzi;
}

/** Le parole di un testo. Vuoto = zero, non una. */
export function parole(t: string): number {
  const x = t.trim();
  return x === "" ? 0 : x.split(/\s+/).length;
}

// ─────────────────────────────────────────────────────────────
// I numeri scritti a lettere
// ─────────────────────────────────────────────────────────────

/**
 * Un numero a lettere è il modo più rapido per far capire che l'ad è stata
 * *scritta* invece che *digitata*, e chi legge lo sente senza sapere perché.
 * Nessuno che racconta una cosa col pollice scrive «ventiquattro».
 *
 * L'elenco non comprende `uno`, `una`, `un`, `sei` e `one`: in italiano i
 * primi tre sono articoli e `sei` è anche un verbo — «sei stanca» finirebbe
 * segnalato in ogni ad. In inglese `one` è un pronome («the one that»). Qui si
 * perde di proposito qualche caso vero per non produrne cento falsi: un
 * controllo che grida sempre smette di essere guardato.
 */
export const NUMERI_A_LETTERE = [
  // italiano
  "due", "tre", "quattro", "cinque", "sette", "otto", "nove", "dieci",
  "undici", "dodici", "tredici", "quattordici", "quindici", "sedici",
  "diciassette", "diciotto", "diciannove", "venti", "trenta", "quaranta",
  "cinquanta", "sessanta", "settanta", "ottanta", "novanta", "cento", "mille",
  // inglese
  "two", "three", "four", "five", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen", "twenty", "thirty", "forty", "fifty",
  "sixty", "seventy", "eighty", "ninety", "hundred", "thousand",
];

const RE_NUMERI = new RegExp(`\\b(${NUMERI_A_LETTERE.join("|")})\\b`, "gi");

/** I numeri a lettere di una riga, col loro punto di partenza nel testo. */
export function numeriALettere(riga: string): { parola: string; inizio: number }[] {
  const out: { parola: string; inizio: number }[] = [];
  for (const m of riga.matchAll(RE_NUMERI)) out.push({ parola: m[0], inizio: m.index ?? 0 });
  return out;
}

// ─────────────────────────────────────────────────────────────
// L'hook
// ─────────────────────────────────────────────────────────────

/**
 * La prima riga è quasi tutta l'ad: è l'unica cosa che la maggior parte delle
 * persone leggerà mai. Sopra questa lunghezza la rilevanza non può essere
 * arrivata «nel primo respiro».
 *
 * È una **misura sostitutiva**, e va detto: il metodo chiede che l'hook sia
 * rilevante entro le prime 10–20 parole, e la rilevanza non si conta. Quello
 * che si conta è la lunghezza della prima riga, che quando sfora rende la
 * rilevanza impossibile. Un hook corto e irrilevante passa questo controllo, e
 * lo giudica il modello.
 */
export const PRIMA_RIGA_MAX = 20;

export type ContestoHook = {
  /** il nome del brand: nell'hook non ci va mai */
  marca?: string | null;
  /** il nome del prodotto: idem */
  prodotto?: string | null;
};

/**
 * La kill list dell'hook, nella parte che si può controllare contando.
 *
 * Le altre voci — apre su una scena senza tensione, si legge come scritto
 * invece che digitato, potrebbe descrivere qualunque prodotto della categoria,
 * il lettore indovina il finale — sono giudizi e restano al modello. Metterle
 * qui sotto forma di elenco di parole proibite avrebbe prodotto un controllo
 * che sbaglia in tutte e due le direzioni.
 */
export function controllaHook(hook: string, c: ContestoHook = {}): Rilievo[] {
  const out: Rilievo[] = [];
  const rr = righe(hook);
  if (rr.length === 0) return [ril("L'hook è vuoto: è la riga che decide tutta l'ad.", "ferma", "")];

  rr.forEach((r, i) => {
    const n = i + 1;
    if (r.includes("?")) {
      out.push(ril(
        "Punto interrogativo nell'hook: una domanda retorica si annuncia come pubblicità, un fatto non finito di spiegare no.",
        "ferma", r, n,
      ));
    }
    if (/[—–]/.test(r)) out.push(ril("Trattino lungo: si scrive con la virgola.", "ferma", r, n));
    if (frasi(r).length > 1) {
      out.push(ril("Due frasi sulla stessa riga: un pensiero per riga, anche nell'hook.", "avvisa", r, n));
    }
    for (const x of numeriALettere(r)) {
      const inizioFrase = r.slice(0, x.inizio).trim() === "";
      out.push(ril(
        `«${x.parola}» è un numero scritto a lettere: si digita in cifre.`,
        inizioFrase ? "avvisa" : "ferma", r, n,
      ));
    }
  });

  const prima = rr[0];
  if (parole(prima) > PRIMA_RIGA_MAX) {
    out.push(ril(
      `La prima riga ha ${parole(prima)} parole: sopra ${PRIMA_RIGA_MAX} la rilevanza non arriva nel primo respiro.`,
      "avvisa", prima, 1,
    ));
  }

  const testo = rr.join(" ");
  for (const nome of [c.marca, c.prodotto]) {
    const q = (nome ?? "").trim();
    if (q === "") continue;
    const re = new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (re.test(testo)) {
      out.push(ril(
        `«${q}» compare nell'hook: marca e prodotto arrivano tardi, e nominati a qualcuno dentro la storia.`,
        "ferma", q,
      ));
    }
  }

  return out;
}

// ─────────────────────────────────────────────────────────────
// Il corpo
// ─────────────────────────────────────────────────────────────

/** La banda provata del formato lungo. Sotto non c'è la storia, sopra non si finisce. */
export const PAROLE_MIN = 1000;
export const PAROLE_MAX = 1300;

/** Quanto ci si può discostare dalla lunghezza di un'ad di riferimento che gira già. */
export const SCARTO_RIFERIMENTO = 0.10;

/** Un blocco più alto di così, su un telefono, è un muro. */
export const BLOCCO_MAX = 3;

/** Frasi che promettono meno di niente, e che il metodo vieta in modo secco. */
const DISCLAIMER = [
  "potrebbe non funzionare",
  "può non funzionare",
  "i risultati possono variare",
  "risultati non garantiti",
  "may not work for you",
  "results may vary",
  "results are not guaranteed",
];

/** Chiusure dure: un'ad nativa non chiude come un'ad. */
const CHIUSURA_DURA = [
  "compra", "acquista", "ordina ora", "clicca qui", "clicca sul link",
  "approfitta", "affrettati", "non perdere", "ultimi pezzi", "solo oggi",
  "buy now", "shop now", "order now", "click here", "limited time",
];

/**
 * Un prezzo, in tutte e due le direzioni: `$129` come lo scrive un americano e
 * `129 €` come lo scrive un italiano. Guardare solo la prima lasciava passare
 * ogni prezzo del mercato di casa.
 */
const RE_PREZZO = /[€$£]\s?\d|\d+\s?[€$£]|\d+\s?(euro|eur\b|dollari)\b/i;

/** L'ultima parte del testo, dove il metodo vieta prezzo, urgenza e CTA dura. */
export const CODA = 0.15;

export type ContestoCorpo = {
  /** parole dell'ad di riferimento smontata al prompt 1: se c'è, vince sulla banda */
  paroleRiferimento?: number | null;
};

/**
 * Il controllo del corpo: la metà che si conta.
 *
 * Le voci sono in ordine di quanto costa sbagliarle, non di quanto sono facili
 * da correggere.
 */
export function controllaCorpo(corpo: string, c: ContestoCorpo = {}): Rilievo[] {
  const out: Rilievo[] = [];
  const rr = righe(corpo);
  if (rr.length === 0) return [ril("Il corpo è vuoto.", "ferma", "")];

  // 1. La lunghezza. Con un'ad di riferimento che gira già nel tuo mercato la
  //    sua lunghezza vale più della banda: sta funzionando a quella.
  const tot = parole(corpo);
  const rif = c.paroleRiferimento ?? null;
  if (rif != null && rif > 0) {
    const giu = Math.round(rif * (1 - SCARTO_RIFERIMENTO));
    const su = Math.round(rif * (1 + SCARTO_RIFERIMENTO));
    if (tot < giu || tot > su) {
      out.push(ril(
        `${tot} parole contro le ${rif} dell'ad di riferimento: fuori dallo scarto del ${Math.round(SCARTO_RIFERIMENTO * 100)}%.`,
        "avvisa", `${tot} parole`,
      ));
    }
  } else if (tot < PAROLE_MIN || tot > PAROLE_MAX) {
    out.push(ril(
      `${tot} parole: la banda del formato è ${PAROLE_MIN}–${PAROLE_MAX}.`,
      tot < PAROLE_MIN * 0.7 || tot > PAROLE_MAX * 1.3 ? "ferma" : "avvisa",
      `${tot} parole`,
    ));
  }

  // 2. Un pensiero per riga. È la regola che tiene il pollice in movimento.
  rr.forEach((r, i) => {
    const f = frasi(r);
    if (f.length > 1) {
      out.push(ril(`${f.length} frasi sulla stessa riga: si va a capo dopo ogni frase.`, "ferma", r, i + 1));
    }
  });

  // 3. I muri. Il blocco si misura solo se il testo usa le righe vuote da
  //    qualche parte: dove non ce ne sono, la convenzione di quel testo è
  //    un'altra e il controllo direbbe soltanto che l'ad è lunga.
  const grezze = righeGrezze(corpo);
  if (grezze.some((r) => r === "")) {
    const muro = (quante: number, dove: number) => ril(
      `Blocco di ${quante} righe di fila: sopra ${BLOCCO_MAX} è un muro, e un muro è dove smettono di leggere.`,
      "avvisa", grezze[dove], dove + 1,
    );
    let corr = 0, inizio = 0;
    grezze.forEach((r, i) => {
      if (r === "") {
        if (corr > BLOCCO_MAX) out.push(muro(corr, inizio));
        corr = 0;
      } else {
        if (corr === 0) inizio = i;
        corr += 1;
      }
    });
    if (corr > BLOCCO_MAX) out.push(muro(corr, inizio));
  }

  // 4. I numeri a lettere, il trattino lungo, le percentuali.
  rr.forEach((r, i) => {
    const n = i + 1;
    for (const x of numeriALettere(r)) {
      const inizioFrase = r.slice(0, x.inizio).trim() === "";
      out.push(ril(
        `«${x.parola}» è un numero scritto a lettere: chi digita col pollice scrive in cifre.`,
        inizioFrase ? "avvisa" : "ferma", r, n,
      ));
    }
    if (/[—–]/.test(r)) out.push(ril("Trattino lungo: si scrive con la virgola.", "ferma", r, n));
    if (/\d\s?%/.test(r)) out.push(ril("Percentuale: i numeri di quest'ad sono durate, non percentuali.", "avvisa", r, n));
  });

  // 5. L'enfasi è razionata: una parola in maiuscolo in tutto il pezzo.
  const maiuscole = [...corpo.matchAll(/\b[A-ZÀ-ÝÄËÏÖÜ]{2,}\b/g)].map((m) => m[0]);
  if (maiuscole.length > 1) {
    out.push(ril(
      `${maiuscole.length} parole in maiuscolo (${maiuscole.slice(0, 4).join(", ")}): l'enfasi è razionata, una sola in tutto il pezzo.`,
      "avvisa", maiuscole.join(" "),
    ));
  }

  // 6. I disclaimer. Chi racconta una cosa a un'amica non allega le condizioni
  //    d'uso, e il metodo li vieta in modo secco.
  const basso = corpo.toLowerCase();
  for (const d of DISCLAIMER) {
    if (basso.includes(d)) out.push(ril(`«${d}»: un disclaimer nel racconto lo rende un'ad.`, "ferma", d));
  }

  // 7. La chiusura. Prezzo, urgenza e imperativi si guardano solo in coda:
  //    «solo oggi» dentro la storia è una frase, in fondo è una CTA.
  const daCoda = Math.max(0, Math.floor(rr.length * (1 - CODA)));
  rr.slice(daCoda).forEach((r, i) => {
    const n = daCoda + i + 1;
    const b = r.toLowerCase();
    for (const k of CHIUSURA_DURA) {
      if (b.includes(k)) {
        out.push(ril(`«${k}» in chiusura: un'ad nativa invita a verificare, non ordina di comprare.`, "avvisa", r, n));
        break;
      }
    }
    if (RE_PREZZO.test(r)) {
      out.push(ril("Prezzo in chiusura: il prezzo sta sulla pagina, non nel racconto.", "avvisa", r, n));
    }
  });

  return out;
}

/**
 * Le prime tre righe: quello che si vede prima di «Altro».
 *
 * Vanno provate da sole, staccate dal resto, perché è l'unico pezzo che quasi
 * tutti leggeranno. Dove esattamente Meta tagli cambia con il dispositivo e
 * con la lingua, quindi qui non si dichiara un numero di caratteri che sarebbe
 * finto: si restituiscono le righe, e si guardano.
 */
export function primeTreRighe(t: string): string[] {
  return righe(t).slice(0, 3);
}

// ─────────────────────────────────────────────────────────────
// I titoli
// ─────────────────────────────────────────────────────────────

/** Il campo titolo di Meta: oltre, sul feed mobile si taglia. */
export const TITOLO_META_MAX = 30;
/** La versione advertorial, quella che apre la landing e la prima riga del testo. */
export const TITOLO_PIENO_MIN = 8;
export const TITOLO_PIENO_MAX = 12;

export type Titolo = { pieno: string; meta: string };

export type EsitoTitolo = {
  titolo: Titolo;
  parole: number;
  caratteri: number;
  rilievi: Rilievo[];
};

/**
 * Il titolo chiama il problema, non promette il beneficio: lei ha già sentito
 * ogni beneficio della categoria e nessuno da qualcuno che le avesse prima
 * descritto la sua notte.
 *
 * Quella regola non si conta. Si contano le altre: la lunghezza delle due
 * versioni, il punto esclamativo, il trattino lungo, il prezzo, i numeri a
 * lettere.
 */
export function controllaTitolo(t: Titolo): EsitoTitolo {
  const out: Rilievo[] = [];
  const p = parole(t.pieno);
  const car = t.meta.trim().length;

  if (t.pieno.trim() === "") out.push(ril("Manca la versione advertorial del titolo.", "ferma", ""));
  else if (p < TITOLO_PIENO_MIN || p > TITOLO_PIENO_MAX) {
    out.push(ril(
      `${p} parole: la versione advertorial sta fra ${TITOLO_PIENO_MIN} e ${TITOLO_PIENO_MAX}.`,
      "avvisa", t.pieno,
    ));
  }

  if (t.meta.trim() === "") out.push(ril("Manca la versione per il campo titolo di Meta.", "ferma", ""));
  else if (car > TITOLO_META_MAX) {
    out.push(ril(`${car} caratteri: sopra ${TITOLO_META_MAX} il titolo si taglia sul feed mobile.`, "ferma", t.meta));
  }

  for (const [dove, testo] of [["advertorial", t.pieno], ["Meta", t.meta]] as const) {
    if (testo.includes("!")) out.push(ril(`Punto esclamativo nel titolo ${dove}.`, "ferma", testo));
    if (/[—–]/.test(testo)) out.push(ril(`Trattino lungo nel titolo ${dove}: si scrive con la virgola.`, "ferma", testo));
    if (RE_PREZZO.test(testo)) {
      out.push(ril(`Prezzo nel titolo ${dove}: il titolo fa sentire riconosciuti, non fa un'offerta.`, "ferma", testo));
    }
    for (const x of numeriALettere(testo)) {
      out.push(ril(`«${x.parola}» a lettere nel titolo ${dove}: in cifre.`, "avvisa", testo));
    }
  }

  return { titolo: t, parole: p, caratteri: car, rilievi: out };
}

// ─────────────────────────────────────────────────────────────
// I desideri
// ─────────────────────────────────────────────────────────────

export type Desiderio = { n: number; testo: string };

/**
 * Sopra questa somiglianza due desideri sono lo stesso desiderio riscritto.
 *
 * **Questo controllo prende solo la metà a buon mercato del test.** Il test
 * vero del metodo è semantico: «voglio dormire meglio» e «voglio più energia»
 * sono lo stesso desiderio con due cappelli, e non condividono una parola —
 * nessun confronto di token li accoppierà mai, e dire il contrario sarebbe
 * vendere una garanzia che non c'è. Quello lo fa il modello.
 *
 * Qui si prende il caso che il modello sbaglia più spesso: lo stesso desiderio
 * consegnato due volte con le parole girate, che letto di fretta sembra due.
 */
export const SOGLIA_GEMELLI = 0.6;

export function desideriGemelli(d: Desiderio[], soglia = SOGLIA_GEMELLI): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < d.length; i++) {
    for (let j = i + 1; j < d.length; j++) {
      if (somiglianza(d[i].testo, d[j].testo) >= soglia) out.push([d[i].n, d[j].n]);
    }
  }
  return out;
}

/** Un desiderio è una frase «voglio…» detta dal cliente, non un beneficio del prodotto. */
export function formaVoglio(testo: string): boolean {
  return /^\s*(voglio|vorrei|i want|i just want)\b/i.test(testo);
}

// ─────────────────────────────────────────────────────────────
// Il lancio
// ─────────────────────────────────────────────────────────────

/** Un ad set per desiderio: il test serve a scoprire quale desiderio il mercato vuole. */
export const AD_SET = 3;
/** Tre ad per ad set: stesso copy, immagine nativa diversa. */
export const AD_PER_SET = 3;
/** I cinque testi principali e i cinque titoli che Meta ruota. */
export const TESTI_PER_SET = 5;
export const TITOLI_PER_SET = 5;

/**
 * Cosa c'è dentro un ad set. Il desiderio è l'unico campo che deve cambiare
 * fra un ad set e l'altro: tutto il resto è ciò che si tiene fermo perché il
 * risultato si possa leggere.
 */
export type Assetto = {
  desiderio: string;
  offerta: string;
  landing: string;
  immagini: string;
  pagina: string;
};

const FISSI = ["offerta", "landing", "immagini", "pagina"] as const;

const ETICHETTA: Record<(typeof FISSI)[number], string> = {
  offerta: "l'offerta",
  landing: "la landing",
  immagini: "le immagini",
  pagina: "la pagina prodotto",
};

/**
 * I campi che si muovono insieme al desiderio, e che quindi rendono il test
 * illeggibile.
 *
 * È il controllo più importante del lancio e il più facile da saltare:
 * cambiare due cose insieme non produce un risultato debole, produce un
 * risultato **che non si può interpretare**. Un ad set che perde avendo anche
 * un'offerta diversa non ha detto niente sul desiderio.
 */
export function variabiliMobili(a: Assetto[]): string[] {
  if (a.length < 2) return [];
  const fuori: string[] = [];
  for (const campo of FISSI) {
    const primo = (a[0][campo] ?? "").trim();
    if (a.some((x) => (x[campo] ?? "").trim() !== primo)) fuori.push(ETICHETTA[campo]);
  }
  return fuori;
}

export type PianoLancio = {
  adSet: number;
  ads: number;
  testi: number;
  titoli: number;
  /** quante coppie hook×titolo Meta può comporre su una singola ad */
  combinazioni: number;
  /** spesa che serve PER AD SET prima che «zero ordini» voglia dire qualcosa */
  spesaPerLeggere: number | null;
  /** con quale probabilità si sbaglia a staccare a quella spesa */
  rischio: number | null;
  giorniPerLeggere: number | null;
  avvisi: string[];
};

export type Soglie = {
  /** dal Control Tower: `v_cpa_target`, non un numero scritto qui */
  cpaTarget: number;
  /** `margin_targets.kill_multiple`, il k di Poisson del brand */
  killMultiple: number;
};

/**
 * Quanta spesa serve, su un ad set, prima che «zero ordini» sia una prova e
 * non un'impressione.
 *
 * È la stessa matematica del Control Tower e viene dallo stesso posto: le
 * conversioni sono eventi rari, quindi a `k × CPA_target` di spesa senza
 * nemmeno un ordine la probabilità di sbagliare a spegnere è `e^(−k)`. Il `k`
 * è quello del brand, non una costante scritta qui: se il CEO lo alza a tre,
 * il lancio diventa più prudente da solo.
 */
export function spesaPerLeggere(s: Soglie): number | null {
  if (!(s.cpaTarget > 0) || !(s.killMultiple > 0)) return null;
  return s.cpaTarget * s.killMultiple;
}

export function rischioDiSbagliare(s: Soglie): number | null {
  if (!(s.killMultiple > 0)) return null;
  return Math.exp(-s.killMultiple);
}

/** Fra quanti giorni il test è leggibile, con questo budget giornaliero. */
export function giorniPerLeggere(budgetGiorno: number, s: Soglie, adSet = AD_SET): number | null {
  const soglia = spesaPerLeggere(s);
  if (soglia == null || !(budgetGiorno > 0) || adSet <= 0) return null;
  return Math.ceil(soglia / (budgetGiorno / adSet));
}

/** Il budget giornaliero che rende il test leggibile entro `giorni`. */
export function budgetPerLeggereIn(giorni: number, s: Soglie, adSet = AD_SET): number | null {
  const soglia = spesaPerLeggere(s);
  if (soglia == null || !(giorni > 0)) return null;
  return (soglia * adSet) / giorni;
}

/** Oltre questo, il test è più lungo della pazienza di chiunque. */
export const GIORNI_ACCETTABILI = 7;

/**
 * Il piano del lancio, guardabile **prima di caricare la carta**.
 *
 * Restituisce i numeri e cosa non torna. Non decide quando scalare: quella è
 * `valutaAd()`, che ha i dati veri davanti.
 */
export function pianoLancio(
  assetti: Assetto[],
  s: Soglie,
  budgetGiorno: number,
  desideri: Desiderio[] = [],
): PianoLancio {
  const avvisi: string[] = [];
  const adSet = assetti.length;

  if (adSet !== AD_SET) {
    avvisi.push(
      `${adSet} ad set invece di ${AD_SET}: il senso del lancio è scoprire QUALE desiderio il mercato vuole, `
      + "e con meno di tre non c'è confronto.",
    );
  }

  for (const campo of variabiliMobili(assetti)) {
    avvisi.push(
      `Cambia anche ${campo} fra un ad set e l'altro: un ad set che perde non dirà niente sul desiderio, `
      + `perché potrebbe aver perso su ${campo}.`,
    );
  }

  const desiderati = assetti.map((a) => a.desiderio.trim().toLowerCase());
  const pieni = desiderati.filter((x) => x !== "");
  if (new Set(pieni).size < pieni.length) {
    avvisi.push("Due ad set portano lo stesso desiderio: uno dei due slot è sprecato.");
  }
  if (desiderati.some((x) => x === "")) {
    avvisi.push("Un ad set senza desiderio dichiarato: è l'unica variabile del test, e non può restare vuota.");
  }

  for (const [a, b] of desideriGemelli(desideri)) {
    avvisi.push(`I desideri ${a} e ${b} sono lo stesso desiderio riscritto: sostituiscine uno.`);
  }
  for (const d of desideri) {
    if (!formaVoglio(d.testo)) {
      avvisi.push(
        `Il desiderio ${d.n} non è scritto come «voglio…»: un desiderio è quello che il cliente vuole, con le sue parole.`,
      );
    }
  }

  const giorni = giorniPerLeggere(budgetGiorno, s, Math.max(1, adSet));
  if (giorni == null) {
    avvisi.push(
      "Senza CPA target non si può dire quanto va speso per leggere il test: la soglia arriva da v_cpa_target, "
      + "e senza costi fissi in recurring_costs è ottimista.",
    );
  } else if (giorni > GIORNI_ACCETTABILI) {
    const b = budgetPerLeggereIn(GIORNI_ACCETTABILI, s, Math.max(1, adSet));
    avvisi.push(
      `Con questo budget servono ${giorni} giorni prima che «zero ordini» significhi qualcosa`
      + (b != null ? `: per leggerlo in ${GIORNI_ACCETTABILI} servono ${b.toFixed(0)} € al giorno.` : "."),
    );
  }

  avvisi.push(
    "Il budget del CBO non si divide in tre: Meta lo sposta dove vede risposta, quindi l'ad set che ne riceve "
    + "meno è quello che resta illeggibile più a lungo, e può essere il vincitore.",
  );

  return {
    adSet,
    ads: adSet * AD_PER_SET,
    testi: TESTI_PER_SET,
    titoli: TITOLI_PER_SET,
    combinazioni: TESTI_PER_SET * TITOLI_PER_SET,
    spesaPerLeggere: spesaPerLeggere(s),
    rischio: rischioDiSbagliare(s),
    giorniPerLeggere: giorni,
    avvisi,
  };
}

// ─────────────────────────────────────────────────────────────
// Il passo del budget
// ─────────────────────────────────────────────────────────────

/** Quanto si muove il budget in un colpo. */
export const PASSO = 0.20;

/**
 * Di quanto muovere il budget, **dato il verdetto del Control Tower**.
 *
 * Qui non si decide se scalare: si decide soltanto di quanto, una volta che
 * `valutaAd()` ha deciso. Il metodo di partenza dice «sali del 20% quando sei
 * sopra il ROAS di pareggio»; il pareggio è il muro, non l'obiettivo, e
 * scalare al pareggio significa scalare qualcosa che non lascia margine. Il
 * verdetto del sistema guarda il CPA target, che è la versione severa della
 * stessa domanda, e questa funzione si limita a tradurlo in un passo.
 */
export function passoBudget(v: Verdetto): number {
  switch (v) {
    case "scala": return PASSO;
    case "modifica": return -PASSO;
    case "stacca": return -1;
    default: return 0;
  }
}
