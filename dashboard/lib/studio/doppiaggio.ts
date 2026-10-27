// Doppiare un video che esiste già, e rimettergli i sottotitoli nella lingua
// nuova coprendo quelli incisi dentro il girato.
//
// È il framework più economico dello Studio, e la ragione è che **non genera
// nessuna clip**: il video ce l'hai, si rifà solo la voce (ElevenLabs, che sta
// nell'abbonamento flat e non tocca il tetto AI) e si ridisegnano i
// sottotitoli in montaggio. Il costo di un'ad da zero è 5,64 € di mediana
// misurata; qui il costo di generazione è zero — e diventa 0,36 € a clip solo
// se si sceglie il lip-sync.
//
// Tutto puro: qui non si chiama niente. Le prove stanno in
// `scripts/prova-doppiaggio.ts`.
//
// ── Le tre cose che questo file decide, e perché nessuna è ovvia ───────────
//
// 1. **Una battuta doppiata non ci sta nella finestra di prima.** Ogni lingua
//    ha una densità diversa — quante parole entrano in un secondo di parlato —
//    ed è già misurata in `lib/lingue.ts`. Tradurre dall'inglese al tedesco
//    significa mettere in dieci secondi un parlato che ne vorrebbe quattordici.
//    Il doppiaggio che sfora non produce un errore: produce un video in cui la
//    voce continua mentre l'inquadratura è già cambiata, e lo scopri al render.
//    Qui si dichiara PRIMA, blocco per blocco, con il rimedio.
//
// 2. **La fascia che copre e il sottotitolo che si legge sono due cose
//    diverse.** La fascia va dimensionata su quello che deve NASCONDERE — i
//    sottotitoli incisi nel girato, che sono più larghi e più bassi di quelli
//    nuovi — non sul testo che deve ospitare. Una fascia cucita sul testo
//    nuovo lascia scoperti i bordi di quello vecchio, e due strati di
//    sottotitoli diversi sono l'unico difetto che nessuno perdona.
//
// 3. **I sottotitoli seguono il doppiaggio, non il girato.** Sono il testo
//    nuovo sulle finestre del parlato nuovo. Riusare i tempi della lingua di
//    partenza produce sottotitoli che anticipano o inseguono la voce.

import { parolePerDurata } from "@/lib/studio/prompting";
import { lingua, nomeLingua } from "@/lib/lingue";

// ─────────────────────────────────────────────────────────────
// I blocchi di doppiaggio
// ─────────────────────────────────────────────────────────────

export type Parola = { testo: string; da: number; a: number };

export type Blocco = {
  /** secondi dall'inizio del video */
  da: number;
  a: number;
  /** il parlato originale, per intero */
  testo: string;
  /** quanto silenzio c'è prima del blocco dopo: è la finestra rubabile */
  silenzioDopo: number;
};

export const durata = (b: Blocco): number => Math.max(0, b.a - b.da);

/** La pausa oltre la quale il parlato ha davvero respirato. */
const RESPIRO = 0.45;

/** Un blocco più lungo di così non si doppia in un pezzo solo: la voce non
 *  regge il respiro e l'errore di sincrono si accumula fino a vedersi. */
const MAX_BLOCCO = 14;

/**
 * Le parole raggruppate nei blocchi che verranno doppiati.
 *
 * Il taglio si aggancia **al silenzio vero**, non a un conteggio di parole: la
 * voce nuova deve poter respirare dove respirava quella vecchia, o il
 * montaggio sente due ritmi diversi sopra le stesse immagini.
 *
 * Il respiro qui è più lungo di quello dei sottotitoli (0,45 s contro 0,32):
 * una riga di sottotitolo si spezza spesso e non si sente, un blocco di
 * doppiaggio spezzato troppo produce una voce a scatti.
 */
