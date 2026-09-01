// Quanto costa un pacchetto di crediti, e quando conviene cambiare piano.
//
// ── I due sconti, e perché restano separati ───────────────────────────────
//
// Su un pacchetto agiscono due sconti che non hanno niente in comune:
//
//   1. **lo sconto a volume**, dentro il rapporto prezzo/valore del pacchetto
//      stesso. Comprare grosso costa meno all'euro di generazione, e la leva
//      la muove il listino;
//   2. **lo sconto del piano** (`billing_plans.sconto_crediti`), che viaggia
//      con l'abbonamento e vale su qualunque pacchetto.
//
// Fonderli in un prezzo solo avrebbe reso impossibile la domanda che questa
// pagina esiste per rispondere: «mi conviene salire di piano?». Con un numero
// solo non si vede quale metà del prezzo cambierebbe.
//
// ── La regola che tiene onesta la pagina d'acquisto ───────────────────────
//
// «Col piano superiore risparmi il 10%» non è un'informazione: è uno slogan.
// L'informazione è **se quel 10% ripaga la differenza di canone**, e dipende
// da quanto quel cliente consuma davvero. A 20 € di crediti al mese uno sconto
// del 10% vale 24 € l'anno, e nessun piano superiore costa 24 € l'anno in più.
//
// Da qui la regola: **senza un ritmo misurato non si consiglia un piano.** È
// la stessa già scritta per la taglia del pacchetto — un suggerimento
// costruito sul nulla è una spinta a comprare travestita da consiglio.
//
// Tutto puro: nessuna query. Prove in `scripts/prova-crediti-prezzo.ts`.

export type Pack = {
  slug: string;
  nome: string;
  /** quanto lo paga il cliente, a listino */
  prezzo_eur: number;
  /** quanti euro di generazione riceve */
  valore_eur: number;
};

export type Piano = {
  slug: string;
  nome: string;
  prezzo_mese: number;
  /** 0.10 = 10% di sconto sui pacchetti */
  sconto_crediti: number;
};

export type Prezzo = {
  pack: Pack;
  /** il prezzo di listino */
  pieno: number;
  /** la quota di sconto applicata dal piano, da 0 a 1 */
  sconto: number;
  /** quello che paga davvero */
  finale: number;
  /** quanto gli fa risparmiare il piano su QUESTO pacchetto */
  risparmio: number;
  /**
   * Quanto costa un euro di generazione, dopo lo sconto del piano.
   *
   * È il solo numero con cui due pacchetti si confrontano: un pacchetto da
   * 100 € e uno da 29 € non sono comparabili sul prezzo.
   */
  perEuroGenerato: number | null;
};

/** Il prezzo di un pacchetto per chi ha questo sconto di piano. */
export function prezzoPack(pack: Pack, sconto = 0): Prezzo {
  const s = Math.max(0, Math.min(0.95, sconto));
  const pieno = Math.max(0, pack.prezzo_eur);
  const finale = arrotonda(pieno * (1 - s));
  return {
    pack,
    pieno,
    sconto: s,
    finale,
    risparmio: arrotonda(pieno - finale),
    perEuroGenerato: pack.valore_eur > 0 ? finale / pack.valore_eur : null,
  };
}

const arrotonda = (n: number) => Math.round(n * 100) / 100;

/**
 * Il ricarico di un pacchetto: quanto ci guadagniamo sopra, in quota.
 *
 * Negativo significa che stiamo regalando generazione. Il progetto ha già una
 * regola su questo: «il bonus non è un bonus quando è negativo» — un
 * pacchetto da 29 € che dà 25 € di generazione ha un *ricarico* del 16%, ed è
 * così che ci si guadagna.
 */
export function ricarico(pack: Pack): number | null {
  if (!(pack.valore_eur > 0)) return null;
  return (pack.prezzo_eur - pack.valore_eur) / pack.valore_eur;
}

/**
 * Lo sconto a volume regge? Il costo per euro generato deve **scendere** al
 * crescere del pacchetto.
 *
 * Un listino in cui il pacchetto grande costa di più all'unità non è un
 * errore di prezzo: è un listino che insegna a comprare piccolo, e nessuno lo
 * scopre finché non fa il conto — che è esattamente il conto che nessun
 * cliente fa.
 */
export function volumeCoerente(packs: Pack[]): { ok: boolean; rilievi: string[] } {
  const validi = packs
    .filter((p) => p.valore_eur > 0 && p.prezzo_eur > 0)
    .sort((a, b) => a.valore_eur - b.valore_eur);
  const rilievi: string[] = [];
  for (let i = 1; i < validi.length; i++) {
    const prima = validi[i - 1].prezzo_eur / validi[i - 1].valore_eur;
    const dopo = validi[i].prezzo_eur / validi[i].valore_eur;
    if (dopo > prima + 1e-9) {
      rilievi.push(
        `«${validi[i].nome}» costa ${dopo.toFixed(3)} € per euro generato contro i ${prima.toFixed(3)} € `
        + `di «${validi[i - 1].nome}»: il pacchetto più grande conviene di meno.`,
      );
    }
  }
  return { ok: rilievi.length === 0, rilievi };
}

// ─────────────────────────────────────────────────────────────
// Conviene salire di piano?
// ─────────────────────────────────────────────────────────────

/** I cicli di fatturazione in un anno: 28 giorni, non un mese. */
export const CICLI_ANNO = 365.25 / 28;

