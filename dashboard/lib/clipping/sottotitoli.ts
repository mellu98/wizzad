// I sottotitoli di una clip, dai tempi VERI della trascrizione.
//
// È la differenza fra questo e la maggior parte degli strumenti di clipping:
// i tempi non si stimano sulla lunghezza delle parole, si leggono da Scribe,
// che dice quando ogni parola viene pronunciata. Un sottotitolo stimato è
// giusto nella proporzione e sbagliato al fotogramma — e sul karaoke, dove la
// parola si accende mentre la senti, lo sfasamento si vede subito.
//
// Le due regole che decidono la leggibilità nel feed, e che qui sono dati:
//
//   1. **poche parole per riga**. Tre o quattro: una riga lunga costringe a
//      leggere invece di guardare, ed è il modo più veloce per perdere lo
//      scroll;
//   2. **si spezza dove c'è il respiro**. Una pausa nel parlato è una fine di
//      riga naturale: tagliare a metà di un'idea perché «erano tre parole»
//      produce sottotitoli che nessuno segue.
//
// Tutto puro e testabile: qui non si chiama niente.

export type ParolaTempo = { testo: string; da: number; a: number };

export type RigaSottotitolo = {
  /** secondi dall'inizio della CLIP (non della sorgente) */
  da: number;
  a: number;
  testo: string;
  /** le parole della riga, per il karaoke: si accendono una alla volta */
  parole: ParolaTempo[];
};

/** La pausa oltre la quale il parlato ha respirato: lì la riga finisce. */
const RESPIRO = 0.32;

export type OpzioniSottotitoli = {
  /** quante parole al massimo su una riga (3–5 nel feed) */
  perRiga?: number;
  /** l'istante della sorgente da cui parte la clip: i tempi si rebasano */
  offset?: number;
};

/**
 * Le parole comprese in una finestra della sorgente, rebasate sull'inizio
 * della clip. Una parola a cavallo del taglio resta se la sua parte maggiore
 * sta dentro: mozzare una parola a metà si sente più che tenerla intera.
 */
export function paroleNellaFinestra(parole: ParolaTempo[], da: number, a: number): ParolaTempo[] {
  return parole
    .filter((p) => {
      const dentro = Math.min(p.a, a) - Math.max(p.da, da);
      const durata = Math.max(0.01, p.a - p.da);
      return dentro > 0 && dentro / durata >= 0.5;
    })
    .map((p) => ({ testo: p.testo, da: p.da - da, a: p.a - da }));
}

/**
 * Da parole cronometrate a righe di sottotitolo.
 *
 * Si spezza al respiro, e comunque mai oltre `perRiga` parole: le due regole
 * insieme danno righe corte che finiscono dove finisce il pensiero.
 */
export function righeDaParole(parole: ParolaTempo[], opts: OpzioniSottotitoli = {}): RigaSottotitolo[] {
  const perRiga = Math.min(Math.max(opts.perRiga ?? 4, 1), 8);
  const offset = opts.offset ?? 0;
  const utili = parole
    .map((p) => ({ testo: (p.testo ?? "").trim(), da: p.da - offset, a: p.a - offset }))
    .filter((p) => p.testo);
  if (utili.length === 0) return [];

  const righe: RigaSottotitolo[] = [];
  let corrente: ParolaTempo[] = [];

  const chiudi = () => {
    if (corrente.length === 0) return;
    righe.push({
      da: corrente[0].da,
      a: corrente[corrente.length - 1].a,
      testo: corrente.map((p) => p.testo).join(" "),
      parole: corrente,
    });
    corrente = [];
  };

  for (let i = 0; i < utili.length; i++) {
    corrente.push(utili[i]);
    const prossima = utili[i + 1];
    const pausa = prossima ? prossima.da - utili[i].a : Infinity;
    if (corrente.length >= perRiga || pausa >= RESPIRO) chiudi();
  }
  chiudi();

  return senzaOrfane(righe);
}

/**
 * Niente righe di una parola sola.
 *
 * È il difetto che si vede solo guardando il risultato: tagliando a un numero
 * fisso di parole, l'ultima riga prima di un respiro resta spesso orfana —
 * «clienti» da solo a schermo per mezzo secondo. Non è un errore di tempi, è
 * un errore di ritmo, e nel feed si nota.
 *
 * Il rimedio è ribilanciare la coppia, non incollare le righe: la precedente
 * cede la sua ultima parola all'orfana, e da «quattro + una» si passa a
 * «tre + due». I tempi restano quelli veri delle parole — si sposta dove
 * cade il taglio, non quando.
 */
function senzaOrfane(righe: RigaSottotitolo[]): RigaSottotitolo[] {
  const rifai = (parole: ParolaTempo[]): RigaSottotitolo => ({
    da: parole[0].da,
    a: parole[parole.length - 1].a,
    testo: parole.map((p) => p.testo).join(" "),
    parole,
  });

  const out = [...righe];
  for (let i = 1; i < out.length; i++) {
    if (out[i].parole.length !== 1) continue;
    const prima = out[i - 1];
    // Solo se la precedente ha di che cedere: da due parole in giù,
    // spostarne una creerebbe una seconda orfana.
    if (prima.parole.length < 3) continue;
    const cedute = prima.parole.slice(0, -1);
    const nuove = [prima.parole[prima.parole.length - 1], ...out[i].parole];
    out[i - 1] = rifai(cedute);
    out[i] = rifai(nuove);
  }
  return out;
}

/** Il testo intero di una finestra: serve al titolo e all'anteprima. */
export const testoDiParole = (parole: ParolaTempo[]) =>
  parole.map((p) => p.testo).join(" ").replace(/\s+([,.!?;:])/g, "$1").trim();

/** mm:ss di un istante in secondi. Il formato che si legge su una timeline. */
export const mmss = (s: number) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};