export function blocchi(parole: Parola[], respiro = RESPIRO, max = MAX_BLOCCO): Blocco[] {
  const buone = parole
    .filter((p) => p.testo.trim() !== "" && p.a > p.da)
    .sort((a, b) => a.da - b.da);
  if (buone.length === 0) return [];

  const out: { parole: Parola[] }[] = [{ parole: [buone[0]] }];
  for (let i = 1; i < buone.length; i += 1) {
    const p = buone[i];
    const corr = out[out.length - 1];
    const inizio = corr.parole[0].da;
    const pausa = p.da - corr.parole[corr.parole.length - 1].a;
    // Si spezza al silenzio, oppure quando il blocco è diventato troppo lungo
    // per una presa sola. Mai nel mezzo di due parole attaccate.
    if (pausa >= respiro || p.a - inizio > max) out.push({ parole: [p] });
    else corr.parole.push(p);
  }

  return out.map((g, i) => {
    const da = g.parole[0].da;
    const a = g.parole[g.parole.length - 1].a;
    const dopo = out[i + 1];
    return {
      da, a,
      testo: g.parole.map((p) => p.testo.trim()).join(" "),
      silenzioDopo: dopo ? Math.max(0, dopo.parole[0].da - a) : 0,
    };
  });
}

// ─────────────────────────────────────────────────────────────
// La tenuta: la battuta tradotta ci sta?
// ─────────────────────────────────────────────────────────────

/** Quante parole di una lingua entrano in una finestra. */
export function capienza(secondi: number, linguaId: string): number {
  return parolePerDurata(secondi, linguaId).max;
}

export type Rimedio = "sta" | "stringi" | "allunga" | "accelera" | "spezza";

export type Tenuta = {
  /** parole della traduzione */
  parole: number;
  /** parole che la finestra regge nella lingua di arrivo */
  capienza: number;
  /** quanto sfora, in parole. Zero o negativo = ci sta */
  sforo: number;
  /** di quanto andrebbe allungata la finestra, in secondi */
  secondiMancanti: number;
  /** il rimedio meno dannoso fra quelli disponibili */
  rimedio: Rimedio;
  /** quanto si dovrebbe accelerare il parlato per farcelo stare */
  accelerazione: number;
};

/** Oltre questa accelerazione il parlato si sente innaturale. Non è una
 *  preferenza: è la soglia a cui una voce sintetica inizia a suonare come
 *  una voce sintetica, ed è il motivo per cui esiste il doppiaggio adattato. */
export const ACCELERAZIONE_MAX = 1.08;

/**
 * La battuta tradotta entra nella finestra che aveva l'originale?
 *
 * Il rimedio proposto è **il meno dannoso fra quelli davvero disponibili**, in
 * quest'ordine:
 *
 *   - `allunga` — c'è silenzio dopo, e la finestra si estende. Costa zero e
 *     non si sente: è sempre la prima scelta quando esiste;
 *   - `stringi` — la traduzione si riscrive più corta. Costa millesimi perché
 *     è testo, e va fatto prima di incidere l'audio;
 *   - `accelera` — solo se resta sotto la soglia. Sopra, si sente;
 *   - `spezza` — la finestra è troppo corta per il contenuto: il blocco va
 *     diviso, o la scena non regge la traduzione.
 *
 * Non esiste il rimedio «tagliare la battuta»: quello che si taglia è
 * argomento che il copy originale aveva deciso di dire.
 */
export function tenuta(b: Blocco, tradotto: string, linguaId: string): Tenuta {
  const d = durata(b);
  const parole = tradotto.trim() === "" ? 0 : tradotto.trim().split(/\s+/).length;
  const cap = capienza(d, linguaId);
  const sforo = parole - cap;
  // Le parole al secondo che la lingua regge, dalla capienza stessa: così il
  // conto resta uno solo e non si sfasa se la tabella cambia.
  const alSecondo = d > 0 ? cap / d : 0;
  const secondiMancanti = sforo > 0 && alSecondo > 0 ? sforo / alSecondo : 0;
  const accelerazione = cap > 0 ? Math.max(1, parole / cap) : Infinity;

  let rimedio: Rimedio = "sta";
  if (sforo > 0) {
    if (b.silenzioDopo >= secondiMancanti) rimedio = "allunga";
    else if (sforo <= Math.max(1, Math.round(cap * 0.15))) rimedio = "stringi";
    else if (accelerazione <= ACCELERAZIONE_MAX) rimedio = "accelera";
    else rimedio = "spezza";
  }
  return { parole, capienza: cap, sforo, secondiMancanti, rimedio, accelerazione };
}

