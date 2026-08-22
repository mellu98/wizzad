/**
 * Il rubinetto: quanti crediti spettano, questa settimana.
 *
 * File **puro**: nessuna query, nessun I/O, la data arriva come parametro.
 * Da qui esce quanto valore regaliamo a ogni cliente ogni sette giorni, e un
 * numero così si verifica riproducendolo — non guardando il cron girare.
 *
 * Il modello, in tre frasi:
 *
 * 1. il ciclo dura **28 giorni**, cioè quattro settimane esatte. Non «un
 *    mese»: un mese da 31 giorni regalerebbe tre giorni di rubinetto in più
 *    di febbraio, allo stesso prezzo;
 * 2. ogni settimana ha la sua quota, e la prima è più grossa delle altre —
 *    serve a far provare il prodotto quando l'interesse è al massimo;
 * 3. **quello che non usi lo perdi**. Non è una penale: è ciò che rende il
 *    costo prevedibile per noi e quindi il prezzo sostenibile per lui. Un
 *    credito che si accumula è un debito che cresce senza tetto.
 */

// ─────────────────────────────────────────────────────────────
// Dove siamo nel ciclo
// ─────────────────────────────────────────────────────────────

export const GIORNI_SETTIMANA = 7;

export type Posizione = {
  /** 1-based: la settimana 1 è quella dell'inizio ciclo */
  settimana: number;
  /** quale ciclo, contando dall'inizio (0 = il primo) */
  ciclo: number;
  /** giorni trascorsi dall'inizio del ciclo corrente */
  giornoDelCiclo: number;
  /** l'inizio del ciclo corrente, YYYY-MM-DD */
  inizioCiclo: string;
  /** quando finisce la settimana corrente (e quindi quando scade la quota) */
  fineSettimana: string;
};

const GG = 86_400_000;
const soloData = (d: Date) => d.toISOString().slice(0, 10);
const giorniFra = (da: string, a: string) =>
  Math.floor((new Date(a + "T00:00:00Z").getTime() - new Date(da + "T00:00:00Z").getTime()) / GG);

/**
 * In che punto del ciclo siamo.
 *
 * `null` prima dell'inizio: un abbonamento che parte domani non eroga niente
 * oggi, e restituire «settimana 1» sarebbe un regalo anticipato che nessuno
 * ha chiesto.
 *
 * Il ciclo si **ripete**: dopo 28 giorni si riparte dalla settimana 1 con la
 * quota grossa. È il rinnovo, e il rubinetto lo segue senza che nessuno debba
 * spostare una data a mano.
 */
export function posizione(
  inizio: string,
  oggi: string,
  cicloGiorni = 28,
  settimane = 4,
): Posizione | null {
  const trascorsi = giorniFra(inizio, oggi);
  if (trascorsi < 0) return null;
  const ciclo = Math.floor(trascorsi / cicloGiorni);
  const giornoDelCiclo = trascorsi - ciclo * cicloGiorni;
  // Un ciclo più lungo delle settimane dichiarate lascia una coda senza quota:
  // meglio dirlo con un numero fuori scala che erogare una settimana in più.
  const settimana = Math.floor(giornoDelCiclo / GIORNI_SETTIMANA) + 1;
  const inizioCiclo = soloData(new Date(new Date(inizio + "T00:00:00Z").getTime() + ciclo * cicloGiorni * GG));
  const fineSettimana = soloData(
    new Date(new Date(inizioCiclo + "T00:00:00Z").getTime() + settimana * GIORNI_SETTIMANA * GG),
  );
  return {
    settimana: Math.min(settimana, settimane + 1),
    ciclo, giornoDelCiclo, inizioCiclo, fineSettimana,
  };
}

/**
 * La chiave di una erogazione: brand + questa stringa identificano una quota.
 *
 * Serve all'idempotenza, ed è per questo che è deterministica e non contiene
 * l'ora: il cron può girare due volte nello stesso minuto — o essere lanciato
 * a mano mentre gira — e senza una chiave stabile il cliente prenderebbe la
 * settimana due volte.
 */
export function chiaveQuota(p: Posizione): string {
  return `${p.inizioCiclo}/s${p.settimana}`;
}

// ─────────────────────────────────────────────────────────────
// Quanto spetta
// ─────────────────────────────────────────────────────────────

/**
 * La quota di questa settimana, dalla tabella di marcia del piano.
 *
 * Fuori dalla tabella si eroga **zero**, non l'ultima quota ripetuta: se un
 * ciclo è più lungo delle settimane dichiarate, quella coda non è pagata da
 * nessuno.
 */
export function quota(settimane: number[], settimana: number): number {
  if (settimana < 1 || settimana > settimane.length) return 0;
  const q = Number(settimane[settimana - 1]);
  return Number.isFinite(q) && q > 0 ? q : 0;
}