export type Confronto = {
  piano: Piano;
  /** quanto costa in più all'anno, rispetto al piano attuale */
  canoneInPiu: number;
  /** quanto si risparmierebbe all'anno sui crediti, a questo ritmo */
  rispamioCrediti: number;
  /** la differenza: positiva = il piano si ripaga */
  netto: number;
  conviene: boolean;
  /**
   * Quanti euro di crediti al mese servono perché il piano si ripaghi.
   *
   * È il numero che serve davvero a chi non ci arriva ancora: non «non
   * conviene», ma «ti conviene da 180 € al mese in su».
   */
  soglia: number | null;
};

/**
 * Il confronto onesto fra il piano attuale e quelli superiori.
 *
 * `ritmoMensile` sono gli euro di crediti che il cliente compra davvero in un
 * mese, **misurati**. Se non c'è ritmo, la funzione restituisce `null`: «non
 * lo so» e «non conviene» non sono la stessa risposta, e presentare la seconda
 * al posto della prima è vendere.
 */
export function confrontaPiani(
  attuale: Piano,
  superiori: Piano[],
  ritmoMensile: number | null,
): Confronto[] | null {
  if (ritmoMensile == null || !(ritmoMensile > 0)) return null;
  const annuo = ritmoMensile * 12;

  return superiori
    .filter((p) => p.slug !== attuale.slug)
    .map((p) => {
      const canoneInPiu = arrotonda((p.prezzo_mese - attuale.prezzo_mese) * CICLI_ANNO);
      const delta = Math.max(0, p.sconto_crediti - attuale.sconto_crediti);
      const rispamioCrediti = arrotonda(annuo * delta);
      const netto = arrotonda(rispamioCrediti - canoneInPiu);
      return {
        piano: p,
        canoneInPiu,
        rispamioCrediti,
        netto,
        conviene: netto > 0,
        // A quanto di consumo mensile i due si pareggiano. Senza un delta di
        // sconto la soglia non esiste: non ci si arriva spendendo di più.
        soglia: delta > 0 ? arrotonda(canoneInPiu / delta / 12) : null,
      };
    })
    .sort((a, b) => b.netto - a.netto);
}

/**
 * La riga da mettere sotto i pacchetti nella pagina d'acquisto.
 *
 * Una sola, quella del piano che conviene di più — e solo se conviene
 * davvero. Elencare tre piani che non si ripagano è il modo di far ignorare
 * anche quello che si ripagherebbe.
 */
export function rigaRisparmio(confronti: Confronto[] | null): string | null {
  if (confronti == null || confronti.length === 0) return null;
  const migliore = confronti[0];
  if (!migliore.conviene) {
    // Quando non conviene si dice comunque DA QUANDO converrebbe: è
    // l'informazione, «non conviene» è solo la conclusione.
    if (migliore.soglia == null) return null;
    return (
      `Con il piano ${migliore.piano.nome} i crediti costerebbero il `
      + `${Math.round(migliore.piano.sconto_crediti * 100)}% in meno: a questo ritmo non si ripaga, `
      + `ma conviene da ${migliore.soglia.toFixed(0)} € di crediti al mese in su.`
    );
  }
  return (
    `Con il piano ${migliore.piano.nome} risparmieresti ${migliore.rispamioCrediti.toFixed(0)} € l'anno `
    + `sui crediti contro ${migliore.canoneInPiu.toFixed(0)} € di canone in più: `
    + `**${migliore.netto.toFixed(0)} € l'anno in tasca**.`
  );
}

// ─────────────────────────────────────────────────────────────
// Il pool della settimana
// ─────────────────────────────────────────────────────────────

/** Quale dei due vincoli ha morso. Lo calcola la view; qui si traduce. */
export type Morde = "tetto" | "saldo";

/**
 * Cosa dire quando una generazione non parte.
 *
 * Dire «non puoi generare» senza dire quale dei due vincoli ha morso manda ad
 * alzare il tetto chi doveva ricaricare, e viceversa. Sono due bottoni diversi
 * in due pagine diverse.
 */
export function perche(morde: Morde, residuo: number, richiesto: number): { testo: string; dove: string } {
  const manca = Math.max(0, richiesto - residuo);
  return morde === "saldo"
    ? {
        testo: `Crediti finiti: restano ${residuo.toFixed(2)} € e ne servono ${richiesto.toFixed(2)}. `
             + `Mancano ${manca.toFixed(2)} €. Alzare il tetto non serve: il tetto non è il problema.`,
        dove: "/crediti",
      }
    : {
        testo: `Tetto della settimana raggiunto: restano ${residuo.toFixed(2)} € e ne servono `
             + `${richiesto.toFixed(2)}. Mancano ${manca.toFixed(2)} €.`,
        dove: "/studio/motori",
      };
}

/**
 * Fra quanti giorni finisce il pool della settimana, al ritmo attuale.
 *
 * `null` quando il ritmo è zero: «mai» e «non lo so» non sono la stessa
 * risposta, e «∞ giorni» sarebbe l'unica cosa peggiore di non scrivere niente.
 */
export function giorniAllaFine(residuo: number, ritmoGiornaliero: number): number | null {
  if (!(ritmoGiornaliero > 0)) return null;
  if (!(residuo > 0)) return 0;
  return Math.floor(residuo / ritmoGiornaliero);
}

/**
 * Il ritmo giornaliero dentro la settimana in corso.
 *
 * Si divide per i giorni **trascorsi**, non per sette: a martedì mattina il
 * ritmo calcolato su sette giorni dice che il pool durerà un mese.
 */
export function ritmoSettimana(speso: number, giorniTrascorsi: number): number | null {
  if (!(giorniTrascorsi > 0)) return null;
  return speso / giorniTrascorsi;
}