// ─────────────────────────────────────────────────────────────
// La fascia che copre i sottotitoli incisi
// ─────────────────────────────────────────────────────────────

/** Una regione del fotogramma, in frazioni di altezza dall'alto (0 = bordo
 *  superiore, 1 = inferiore). */
export type Regione = { da: number; a: number };

/** Dove stanno i sottotitoli in un verticale, quando non si sa: la fascia
 *  standard del formato 9:16 sui social. È un punto di partenza dichiarato,
 *  non una misura — chi carica il video la corregge guardandolo. */
export const REGIONE_TIPICA: Regione = { da: 0.74, a: 0.92 };

export type Fascia = {
  da: number;
  a: number;
  /** quanta parte dell'altezza copre */
  quota: number;
  /** dove va messo il testo nuovo perché stia dentro la fascia */
  centroTesto: number;
  /** la fascia mangia troppo fotogramma? */
  invadente: boolean;
};

/** Oltre un quarto dell'altezza la fascia smette di essere una copertura e
 *  diventa una barra nera con dentro un video. */
export const QUOTA_INVADENTE = 0.25;

/**
 * La fascia che nasconde i sottotitoli incisi nel girato.
 *
 * Il margine non è cosmetico: i sottotitoli originali hanno un contorno e
 * un'ombra che escono dal riquadro del testo, e una fascia tagliata sulla
 * misura esatta lascia una riga di alone che si vede benissimo su uno sfondo
 * chiaro. Il margine di default è il 2% dell'altezza per lato.
 *
 * La fascia viene **serrata dentro il fotogramma**: una regione dichiarata
 * male non deve produrre una fascia che esce dallo schermo, perché in
 * montaggio si vedrebbe come un rettangolo tagliato invece che come uno
 * sfondo.
 */
export function fasciaCopertura(r: Regione = REGIONE_TIPICA, margine = 0.02): Fascia {
  const alto = Math.max(0, Math.min(1, Math.min(r.da, r.a) - margine));
  const basso = Math.max(0, Math.min(1, Math.max(r.da, r.a) + margine));
  const quota = Math.max(0, basso - alto);
  return {
    da: alto, a: basso, quota,
    centroTesto: alto + quota / 2,
    invadente: quota > QUOTA_INVADENTE,
  };
}

/**
 * Il sottotitolo nuovo sta dentro la fascia?
 *
 * Se non ci sta, la fascia non serve a niente: si vede il testo nuovo fuori
 * dallo sfondo e quello vecchio coperto sotto, cioè il difetto peggiore dei
 * due messi insieme. `altezzaTesto` è quanto occupa il testo in frazione di
 * altezza, e dipende dal corpo dei sottotitoli.
 */
export function testoDentroLaFascia(f: Fascia, altezzaTesto: number): boolean {
  return altezzaTesto <= f.quota + 1e-9;
}

// ─────────────────────────────────────────────────────────────
// Il piano
// ─────────────────────────────────────────────────────────────

export type Voce = { blocco: Blocco; tradotto: string; tenuta: Tenuta };

export type Piano = {
  blocchi: number;
  /** durata del parlato, in secondi */
  parlato: number;
  /** quanti blocchi non ci stanno e come si rimediano */
  daSistemare: number;
  perRimedio: Record<Rimedio, number>;
  /** i blocchi che nessun rimedio salva: vanno spezzati o riscritti */
  bloccanti: number;
  /** costo di generazione video: zero senza lip-sync */
  costo: number;
  /** cosa non torna, in chiaro */
  avvisi: string[];
};

/** Il lip-sync di una clip, misurato su 15 generazioni consolidate. */
export const COSTO_LIPSYNC = 0.364;