/** Quanto eroga in tutto un ciclo. È la somma, non una colonna a parte. */
export function totaleCiclo(settimane: number[]): number {
  return Math.round(settimane.reduce((s, q) => s + (Number(q) || 0), 0) * 100) / 100;
}

// ─────────────────────────────────────────────────────────────
// Cosa fare, adesso
// ─────────────────────────────────────────────────────────────

export type Azione =
  | { tipo: "niente"; motivo: string }
  | { tipo: "eroga"; chiave: string; importo: number; scadeIl: string; settimana: number };

/**
 * Cosa deve fare il rubinetto per questo account, in questo istante.
 *
 * Restituisce **una** azione, non un piano: chi chiama la esegue e riprova al
 * giro dopo. Recuperare in un colpo solo tre settimane saltate perché il cron
 * era fermo sarebbe esattamente l'accumulo che il modello esclude — se il
 * rubinetto è stato chiuso tre settimane, quei crediti non sono dovuti.
 *
 * La scadenza della quota erogata è la **fine della sua settimana**, non
 * «sette giorni da adesso»: un cliente che entra il giovedì non deve ritrovarsi
 * la settimana sfasata rispetto al ciclo che paga.
 */
export function daFare(args: {
  inizio: string | null;
  oggi: string;
  settimane: number[];
  cicloGiorni?: number;
  /** le chiavi già erogate a questo account */
  gia: string[];
  attivo: boolean;
}): Azione {
  if (!args.attivo) return { tipo: "niente", motivo: "abbonamento non attivo" };
  if (!args.inizio) return { tipo: "niente", motivo: "il ciclo non è mai partito" };
  if (args.settimane.length === 0) return { tipo: "niente", motivo: "il piano non eroga crediti" };

  const p = posizione(args.inizio, args.oggi, args.cicloGiorni ?? 28, args.settimane.length);
  if (!p) return { tipo: "niente", motivo: "il ciclo comincia più avanti" };

  const chiave = chiaveQuota(p);
  if (args.gia.includes(chiave)) return { tipo: "niente", motivo: "questa settimana è già stata erogata" };

  const importo = quota(args.settimane, p.settimana);
  if (importo <= 0) return { tipo: "niente", motivo: `la settimana ${p.settimana} non ha quota` };

  return { tipo: "eroga", chiave, importo, scadeIl: p.fineSettimana, settimana: p.settimana };
}

/**
 * Quanto scade stasera, e quando.
 *
 * Serve a dirlo PRIMA, in pagina: «hai 4,20 € che scadono fra 2 giorni» è
 * un'informazione che cambia il comportamento; scoprirlo dopo è solo un
 * dispiacere.
 */
export function inScadenza(residuoErogato: number, fineSettimana: string, oggi: string): { importo: number; giorni: number } | null {
  if (!(residuoErogato > 0)) return null;
  const giorni = giorniFra(oggi, fineSettimana);
  if (giorni < 0) return null;
  return { importo: Math.round(residuoErogato * 100) / 100, giorni };
}

// ─────────────────────────────────────────────────────────────
// Il conto del piano
// ─────────────────────────────────────────────────────────────

export type ContoPiano = {
  prezzo: number;
  erogato: number;
  /** prezzo − erogato: quello che resta se il cliente usa TUTTO */
  nettoPieno: number;
  /** il prezzo intero: quello che resta se non genera niente */
  nettoVuoto: number;
  /** margine in percentuale nel caso peggiore (usa tutto) */
  marginePeggiore: number | null;
};

/**
 * Il conto di un piano, nei due estremi.
 *
 * Il caso peggiore non è un'ipotesi prudente: è quello che succede con un
 * cliente contento, che usa tutto quello che gli dai. Un piano che non regge
 * il caso peggiore è un piano che perde soldi proprio sui clienti che restano.
 *
 * Un euro di generazione ci costa **un euro** finché il fornitore non fa
 * sconti a volume — e KIE oggi non ne fa: 5 $ per 1.000 crediti e 50 $ per
 * 10.000 hanno lo stesso prezzo unitario. Quando ne farà, il margine reale
 * sarà migliore di questo, mai peggiore.
 */
export function contoPiano(prezzo: number, settimane: number[]): ContoPiano {
  const erogato = totaleCiclo(settimane);
  const nettoPieno = Math.round((prezzo - erogato) * 100) / 100;
  return {
    prezzo, erogato, nettoPieno, nettoVuoto: prezzo,
    marginePeggiore: prezzo > 0 ? Math.round((nettoPieno / prezzo) * 1e4) / 1e4 : null,
  };
}
