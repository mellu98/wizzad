/**
 * I conti dei crediti visti dal cliente. File **puro**: nessuna query,
 * nessun I/O, il ritmo e i costi arrivano come parametri.
 *
 * La domanda a cui questo file risponde non è «quanto costa il pacchetto» —
 * quella è sul cartellino. È **quanto ci faccio**: un saldo in euro non dice
 * niente a chi compra clip, e «50 € di generazione» è un numero che non aiuta
 * a decidere. «Circa 68 clip da 8 secondi» sì.
 *
 * I costi con cui si traduce sono quelli **misurati** (`v_costo_output`), non
 * stime di listino: se una clip costa davvero 0,72 € il pacchetto ne compra
 * quelle, e il giorno in cui il fornitore alza i prezzi il numero scende da
 * solo. Un'autonomia calcolata su un costo inventato è una promessa che si
 * scopre falsa a metà del mese.
 */

export type Pacchetto = {
  slug: string;
  nome: string;
  prezzo: number;   // quanto paghi
  valore: number;   // euro di generazione che ricevi
};

// ─────────────────────────────────────────────────────────────
// Quanto rende un euro
// ─────────────────────────────────────────────────────────────

export type Resa = {
  /** euro di generazione per ogni euro pagato */
  perEuro: number | null;
  /** valore − prezzo: positivo = ricevi più di quanto paghi */
  regalo: number;
  /** quanto è caricato sopra il valore, in percentuale. Null se il pacchetto regala. */
  ricarico: number | null;
};

/**
 * La resa di un pacchetto, senza chiamarla «sconto» quando non lo è.
 *
 * Un pacchetto da 29 € che dà 25 € di generazione non ha un bonus negativo: ha
 * un **ricarico** del 16%, ed è così che ci si guadagna. Chiamarlo bonus e poi
 * nasconderlo quando è negativo — che è quello che faceva la pagina — vuol
 * dire che il cliente vede un regalo sui pacchetti grandi e niente sui piccoli,
 * senza capire perché.
 */
export function resa(p: Pick<Pacchetto, "prezzo" | "valore">): Resa {
  const perEuro = p.prezzo > 0 ? Math.round((p.valore / p.prezzo) * 1e4) / 1e4 : null;
  const regalo = Math.round((p.valore - p.prezzo) * 100) / 100;
  return {
    perEuro,
    regalo,
    ricarico: p.valore > 0 && regalo < 0 ? Math.round(((p.prezzo - p.valore) / p.valore) * 1e4) / 1e4 : null,
  };
}

/**
 * Il pacchetto che conviene di più, per euro di generazione ricevuto.
 *
 * Serve a marcarlo in pagina invece di lasciare che il cliente faccia una
 * divisione a testa. `null` con listino vuoto — non il primo della lista.
 */
export function ilPiuConveniente(packs: Pacchetto[]): string | null {
  const validi = packs.filter((p) => p.prezzo > 0 && p.valore > 0);
  if (validi.length === 0) return null;
  return validi.reduce((a, b) => (b.valore / b.prezzo > a.valore / a.prezzo ? b : a)).slug;
}

// ─────────────────────────────────────────────────────────────
// Cosa ci fai
// ─────────────────────────────────────────────────────────────

/** Un costo misurato: quanto costa davvero una cosa, oggi. */
export type CostoTipo = { tipo: string; mediano: number | null; campioni: number };

export type CosaCiFai = { tipo: string; quante: number; su: number };

/**
 * Quante cose compra questo valore, per ogni tipo misurato.
 *
 * Due regole:
 *
 * - si usa la **mediana**, non la media. Una clip da 15 secondi in mezzo a
 *   cento da 5 sposta la media e non sposta quello che comprerai davvero;
 * - un tipo con **pochi campioni non entra**. Dire «≈ 3 clip da 15s» avendone
 *   misurata una sola è una promessa costruita su un caso, e la prima
 *   generazione più cara la smentisce.
 */
export function cosaCiFai(valore: number, costi: CostoTipo[], minimoCampioni = 10): CosaCiFai[] {
  return costi
    .filter((c) => c.mediano != null && c.mediano > 0 && c.campioni >= minimoCampioni)
    .map((c) => ({ tipo: c.tipo, quante: Math.floor(valore / (c.mediano as number)), su: c.campioni }))
    .filter((c) => c.quante > 0)
    .sort((a, b) => a.quante - b.quante);
}

/**
 * Il nome di un tipo al plurale.
 *
 * `tipo_output` nasce singolare perché è l'etichetta di una categoria
 * («immagine», «clip 6-10s»), e in una tabella di costi si legge giusta. Su una
 * card che dice «≈ 687 immagine» no. Non tutti i tipi cambiano: «clip» è
 * invariabile in italiano, e aggiungere una `i` a tutto produrrebbe «clipi».
 *
 * Sta qui e non in pagina perché è una regola, non una formattazione: aggiungere
 * un tipo di output domani deve rompere una prova, non passare inosservato in
 * una card.
 */