/**
 * Il piano di un doppiaggio, guardabile **prima di incidere l'audio**.
 *
 * È lo stesso principio della prova pilota e del confronto di una variante: il
 * passo che costa zero è il testo, e la revisione va fatta lì. Un piano che si
 * legge dopo aver doppiato venti blocchi è un piano che non serve a niente.
 */
export function piano(voci: Voce[], opzioni: {
  linguaArrivo: string;
  lipSync?: boolean;
  fascia?: Fascia;
  /** quanto occupa il sottotitolo nuovo, in frazione di altezza */
  altezzaTesto?: number;
} ): Piano {
  const perRimedio: Record<Rimedio, number> = { sta: 0, stringi: 0, allunga: 0, accelera: 0, spezza: 0 };
  for (const v of voci) perRimedio[v.tenuta.rimedio] += 1;

  const parlato = voci.reduce((t, v) => t + durata(v.blocco), 0);
  const daSistemare = voci.length - perRimedio.sta;
  const avvisi: string[] = [];

  if (perRimedio.spezza > 0) {
    avvisi.push(
      `${perRimedio.spezza} ${perRimedio.spezza === 1 ? "battuta non ci sta" : "battute non ci stanno"} `
      + `in ${nomeLingua(opzioni.linguaArrivo)} nemmeno accelerando: vanno spezzate o riscritte più corte.`,
    );
  }
  if (perRimedio.accelera > 0) {
    avvisi.push(
      `${perRimedio.accelera} ${perRimedio.accelera === 1 ? "battuta va accelerata" : "battute vanno accelerate"}: `
      + `sotto l'8% non si sente, ma è il primo posto dove il doppiaggio suona finto.`,
    );
  }

  const f = opzioni.fascia;
  if (f?.invadente) {
    avvisi.push(
      `La fascia copre il ${Math.round(f.quota * 100)}% dell'altezza: non è più una copertura, `
      + `è una barra con dentro un video. Verifica dove stanno davvero i sottotitoli incisi.`,
    );
  }
  if (f && opzioni.altezzaTesto !== undefined && !testoDentroLaFascia(f, opzioni.altezzaTesto)) {
    avvisi.push(
      "Il sottotitolo nuovo è più alto della fascia: si vedrebbe il testo nuovo fuori dallo sfondo "
      + "e quello vecchio coperto sotto. Alza la fascia o riduci il corpo.",
    );
  }
  if (opzioni.lipSync !== true) {
    avvisi.push(
      "Senza lip-sync le labbra restano quelle della lingua di partenza. Su un volto che parla in "
      + "primo piano si vede; su voce fuori campo, mani e b-roll no.",
    );
  }

  return {
    blocchi: voci.length,
    parlato,
    daSistemare,
    perRimedio,
    bloccanti: perRimedio.spezza,
    costo: opzioni.lipSync ? voci.length * COSTO_LIPSYNC : 0,
    avvisi,
  };
}

/** Il doppiaggio è consegnabile? Un blocco che nessun rimedio salva ferma la
 *  consegna: si scoprirebbe guardando il montato, cioè dopo. */
export function pronto(p: Piano): boolean {
  return p.blocchi > 0 && p.bloccanti === 0;
}

/**
 * I sottotitoli del doppiaggio: il testo NUOVO sulle finestre del parlato
 * nuovo, non su quelle di prima.
 *
 * Le finestre si estendono dove il rimedio era «allunga», perché è
 * esattamente quello che il rimedio dice di fare — e un sottotitolo che
 * finisce prima della voce che lo pronuncia è lo stesso difetto di un
 * doppiaggio fuori sincrono, solo scritto.
 */
export function sottotitoliDoppiati(voci: Voce[]): { da: number; a: number; testo: string }[] {
  return voci.map((v) => {
    const estende = v.tenuta.rimedio === "allunga" ? v.tenuta.secondiMancanti : 0;
    return {
      da: v.blocco.da,
      a: v.blocco.a + Math.min(estende, v.blocco.silenzioDopo),
      testo: v.tradotto,
    };
  });
}

