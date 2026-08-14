// La ruota: estrazione, probabilità e costo atteso.
//
// Questo file è **puro**: nessuna query, nessun I/O, nessuna data. È la stessa
// scelta di `lib/ads/verdict.ts` e per la stessa ragione — è la funzione che
// regala soldi, quindi deve essere leggibile riga per riga e riproducibile con
// un seme.
//
// Tre cose che sembrano dettagli e non lo sono:
//
//   1. **l'estrazione avviene sul server.** Il client riceve il risultato già
//      deciso e lo anima. Una ruota che gira nel browser è una ruota che si
//      vince aprendo la console;
//   2. **un premio esaurito ha peso zero**, non «viene riestratto». Riestrarre
//      cambia in silenzio le probabilità di tutti gli altri, e nessuno se ne
//      accorge finché non si fanno i conti;
//   3. **la probabilità non si salva sul premio.** Si calcola: peso diviso la
//      somma dei pesi disponibili in quel momento. Una colonna `probabilita`
//      smette di essere vera appena aggiungi un premio.

export type Premio = {
  id: number;
  nome: string;
  tipo: string;
  valore_eur: number;
  peso: number;
  /** quante volte può ancora uscire; null = illimitato */
  stock: number | null;
  attivo: boolean;
};

export type Quota = Premio & {
  /** 0..1 — la probabilità reale adesso */
  p: number;
  /** quanto costa in media questo premio per ogni giro */
  costoAtteso: number;
  /** perché non concorre, se non concorre */
  fuori: null | "spento" | "esaurito" | "peso zero";
};

/** Un premio concorre solo se è acceso, ha peso e ha ancora scorte. */
function fuoriCorsa(p: Premio): Quota["fuori"] {
  if (!p.attivo) return "spento";
  if (p.stock !== null && p.stock <= 0) return "esaurito";
  if (p.peso <= 0) return "peso zero";
  return null;
}

/**
 * Le probabilità reali di questo momento, premio per premio.
 *
 * Somma dei `p` = 1 sui premi in corsa. Se non ne resta nessuno la somma è 0,
 * ed è il caso che va gestito prima di far girare qualcosa: una ruota senza
 * premi disponibili non deve estrarre «niente», deve rifiutare di girare.
 */
export function quote(premi: Premio[]): Quota[] {
  const inCorsa = premi.filter((p) => fuoriCorsa(p) === null);
  const totale = inCorsa.reduce((a, p) => a + p.peso, 0);
  return premi.map((p) => {
    const fuori = fuoriCorsa(p);
    const prob = fuori || totale <= 0 ? 0 : p.peso / totale;
    return { ...p, fuori, p: prob, costoAtteso: prob * p.valore_eur };
  });
}

/**
 * Quanto costa un giro, in media.
 *
 * È il numero che decide se la ruota è marketing o un buco: se il costo atteso
 * supera quello che un cliente vale, la ruota sta pagando per esistere.
 */
export function costoPerGiro(premi: Premio[]): number {
  return Number(quote(premi).reduce((a, q) => a + q.costoAtteso, 0).toFixed(2));
}

/**
 * Estrae un premio.
 *
 * `caso` è un numero in [0, 1): normalmente `Math.random()`, ma passandolo si
 * può riprodurre un'estrazione — che è l'unico modo per testare davvero una
 * funzione probabilistica invece di guardarla girare.
 */
export function estrai(premi: Premio[], caso: number): { ok: true; premio: Quota } | { ok: false; error: string } {
  const q = quote(premi);
  const inCorsa = q.filter((x) => x.fuori === null && x.p > 0);
  if (!inCorsa.length) {
    return { ok: false, error: "Nessun premio disponibile: la ruota non gira a vuoto." };
  }
  const r = Math.min(Math.max(caso, 0), 0.999999999);

  // Cammino sulle probabilità cumulate: il primo intervallo che contiene `r`.
  let acc = 0;
  for (const x of inCorsa) {
    acc += x.p;
    if (r < acc) return { ok: true, premio: x };
  }
  // Solo per errori di virgola mobile: l'ultimo in corsa.
  return { ok: true, premio: inCorsa[inCorsa.length - 1] };
}

/** Come si legge una probabilità in pagina: «1 volta su 34», non «0.0294». */
export function unaVoltaSu(p: number): string {
  if (p <= 0) return "mai";
  if (p >= 1) return "sempre";
  return `1 volta su ${Math.round(1 / p)}`;
}

export const percento = (p: number): string =>
  p <= 0 ? "0%" : p < 0.001 ? "<0,1%" : `${(p * 100).toFixed(p < 0.1 ? 1 : 0).replace(".", ",")}%`;

/**
 * Il canone prima degli sconti: base più le posizioni brand oltre quelle
 * incluse nel piano.
 *
 * Le posizioni si sommano al canone, non lo moltiplicano: un secondo brand
 * costa 5,90 € — non un secondo abbonamento. È la differenza fra un cliente
 * che ne apre tre e un cliente che ne apre uno solo e sta zitto.
 */
export function canone(piano: { prezzo_mese: number; max_brand: number; prezzo_brand_extra: number },
                       posizioni: number): { base: number; extra: number; totale: number; oltre: number } {
  const oltre = Math.max(0, posizioni - Math.max(piano.max_brand, 1));
  const extra = Number((oltre * piano.prezzo_brand_extra).toFixed(2));
  return { base: piano.prezzo_mese, extra, oltre, totale: Number((piano.prezzo_mese + extra).toFixed(2)) };
}

/**
 * Il prezzo dopo gli sconti in coda.
 *
 * Un coupon copre UN periodo. Due referral non fanno un mese gratis: fanno due
 * mesi al 50%, uno dopo l'altro. Sommare le percentuali sullo stesso mese
 * significa che venti inviti pagano l'abbonamento a vita.
 */
export function prezzoDelPeriodo(listino: number, coupon: { percentuale: number }[]): { prezzo: number; applicato: number | null } {
  const primo = coupon[0];
  if (!primo) return { prezzo: Number(listino.toFixed(2)), applicato: null };
  const prezzo = Number((listino * (1 - primo.percentuale / 100)).toFixed(2));
  return { prezzo, applicato: primo.percentuale };
}
