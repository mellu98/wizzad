/**
 * L'economia di un listino ad abbonamento con rubinetto settimanale.
 * File **puro**: nessuna query, nessun I/O — prezzi, rubinetti e costo
 * mediano di un'ad arrivano come parametri.
 *
 * Perché esiste separato da `crediti-conti.ts`: quello risponde a «cosa ci
 * faccio con questo pacchetto», dal lato del cliente. Questo risponde a
 * «quanto ci resta», dal lato di chi il listino lo decide — e sono due conti
 * che si contraddicono a vicenda se stanno nella stessa funzione.
 *
 * Tre regole ferme, e tutte e tre nascono da un errore che si fa a mano:
 *
 * 1. **Il rubinetto è la somma delle settimane, non il totale dichiarato.**
 *    Quello che il cron eroga davvero sono le quote settimanali. Un totale
 *    scritto a parte è una seconda verità, e diverge al primo ritocco.
 *
 * 2. **Il margine peggiore è quello che conta.** Il rubinetto ha un tetto,
 *    quindi il consumo non può superare il 100%: esiste un pavimento, ed è
 *    l'unico numero su cui si può promettere qualcosa. Un margine calcolato
 *    su un utilizzo ipotizzato è una speranza.
 *
 * 3. **Salire di piano si confronta con ricaricare, non con niente.** Un
 *    cliente che ha finito il rubinetto ha due strade, e sceglie la più
 *    economica per euro di generazione. Un upgrade che costa più di una
 *    ricarica non si vende, per quanto sia migliore il piano.
 */

export type Piano = {
  slug: string;
  nome: string;
  /** canone per ciclo, in euro */
  prezzo: number;
  /** le quote settimanali erogate, in euro di generazione */
  settimane: number[];
};

/** Quanto un euro di generazione costa a noi. `sconto` è lo sconto
 *  d'acquisto sul pool del fornitore: 0 = nessuno sconto di volume. */
export type Costo = { sconto: number };

export const SENZA_SCONTO: Costo = { sconto: 0 };

// ─────────────────────────────────────────────────────────────
// Il rubinetto
// ─────────────────────────────────────────────────────────────

/** Quanto eroga davvero un piano in un ciclo: la somma delle settimane. */
export function rubinetto(p: Piano): number {
  return p.settimane.reduce((s, x) => s + x, 0);
}

/**
 * Il rubinetto dichiarato torna con quello erogato?
 *
 * Serve perché il totale e le quote settimanali si scrivono in due punti
 * diversi, e chi li scrive somma a mente. Restituisce `null` quando tornano
 * e la differenza quando non tornano — un totale gonfiato promette crediti
 * che il cron non erogherà mai.
 */
export function tapDiscorde(p: Piano, dichiarato: number): number | null {
  const vero = rubinetto(p);
  return Math.abs(vero - dichiarato) < 0.005 ? null : vero - dichiarato;
}

// ─────────────────────────────────────────────────────────────
// Il margine
// ─────────────────────────────────────────────────────────────

export type Margine = {
  /** euro che restano, per ciclo */
  netto: number;
  /** in percentuale sul canone */
  quota: number;
  /** quanto è costato il rubinetto consumato */
  costo: number;
};

/**
 * Il margine di un piano a un dato utilizzo del rubinetto.
 *
 * `u` è la frazione di rubinetto davvero consumata, fra 0 e 1. Sopra 1 non
 * si va: quello che eccede il rubinetto non è più rubinetto, è un pacchetto
 * comprato a parte — e ha il suo margine, che è un altro conto.
 */
export function margine(p: Piano, u: number, c: Costo = SENZA_SCONTO): Margine {
  const uso = Math.max(0, Math.min(1, u));
  const costo = rubinetto(p) * uso * (1 - c.sconto);
  const netto = p.prezzo - costo;
  return { netto, quota: p.prezzo > 0 ? netto / p.prezzo : 0, costo };
}