/** La lingua di arrivo esiste nel catalogo? Un id inventato non fallisce:
 *  ripiega sull'italiano e consegna un doppiaggio nella lingua sbagliata. */
export function linguaValida(id: string): boolean {
  return lingua(id).id === id;
}

// ─────────────────────────────────────────────────────────────
// Il passo zero: capire che video è
//
// Tutto quello che sta sopra presume due cose — che ci sia una voce da
// doppiare, e che i sottotitoli stiano in una fascia. Provato su un'ad vera
// (NØRD BODY, 27,9 s, 720×1280) nessuna delle due era verificata:
//
//   · l'audio era **musica**, non parlato. 75% dell'energia sotto i 200 Hz,
//     un battito a 128 BPM, e 0,6% di tempo sotto la soglia di silenzio
//     contro il 15–30% di un parlato. Trascriverlo avrebbe prodotto parole
//     inventate, doppiate e consegnate come traduzione;
//   · non c'era **nessuna fascia**: il testo stava fra il 20% e l'80%
//     dell'altezza, e il fondo del fotogramma era libero il 100% del tempo.
//     Una fascia che avesse coperto tutto sarebbe stata il 72% del video.
//
// Da qui: prima si misura, poi si decide. Il passo zero costa niente e
// impedisce di consegnare un doppiaggio di una cosa che non parla.
// ─────────────────────────────────────────────────────────────

export type Suono = {
  /** quota dell'energia sotto i 200 Hz */
  bassi: number;
  /** quota di tempo sotto la soglia di silenzio */
  silenzio: number;
};

/** Sotto questa quota di silenzio non è parlato: una voce respira. */
export const SILENZIO_MINIMO_PARLATO = 0.08;
/** Sopra questa quota di bassi è una base musicale. */
export const BASSI_MUSICA = 0.5;

/**
 * C'è una voce da doppiare, o è solo musica?
 *
 * Due misure, e servono entrambe perché ognuna da sola sbaglia: una voce su
 * un tappeto musicale ha i bassi alti, e una canzone recitata ha le pause.
 * Insieme non si smentiscono.
 */
export function haParlato(s: Suono): boolean {
  return s.silenzio >= SILENZIO_MINIMO_PARLATO && s.bassi < BASSI_MUSICA;
}

export type Testo = {
  /** dove sta, in frazioni di altezza */
  regione: Regione;
  /** si muove o compare in dattilografia? */
  animato: boolean;
  /** ha un fondo pieno sotto (pillola, barra, card)? */
  suFondo: boolean;
};

export type Copertura =
  | { modo: "niente"; perche: string }
  | { modo: "sostituisci"; perche: string }
  | { modo: "fascia"; fascia: Fascia; costoFotogramma: number; perche: string }
  | { modo: "impossibile"; perche: string };

/**
 * Come si copre un testo inciso, deciso su quello che il video è davvero.
 *
 * Le quattro risposte, e tutte e quattro sono uscite dalla prova sul campo:
 *
 *   · **`sostituisci`** — il testo sta su un fondo pieno. Si ridisegna la
 *     stessa pillola col testo nuovo e il risultato è indistinguibile
 *     dall'originale. È il caso migliore, ed è più comune di quanto sembri
 *     nelle ads social;
 *   · **`fascia`** — testo nudo sul girato. Si copre, ma **serve opacità
 *     piena**: una fascia semitrasparente non copre, attenua — all'82% il
 *     testo di sotto si legge ancora. E una fascia opaca nasconde anche il
 *     girato: il costo si dichiara in percentuale di fotogramma;
 *   · **`impossibile`** — il testo è animato e nudo. Una copertura statica
 *     non prende un testo che scorre: si scopre a metà clip, ed è
 *     esattamente quello che è successo provando;
 *   · **`niente`** — non c'è nessun testo lì sotto. È il caso dell'ad
 *     provata, e la risposta giusta è mettere i sottotitoli nuovi dove il
 *     fotogramma è libero, senza coprire nulla.
 */
