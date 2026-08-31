// La mappa dei parlanti di un podcast, e quante generazioni servono davvero.
//
// È il cuore operativo del formato «ad podcast»: due voci che conversano, e
// un modello video che tiene **un volto per generazione** e **rifà la voce
// da capo a ogni generazione**. Da questi due vincoli discende tutto:
//
//   > **un parlante = una generazione**, o il minor numero possibile.
//
// Generare una clip per battuta è l'errore che costa di più, e per tre
// ragioni insieme: una riga sola non arriva al minimo di durata e torna
// imbottita di silenzio; ogni clip tira una voce nuova, quindi lo stesso
// conduttore cambia timbro a metà conversazione; e si paga tre volte quello
// che serve. Un copione a due voci da nove battute sta in **tre**
// generazioni, non in nove.
//
// Tutto puro: qui non si chiama niente. Le prove stanno in
// `scripts/prova-podcast-parlanti.ts`.
//
// ── Una sola verità sul ritmo del parlato ─────────────────────────────────
//
// Il metodo di partenza stima la durata come «parole ÷ 3». Questo progetto
// ha già una tabella durata→parole, misurata sulla propria uscita, in
// `prompting.ts` — ed è quella che decide i prompt di ogni clip. Due tabelle
// per la stessa grandezza fisica sono due verità: qui si usa **quella che
// c'è già**, così se il ritmo viene ritarato una volta cambia ovunque.
//
// (Le due sono compatibili: la tabella dà circa 3,5 parole al secondo a
// dieci secondi, il «÷ 3» è leggermente più prudente.)

import { parolePerDurata } from "@/lib/studio/prompting";
import { LINGUA_DEFAULT } from "@/lib/lingue";

// ─────────────────────────────────────────────────────────────
// La finestra del modello
// ─────────────────────────────────────────────────────────────

/** Sotto questa durata il modello imbottisce di silenzio invece di
 *  restituire una clip corta: una battuta sola non basta mai. */
export const MIN_S = 5;
/** Sopra questa durata il modello non genera: è il tetto che impone lo
 *  spezzamento di un parlante logorroico. */
export const MAX_S = 15;
/** Il respiro che il modello lascia fra una battuta e l'altra, e che in
 *  montaggio diventa il punto di taglio. Va tenuto fuori dal conto delle
 *  parole, o la clip sfora. */
export const BUFFER_S = 1.5;

export type Battuta = { chi: string; testo: string };

export type Parlante = {
  chi: string;
  battute: Battuta[];
  parole: number;
};

/** Le parole di una battuta. Vuota = zero, non una. */
export const parole = (s: string): number => {
  const t = s.trim();
  return t === "" ? 0 : t.split(/\s+/).length;
};

/**
 * Le battute raggruppate per parlante, **nell'ordine di prima comparsa**.
 *
 * L'ordine conta perché la prima voce che si sente è quella che stabilisce
 * il tono della conversazione: presentarla per seconda nella mappa fa
 * generare per prima la risposta, e chi legge il piano perde il filo.
 */
export function mappaParlanti(battute: Battuta[]): Parlante[] {
  const ordine: string[] = [];
  const per = new Map<string, Battuta[]>();
  for (const b of battute) {
    const chi = b.chi.trim();
    if (chi === "" || parole(b.testo) === 0) continue;
    if (!per.has(chi)) { per.set(chi, []); ordine.push(chi); }
    per.get(chi)!.push({ chi, testo: b.testo.trim() });
  }
  return ordine.map((chi) => {
    const bs = per.get(chi)!;
    return { chi, battute: bs, parole: bs.reduce((t, b) => t + parole(b.testo), 0) };
  });
}

// ─────────────────────────────────────────────────────────────
// Da parole a secondi
// ─────────────────────────────────────────────────────────────

/**
 * Quanti secondi servono a dire `n` parole, col ritmo della lingua.
 *
 * Si cerca la durata più corta che le regge, poi si aggiunge il respiro fra
 * le battute. Non è un'inversione algebrica ma una ricerca sulla tabella
 * vera: la tabella non è lineare, e linearizzarla sarebbe inventare un
 * ritmo che nessuno ha misurato.
 */
export function secondiPerParole(n: number, linguaId: string = LINGUA_DEFAULT, battute = 1): number {
  if (n <= 0) return 0;
  for (let s = 1; s <= 90; s += 1) {
    if (parolePerDurata(s, linguaId).max >= n) {
      // Il respiro serve FRA le battute: con una sola non c'è nulla in mezzo.
      return s + Math.max(0, battute - 1) * BUFFER_S;
    }
  }
  return 90;
}

// ─────────────────────────────────────────────────────────────
// Lo spezzamento
// ─────────────────────────────────────────────────────────────

export type Generazione = {
  chi: string;
  battute: Battuta[];
  parole: number;
  /** durata stimata, già col respiro fra le battute */
  secondi: number;
  /** sta dentro la finestra del modello? */
  dentro: boolean;
  /** perché è fuori, quando lo è */
  fuori: "corta" | "lunga" | null;
};

/**
 * Le generazioni di un parlante: una sola se ci sta, altrimenti spezzata.
 *
 * Lo spezzamento si ferma **alla battuta**: una generazione contiene sempre
 * almeno una battuta intera. Tagliare a metà di una frase produrrebbe una
 * clip che finisce a bocca aperta, e in montaggio non si ricuce — le due
 * metà hanno due voci diverse, perché ogni generazione rifà la voce.
 *
 * Il criterio è la durata e non il conteggio di parole: la soglia «circa 45
 * parole» del metodo è il tetto di 15 secondi tradotto in inglese, e in una
 * lingua più lenta cade prima. Qui si guarda direttamente i secondi.
 */