const PLURALI: Record<string, string> = { immagine: "immagini", voce: "voci" };

export function plurale(tipo: string): string {
  return PLURALI[tipo] ?? tipo;
}

// ─────────────────────────────────────────────────────────────
// Quanto dura
// ─────────────────────────────────────────────────────────────

export type Autonomia = {
  /** giorni al ritmo attuale. `null` = non sta consumando */
  giorni: number | null;
  /** media giornaliera su cui è calcolata */
  ritmo: number;
  livello: "fermo" | "agli_sgoccioli" | "poco" | "ok";
};

/**
 * Fra quanto finisce il saldo.
 *
 * `null` quando il ritmo è zero, e la distinzione conta: «mai» e «non lo so»
 * non sono la stessa risposta. Un cliente che non ha ancora generato niente
 * non ha un saldo infinito — ha un saldo di cui non sappiamo la durata, e
 * scrivergli «∞ giorni» sarebbe l'unica cosa peggiore di non scrivere niente.
 */
export function autonomia(saldo: number, consumatoUltimiGiorni: number, giorniFinestra: number): Autonomia {
  const ritmo = giorniFinestra > 0 ? consumatoUltimiGiorni / giorniFinestra : 0;
  if (!(ritmo > 0)) return { giorni: null, ritmo: 0, livello: "fermo" };
  if (!(saldo > 0)) return { giorni: 0, ritmo, livello: "agli_sgoccioli" };
  const giorni = Math.floor(saldo / ritmo);
  return {
    giorni, ritmo: Math.round(ritmo * 100) / 100,
    livello: giorni <= 3 ? "agli_sgoccioli" : giorni <= 10 ? "poco" : "ok",
  };
}

/**
 * Quale pacchetto suggerire, e perché.
 *
 * Il criterio è il **mese**: si consiglia il più piccolo che copre trenta
 * giorni al ritmo attuale. Consigliare sempre il più grande farebbe vendere di
 * più una volta sola; consigliare quello giusto fa tornare il cliente, ed è
 * l'unico dei due che regge un abbonamento.
 *
 * Senza ritmo non si consiglia niente: un suggerimento costruito sul nulla è
 * una spinta a comprare travestita da consiglio.
 */
export function consiglia(packs: Pacchetto[], ritmoGiornaliero: number, giorni = 30): string | null {
  if (!(ritmoGiornaliero > 0)) return null;
  const serve = ritmoGiornaliero * giorni;
  const ordinati = [...packs].filter((p) => p.valore > 0).sort((a, b) => a.valore - b.valore);
  if (ordinati.length === 0) return null;
  return (ordinati.find((p) => p.valore >= serve) ?? ordinati[ordinati.length - 1]).slug;
}

// ─────────────────────────────────────────────────────────────
// L'abbinamento fra un pagamento e l'intento che l'ha aperto
// ─────────────────────────────────────────────────────────────

export type Intento = { id: number; brand: string; pack_slug: string; riferimento: string | null; creato_il: string };

export type Abbinato =
  | { id: number; come: "riferimento" }
  | { id: number; come: "ipotesi" }
  | null;

/**
 * Quale intento ha prodotto questo pagamento.
 *
 * Due strade, e non valgono uguale:
 *
 * - **riferimento** — Whop ci ha rimandato l'id che gli avevamo dato. È una
 *   prova;
 * - **ipotesi** — nessun riferimento, ma c'è un intento aperto dello stesso
 *   brand per lo stesso pacchetto, entro la finestra. È un indizio.
 *
 * La distinzione va conservata e mostrata, non appiattita in «abbinato»: è la
 * stessa regola di `matched_by` in Track'em, dove un match debole non viene
 * mai presentato come una certezza. Se un giorno il 90% delle chiusure è per
 * ipotesi, vuol dire che il riferimento non sta tornando indietro — ed è un
 * bug da sistemare, non un dettaglio da nascondere.
 */
export function abbinaIntento(
  pagamento: { brand: string; pack_slug: string; riferimento: string | null; quando: string },
  aperti: Intento[],
  finestraOre = 6,
): Abbinato {
  if (pagamento.riferimento) {
    const esatto = aperti.find((i) => i.riferimento === pagamento.riferimento);
    if (esatto) return { id: esatto.id, come: "riferimento" };
  }
  const limite = new Date(pagamento.quando).getTime() - finestraOre * 3_600_000;
  const candidati = aperti
    .filter((i) => i.brand === pagamento.brand && i.pack_slug === pagamento.pack_slug)
    .filter((i) => new Date(i.creato_il).getTime() >= limite && new Date(i.creato_il).getTime() <= new Date(pagamento.quando).getTime())
    .sort((a, b) => new Date(b.creato_il).getTime() - new Date(a.creato_il).getTime());
  return candidati.length > 0 ? { id: candidati[0].id, come: "ipotesi" } : null;
}