export function comeCoprire(t: Testo | null, margine = 0.02): Copertura {
  if (!t) {
    return { modo: "niente", perche: "Nessun testo inciso: i sottotitoli nuovi vanno dove il fotogramma è libero." };
  }
  if (t.suFondo) {
    return { modo: "sostituisci", perche: "Il testo sta su un fondo pieno: si ridisegna lo stesso fondo col testo nuovo, e non si vede la differenza." };
  }
  if (t.animato) {
    return { modo: "impossibile", perche: "Il testo è animato e senza fondo: una copertura ferma non segue un testo che si muove, e si scopre a metà clip." };
  }
  const f = fasciaCopertura(t.regione, margine);
  return {
    modo: "fascia", fascia: f, costoFotogramma: f.quota,
    perche: `Testo nudo sul girato: serve una fascia OPACA — una semitrasparente attenua e basta. `
          + `Costa il ${Math.round(f.quota * 100)}% del fotogramma.`,
  };
}

/** Il fondo del fotogramma è libero abbastanza per i sottotitoli nuovi?
 *  Se sì, non si copre niente — che è sempre il risultato migliore. */
export function fondoLibero(occupate: Regione[], da = 0.80): boolean {
  return occupate.every((r) => Math.max(r.da, r.a) <= da);
}

// ─────────────────────────────────────────────────────────────
// I sottotitoli che seguono la voce NUOVA, riga per riga
//
// Un blocco di doppiaggio dura fino a 14 secondi: messo sullo schermo intero
// era un muro di testo fermo mentre la voce andava avanti. Le righe si
// costruiscono dai tempi veri della sintesi (`with-timestamps`), corte —
// tre parole, una riga sola a schermo — e **contigue dentro la finestra del
// pezzo**: ogni riga resta fino a quando parte la successiva. Non è
// un'estetica: sotto c'è la fascia che copre i sottotitoli incisi, e una
// fascia che si spegne fra una riga e l'altra lascia lampeggiare il testo
// originale per un decimo di secondo, venti volte in un'ad.
// ─────────────────────────────────────────────────────────────

export type RigaDoppiata = { testo: string; da: number; a: number };

export type RigheDoppiate = {
  righe: RigaDoppiata[];
  /** di quanto la voce sfora la finestra del pezzo, in secondi */
  sforo: number;
  /** parole che cadono dopo la fine della finestra: non si sentiranno */
  tagliate: number;
  /** true = senza tempi veri, righe distribuite sulla lunghezza del testo */
  stimate: boolean;
};

/** Una riga che sta su una riga sola, anche a corpo pieno su un verticale. */
export const PAROLE_RIGA = 3;
export const CARATTERI_RIGA = 22;

const r2 = (n: number) => Math.round(n * 100) / 100;

function gruppi<T>(voci: T[], testo: (x: T) => string, staccaPrima?: (x: T, prec: T) => boolean): T[][] {
  const out: T[][] = [];
  let g: T[] = [];
  for (const v of voci) {
    const lung = [...g, v].map(testo).join(" ").length;
    const prec = g[g.length - 1];
    if (g.length && (g.length >= PAROLE_RIGA || lung > CARATTERI_RIGA || (staccaPrima && prec && staccaPrima(v, prec)))) {
      out.push(g); g = [];
    }
    g.push(v);
  }
  if (g.length) out.push(g);
  return out;
}

/**
 * Le righe di un pezzo doppiato, sul tempo del MONTAGGIO.
 *
 * `parole` sono i tempi della voce nuova dal suo inizio (la voce parte
 * all'inizio del pezzo); `finestra` è dove sta il pezzo nel montaggio. Senza
 * parole (la sintesi coi tempi non è riuscita) il testo si spezza uguale e le
 * righe si distribuiscono in proporzione ai caratteri — dichiarato con
 * `stimate`, perché una stima venduta per misura è il difetto peggiore.
 */