export function generazioniDi(p: Parlante, linguaId: string = LINGUA_DEFAULT): Generazione[] {
  const fatta = (bs: Battuta[]): Generazione => {
    const w = bs.reduce((t, b) => t + parole(b.testo), 0);
    const s = secondiPerParole(w, linguaId, bs.length);
    return {
      chi: p.chi, battute: bs, parole: w, secondi: s,
      dentro: s >= MIN_S && s <= MAX_S,
      fuori: s < MIN_S ? "corta" : s > MAX_S ? "lunga" : null,
    };
  };

  if (p.battute.length === 0) return [];
  const tutta = fatta(p.battute);
  if (tutta.secondi <= MAX_S) return [tutta];

  // Si riempie finché ci sta, e si chiude alla battuta prima di sforare.
  const out: Generazione[] = [];
  let corr: Battuta[] = [];
  for (const b of p.battute) {
    const prova = [...corr, b];
    if (corr.length > 0 && fatta(prova).secondi > MAX_S) {
      out.push(fatta(corr));
      corr = [b];
    } else {
      corr = prova;
    }
  }
  if (corr.length > 0) out.push(fatta(corr));
  return out;
}

// ─────────────────────────────────────────────────────────────
// Il piano
// ─────────────────────────────────────────────────────────────

export type PianoPodcast = {
  parlanti: Parlante[];
  generazioni: Generazione[];
  /** quante clip si sarebbero pagate generando una battuta per volta */
  seUnaPerBattuta: number;
  /** quante se ne pagano così */
  quante: number;
  /** durata parlata stimata di tutta la conversazione */
  secondi: number;
  avvisi: string[];
};

/** Sotto queste battute non è una conversazione: è una battuta e una
 *  risposta, e non regge l'illusione del podcast. */
export const SCAMBI_MIN = 6;
/** Sopra, la clip esce dal formato: nessuno guarda un'ad da un minuto. */
export const SCAMBI_MAX = 12;

/**
 * Il piano delle generazioni, guardabile **prima di pagare la prima clip**.
 *
 * È lo stesso principio della prova pilota e del confronto di una variante:
 * il passo che costa zero è il testo, e la revisione va fatta lì.
 */
export function pianoPodcast(battute: Battuta[], linguaId: string = LINGUA_DEFAULT): PianoPodcast {
  const parlanti = mappaParlanti(battute);
  const generazioni = parlanti.flatMap((p) => generazioniDi(p, linguaId));
  const utili = battute.filter((b) => b.chi.trim() !== "" && parole(b.testo) > 0);
  const avvisi: string[] = [];

  if (parlanti.length === 1) {
    avvisi.push(
      "C'è un parlante solo: non è un podcast, è un monologo. Il formato regge perché "
      + "chi guarda origlia una conversazione, non perché una persona parla a favore di camera.",
    );
  }
  if (parlanti.length > 2) {
    avvisi.push(
      `${parlanti.length} parlanti: ogni volto in più è una generazione in più e un `
      + "fotogramma di riferimento in più, e il formato non ne guadagna.",
    );
  }
  if (utili.length > 0 && utili.length < SCAMBI_MIN) {
    avvisi.push(`${utili.length} battute: sotto le ${SCAMBI_MIN} è uno scambio, non una conversazione.`);
  }
  if (utili.length > SCAMBI_MAX) {
    avvisi.push(`${utili.length} battute: sopra le ${SCAMBI_MAX} la clip esce dal formato.`);
  }
  for (const g of generazioni.filter((x) => x.fuori === "corta")) {
    avvisi.push(
      `«${g.chi}» sta in ${g.secondi.toFixed(1)}s, sotto il minimo di ${MIN_S}s: il modello `
      + "riempirà di silenzio. Dagli un'altra battuta, o accorpalo.",
    );
  }
  for (const g of generazioni.filter((x) => x.fuori === "lunga")) {
    avvisi.push(
      `«${g.chi}» ha una battuta sola da ${g.secondi.toFixed(1)}s, oltre il tetto di ${MAX_S}s: `
      + "va spezzata nel copione, perché lo spezzamento non taglia dentro una frase.",
    );
  }

  return {
    parlanti, generazioni,
    seUnaPerBattuta: utili.length,
    quante: generazioni.length,
    secondi: generazioni.reduce((t, g) => t + g.secondi, 0),
    avvisi,
  };
}

/** Il piano è generabile? Una generazione fuori finestra ferma tutto: si
 *  scoprirebbe pagando la clip e guardandola. */
export function pronto(p: PianoPodcast): boolean {
  return p.generazioni.length > 0 && p.generazioni.every((g) => g.dentro);
}

/**
 * La descrizione della voce va **ricopiata identica** in ogni generazione
 * dello stesso parlante.
 *
 * È l'unica cosa che tiene insieme un parlante spezzato: il modello rifà la
 * voce ogni volta, e due descrizioni anche solo riformulate danno due
 * persone diverse. Vale la stessa regola già scritta per i personaggi di
 * un'animazione — due parafrasi dello stesso personaggio sono due
 * personaggi.
 */
export function vociDiscordi(g: Generazione[], voci: Map<string, string>): string[] {
  const fuori: string[] = [];
  for (const x of g) {
    const v = voci.get(x.chi);
    if (v == null || v.trim() === "") fuori.push(x.chi);
  }
  return [...new Set(fuori)];
}