/**
 * Il pavimento: il margine con il cliente che consuma tutto.
 *
 * È l'unico numero su cui si può promettere qualcosa, ed è la ragione per
 * cui il rubinetto ha un tetto: senza, non esisterebbe un pavimento.
 */
export function pavimento(p: Piano, c: Costo = SENZA_SCONTO): Margine {
  return margine(p, 1, c);
}

/**
 * Il prezzo minimo che tiene una soglia di margine nel caso peggiore.
 *
 * Serve a tarare uno sconto: «di quanto posso scontare questo piano e
 * restare sopra il 40%» è una domanda con una risposta sola, e a mente si
 * sbaglia perché lo sconto morde il numeratore e non il denominatore.
 */
export function prezzoMinimo(p: Piano, soglia: number, c: Costo = SENZA_SCONTO): number | null {
  // Una soglia del 100% non ha un prezzo che la soddisfa: nessun canone
  // finito lascia il 100% quando il rubinetto costa qualcosa. Torna `null`
  // e non `Infinity` perché un ∞ finisce in pagina come un numero grande,
  // e un numero grande è una promessa che nessuno ha fatto.
  if (soglia >= 1) return rubinetto(p) * (1 - c.sconto) === 0 ? 0 : null;
  return (rubinetto(p) * (1 - c.sconto)) / (1 - soglia);
}

/** Lo sconto massimo che un piano regge restando sopra la soglia.
 *  `null` quando la soglia non è raggiungibile a nessun prezzo. */
export function scontoMassimo(p: Piano, soglia: number, c: Costo = SENZA_SCONTO): number | null {
  const min = prezzoMinimo(p, soglia, c);
  return min === null ? null : Math.max(0, p.prezzo - min);
}

// ─────────────────────────────────────────────────────────────
// Quante ad
// ─────────────────────────────────────────────────────────────

/**
 * Il rubinetto tradotto nell'unità che un cliente sa valutare.
 *
 * Nessuno sa cosa siano «30 € di generazione». Tutti sanno cosa siano
 * cinque ad al mese. Il costo mediano di un'ad è misurato, non stimato:
 * il giorno in cui il fornitore alza i prezzi questo numero scende da solo.
 */
export function adAlMese(p: Piano, costoMedianoAd: number): number | null {
  if (!(costoMedianoAd > 0)) return null;
  return rubinetto(p) / costoMedianoAd;
}

// ─────────────────────────────────────────────────────────────
// Salire, o ricaricare
// ─────────────────────────────────────────────────────────────

export type Salto = {
  /** quanto costa in più il piano di sopra, per ciclo */
  costoInPiu: number;
  /** quanto rubinetto in più si riceve */
  rubinettoInPiu: number;
  /** euro pagati per ogni euro di generazione in più. Null se il piano di
   *  sopra non aggiunge rubinetto: allora si vende sulle funzioni, e questo
   *  conto non è la domanda giusta. */
  perEuro: number | null;
};

/** Cosa costa passare da un piano a quello sopra, per solo rubinetto. */
export function salto(da: Piano, a: Piano): Salto {
  const costoInPiu = a.prezzo - da.prezzo;
  const rubinettoInPiu = rubinetto(a) - rubinetto(da);
  return {
    costoInPiu,
    rubinettoInPiu,
    perEuro: rubinettoInPiu > 0 ? costoInPiu / rubinettoInPiu : null,
  };
}

/**
 * L'upgrade conviene rispetto a una ricarica?
 *
 * `perEuroPack` è quanto costa un euro di generazione comprato a pacchetto.
 * Se salire costa più che ricaricare, l'upgrade non si vende sul rubinetto —
 * e va venduto sulle funzioni, oppure scontato fino a rientrare.
 *
 * Restituisce `null` quando il piano di sopra non aggiunge rubinetto: lì il
 * confronto non esiste, e fingere che esista produce un consiglio sbagliato.
 */
export function convieneSalire(s: Salto, perEuroPack: number): boolean | null {
  if (s.perEuro === null) return null;
  return s.perEuro <= perEuroPack;
}