export function righeDoppiate(
  parole: Parola[] | null | undefined,
  testo: string,
  finestra: { da: number; a: number },
): RigheDoppiate {
  const lung = Math.max(0.3, finestra.a - finestra.da);
  const buone = (parole ?? []).filter((p) => p.testo.trim() && p.a >= p.da).sort((x, y) => x.da - y.da);

  if (buone.length === 0) {
    const tok = testo.trim().split(/\s+/).filter(Boolean);
    if (tok.length === 0) return { righe: [], sforo: 0, tagliate: 0, stimate: true };
    const gs = gruppi(tok, (t) => t);
    const tot = gs.reduce((n, g) => n + g.join(" ").length, 0) || 1;
    let t = finestra.da;
    const righe = gs.map((g, i) => {
      const da = t;
      t = i === gs.length - 1 ? finestra.a : t + lung * (g.join(" ").length / tot);
      return { testo: g.join(" "), da: r2(da), a: r2(t) };
    });
    return { righe, sforo: 0, tagliate: 0, stimate: true };
  }

  const fine = buone[buone.length - 1].a;
  const sforo = Math.max(0, fine - lung);
  const dentro = buone.filter((p) => p.da < lung);
  const tagliate = buone.length - dentro.length;
  const gs = gruppi(dentro, (p) => p.testo.trim(), (p, prec) => p.da - prec.a > 0.6);
  const righe = gs.map((g, i) => ({
    testo: g.map((p) => p.testo.trim()).join(" "),
    // La prima riga parte col pezzo, le altre quando si dice la loro prima
    // parola; ognuna resta fino alla successiva, l'ultima fino a fine pezzo.
    da: r2(finestra.da + (i === 0 ? 0 : g[0].da)),
    a: 0,
  }));
  righe.forEach((r, i) => { r.a = r2(i < righe.length - 1 ? righe[i + 1].da : finestra.a); });
  return { righe: righe.filter((r) => r.a - r.da >= 0.05), sforo: r2(sforo), tagliate, stimate: false };
}

// ─────────────────────────────────────────────────────────────
// La banda che copre: dalla fascia alle manopole dell'editor
// ─────────────────────────────────────────────────────────────

/** Il corpo delle scritte nel render: 64 px a misura 1, interlinea 1,15. */
const RIGA_PX = 64 * 1.15;
/** `padY` dell'editor è in quarti di em del corpo: 16 px per unità. */
const PAD_PX = 64 * 0.25;

/**
 * Le manopole della scritta che copre una fascia: dove centrarla (`y`, %
 * dall'alto) e quanto far debordare lo sfondo (`padY`) perché la banda sia
 * alta quanto la fascia, non quanto il testo nuovo. Il conto presume una riga
 * sola — è il motivo per cui le righe doppiate stanno sotto `CARATTERI_RIGA`:
 * una riga che va a capo alza la banda e la fa ballare.
 */
export function bandaPerFascia(f: Fascia, formato = "9:16"): { y: number; padY: number } {
  const altezza = formato === "9:16" || formato === "4:5" ? 1920 : 1080;
  const serve = f.quota * altezza;
  const padY = Math.ceil(Math.max(0, serve - RIGA_PX) / 2 / PAD_PX);
  return { y: r2(Math.min(98, Math.max(2, f.centroTesto * 100))), padY: Math.min(40, Math.max(1, padY)) };
}

// ─────────────────────────────────────────────────────────────
// Dove sta il testo inciso: la lettura dei fotogrammi
// ─────────────────────────────────────────────────────────────

export type LetturaTesto = Testo & { coloreFondo: string | null; coloreTesto: string | null };

const HEX = /^#[0-9a-f]{6}$/i;
const frazione = (v: unknown): number | null => {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  // Il modello a volte risponde in percentuale: 74 è 0,74, non fuori schermo.
  const f = n > 1 && n <= 100 ? n / 100 : n;
  return f >= 0 && f <= 1 ? f : null;
};

/**
 * La lettura del modello, resa affidabile prima di decidere qualcosa.
 *
 * Nessun testo dichiarato, o una regione che non si legge (un estremo
 * mancante, alta zero) = `null`: «non c'è niente da coprire» detto con
 * sicurezza è meglio di una fascia messa a caso, e chi guarda il video può
 * sempre accenderla a mano.
 */
