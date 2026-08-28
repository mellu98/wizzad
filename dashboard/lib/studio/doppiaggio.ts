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