/**
 * Di quanto va scontato un piano perché salire costi come ricaricare.
 *
 * È il conto che rende uno sconto una leva invece che un regalo: sotto
 * questa cifra l'upgrade resta più caro di una ricarica e nessuno lo fa;
 * sopra, si sta pagando per una preferenza che il cliente aveva già.
 */
export function scontoCheParaggia(da: Piano, a: Piano, perEuroPack: number): number | null {
  const s = salto(da, a);
  if (s.rubinettoInPiu <= 0) return null;
  const costoCheParaggia = s.rubinettoInPiu * perEuroPack;
  return Math.max(0, s.costoInPiu - costoCheParaggia);
}

// ─────────────────────────────────────────────────────────────
// Uno sconto di lancio: quanto costa, e in quanto rientra
// ─────────────────────────────────────────────────────────────

export type Recupero = {
  /** quanto costa lo sconto, una volta */
  costo: number;
  /** in quanti cicli a prezzo pieno si recupera. Null se il piano non
   *  produce margine: allora non si recupera mai, e va detto così. */
  cicli: number | null;
};

/**
 * Uno sconto di un ciclo solo si ripaga con il margine dei cicli dopo.
 *
 * Il conto usa il **pavimento** e non un margine ipotizzato: uno sconto che
 * rientra solo se il cliente non consuma è uno sconto che non rientra.
 */
export function recupero(p: Piano, sconto: number, c: Costo = SENZA_SCONTO): Recupero {
  const m = pavimento(p, c).netto;
  return { costo: sconto, cicli: m > 0 ? sconto / m : null };
}

/**
 * Un piano d'ingresso cannibalizza quello sopra?
 *
 * Succede quando costa meno e non dà meno: stesso rubinetto, stesse funzioni.
 * Allora il piano sopra non si vende a nessuno — e non è una previsione, è
 * aritmetica. L'unica difesa è che il piano d'ingresso duri un ciclo solo.
 */
export function cannibalizza(ingresso: Piano, sopra: Piano, stesseFunzioni: boolean): boolean {
  return stesseFunzioni
    && ingresso.prezzo < sopra.prezzo
    && rubinetto(ingresso) >= rubinetto(sopra);
}

// ─────────────────────────────────────────────────────────────
// Uno sconto che dura N cicli, e poi finisce
// ─────────────────────────────────────────────────────────────

export type ScontoATermine = {
  /** il prezzo che il cliente paga finché lo sconto dura */
  prezzo: number;
  /** quanto ricavo si rinuncia in tutto: è un costo di acquisizione,
   *  pagato in ricavo invece che in pubblicità */
  costo: number;
  /** il margine al pavimento nei cicli scontati */
  durante: Margine;
  /** il margine al pavimento dopo */
  dopo: Margine;
};

/**
 * Uno sconto d'ingresso a termine: N cicli a prezzo ridotto, poi il listino.
 *
 * Il numero che conta non è la percentuale: è il **costo totale**, perché uno
 * sconto d'ingresso è un costo di acquisizione a tutti gli effetti — si paga
 * in ricavo invece che in pubblicità, e va confrontato con quello che
 * costerebbe comprare lo stesso cliente con le ads.
 *
 * Un cliente entrato con lo sconto non «recupera» mai: dal ciclo N in poi
 * paga come tutti, quindi resta indietro di `costo` per sempre. Chiamarlo
 * investimento è corretto; chiamarlo recuperabile no.
 */
export function scontoATermine(p: Piano, sconto: number, cicli: number, c: Costo = SENZA_SCONTO): ScontoATermine {
  const n = Math.max(0, Math.round(cicli));
  const ridotto: Piano = { ...p, prezzo: p.prezzo - sconto };
  return {
    prezzo: ridotto.prezzo,
    costo: sconto * n,
    durante: pavimento(ridotto, c),
    dopo: pavimento(p, c),
  };
}