export function normalizzaTestoInciso(raw: unknown): LetturaTesto | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (r.c_e_testo !== true) return null;
  const da = frazione(r.da);
  const a = frazione(r.a);
  if (da == null || a == null || Math.abs(a - da) < 0.01) return null;
  const col = (v: unknown) => (typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : null);
  return {
    regione: { da: Math.min(da, a), a: Math.max(da, a) },
    animato: r.animato === true,
    suFondo: r.su_fondo === true,
    coloreFondo: col(r.colore_fondo),
    coloreTesto: col(r.colore_testo),
  };
}

// ─────────────────────────────────────────────────────────────
// La scomposizione: in che sezioni si divide, e perché in quell'ordine
//
// È il passo 6 della SOP dello swipe: prima di riscrivere si capisce perché
// quella sequenza funziona. Il modello legge i blocchi e dice dove comincia e
// dove finisce ogni sezione **per numero di blocco**; i secondi li mette il
// codice, dai tempi veri della trascrizione. Un modello a cui si chiedono i
// secondi li arrotonda, li inventa, o li prende dal suo senso del ritmo — e
// uno schema con i tempi sbagliati porta un montaggio sbagliato.
// ─────────────────────────────────────────────────────────────

export type SezioneAd = {
  nome: string;
  /** blocchi compresi, 1-based, estremi inclusi */
  blocchi: [number, number];
  da: number;
  a: number;
  /** che lavoro fa nella vendita */
  lavoro: string;
  /** il ritmo di questa parte: tagli veloci, pausa, accelerazione… */
  ritmo: string | null;
};

export type Scomposizione = {
  angolo: string;
  perche_ordine: string;
  sezioni: SezioneAd[];
  avvisi: string[];
};

/** Oltre questo non è una scomposizione, è la trascrizione rinumerata. */
export const SEZIONI_MAX = 12;

export function normalizzaScomposizione(raw: unknown, bl: Blocco[]): Scomposizione {
  const r = (raw ?? {}) as Record<string, unknown>;
  const testo = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const n = bl.length;
  const avvisi: string[] = [];
  const grezze = Array.isArray(r.sezioni) ? r.sezioni as Record<string, unknown>[] : [];

  const sezioni: SezioneAd[] = [];
  let ultimo = 0;
  for (const s of grezze
    .map((s) => ({ s, i: Math.round(Number(s?.da_blocco)), j: Math.round(Number(s?.a_blocco)) }))
    .filter((x) => Number.isFinite(x.i) && Number.isFinite(x.j))
    .sort((x, y) => x.i - y.i)) {
    // Una sezione che comincia dentro la precedente perde la parte già presa:
    // due sezioni sullo stesso blocco direbbero due lavori per una frase.
    const i = Math.max(1, s.i, ultimo + 1);
    const j = Math.min(n, Math.max(s.j, s.i));
    if (i > j) continue;
    const nome = testo(s.s.nome, 40);
    if (!nome) continue;
    sezioni.push({
      nome, blocchi: [i, j],
      da: r2(bl[i - 1].da), a: r2(bl[j - 1].a),
      lavoro: testo(s.s.lavoro, 240),
      ritmo: testo(s.s.ritmo, 160) || null,
    });
    ultimo = j;
    if (sezioni.length >= SEZIONI_MAX) break;
  }

  const coperti = sezioni.reduce((t, s) => t + (s.blocchi[1] - s.blocchi[0] + 1), 0);
  if (n > 0 && sezioni.length === 0) avvisi.push("Il modello non ha restituito sezioni leggibili: riprova.");
  else if (coperti < n) avvisi.push(`${n - coperti} ${n - coperti === 1 ? "blocco non è assegnato" : "blocchi non sono assegnati"} a nessuna sezione.`);

  return {
    angolo: testo(r.angolo, 240),
    perche_ordine: testo(r.perche_ordine, 600),
    sezioni, avvisi,
  };
}