// ─────────────────────────────────────────────────────────────
// L'annuale pagato in una volta
// ─────────────────────────────────────────────────────────────

export type Annuale = {
  /** il prezzo dell'anno, già scontato */
  prezzo: number;
  /** quanto si sarebbe incassato ciclo per ciclo */
  senzaSconto: number;
  /** quanto costa lo sconto, una volta */
  costo: number;
  /** il rubinetto erogato in un anno */
  rubinettoAnno: number;
  /** il margine al pavimento sull'anno */
  margine: Margine;
};

/**
 * Il prezzo annuale, pagato in una volta sola.
 *
 * Il ciclo dura 28 giorni, quindi **un anno sono 13,04 cicli e non 12**.
 * Vendere «dodici mensilità» regala di fatto un tredicesimo ciclo: è uno
 * sconto del 7,7% che nessuno ha deciso, sopra a quello dichiarato. Qui i
 * cicli si passano espliciti perché quel regalo non si faccia per sbaglio.
 *
 * Lo sconto si giustifica con la cassa, non col ricavo: l'anno si incassa il
 * primo giorno mentre il rubinetto continua a costare una settimana per
 * volta. È l'unica riga del listino che finanzia il resto.
 */
export function annuale(p: Piano, cicliAnno: number, scontoQuota: number, c: Costo = SENZA_SCONTO): Annuale {
  const pieno = p.prezzo * cicliAnno;
  const prezzo = pieno * (1 - scontoQuota);
  const rubinettoAnno = rubinetto(p) * cicliAnno * (1 - c.sconto);
  const netto = prezzo - rubinettoAnno;
  return {
    prezzo,
    senzaSconto: pieno,
    costo: pieno - prezzo,
    rubinettoAnno,
    margine: { netto, quota: prezzo > 0 ? netto / prezzo : 0, costo: rubinettoAnno },
  };
}

// ─────────────────────────────────────────────────────────────
// Quanto vale un cliente
// ─────────────────────────────────────────────────────────────

/**
 * Il margine che un cliente lascia in tutta la sua vita, al pavimento.
 *
 * `abbandono` è la quota che se ne va ogni ciclo. Con un abbandono a zero il
 * valore è infinito, che non è un numero utilizzabile: torna `null`, perché
 * «per sempre» non è una previsione ed è la cifra su cui poi si decide
 * quanto spendere per comprare un cliente.
 */
export function valoreCliente(p: Piano, abbandono: number, c: Costo = SENZA_SCONTO): number | null {
  if (!(abbandono > 0)) return null;
  return pavimento(p, c).netto / abbandono;
}

/**
 * Il valore di un cliente che entra con uno sconto d'ingresso a termine.
 *
 * Non basta sottrarre il costo dello sconto: chi abbandona durante i cicli
 * scontati non arriva mai a pagare il prezzo pieno, quindi lo sconto pesa di
 * più di quanto sembri — e pesa tanto più quanto più alto è l'abbandono.
 *
 * La somma è geometrica: `m₁·(1−(1−a)ᴺ)/a + m₂·(1−a)ᴺ/a`, cioè i cicli
 * scontati pesati dalla sopravvivenza più tutti quelli dopo.
 */
export function valoreClienteConIntro(
  p: Piano, sconto: number, cicli: number, abbandono: number, c: Costo = SENZA_SCONTO,
): number | null {
  if (!(abbandono > 0)) return null;
  const n = Math.max(0, Math.round(cicli));
  const durante = pavimento({ ...p, prezzo: p.prezzo - sconto }, c).netto;
  const dopo = pavimento(p, c).netto;
  const sopravvive = (1 - abbandono) ** n;
  return durante * (1 - sopravvive) / abbandono + dopo * sopravvive / abbandono;
}

/** I cicli che un cliente resta in media, dato l'abbandono per ciclo. */
export function vitaMedia(abbandono: number): number | null {
  return abbandono > 0 ? 1 / abbandono : null;
}
