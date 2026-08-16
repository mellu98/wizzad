// I conti dell'utilizzo. File **puro**: nessuna query, nessun I/O, la data di
// oggi arriva come parametro.
//
// È la stessa scelta di `lib/ruota.ts` e `lib/abbonamento.ts`, per lo stesso
// motivo: da qui esce il numero che dice se stai guadagnando o rimettendoci su
// ogni generazione venduta, e un numero così si verifica riproducendolo — non
// guardandolo comparire in pagina.
//
// Il vocabolario, perché tre parole diverse indicano tre soldi diversi:
//
//   valore   → euro di generazione consumati dal cliente. È l'unità del
//              sistema: `ai_spend` è già in euro di valore, non in crediti
//              del fornitore (i crediti cambiano significato quando il
//              fornitore ritocca il listino, e un saldo che cambia valore da
//              solo non si può promettere a nessuno);
//   costo    → quanto quel valore è costato a NOI, al prezzo unitario del
//              pool. Si compra a sconto, quindi è sempre ≤ valore;
//   ricavo   → quanto il cliente ha pagato per quel valore, al prezzo
//              unitario dei suoi acquisti.
//
// Il **ricarico** è ricavo − costo. Non è una colonna e non lo sarà: dipende
// da due prezzi che cambiano ogni volta che ricarichi il pool o ritocchi il
// listino, e salvarlo significherebbe conservare la fotografia di un margine
// che non esiste più.

export type Movimento = { brand: string; day: string; valore: number };

export type GiornoSerie = {
  day: string;
  /** quanto ha consumato ogni brand quel giorno */
  per: Record<string, number>;
  tot: number;
};

/** Gli ultimi `n` giorni, dal più vecchio a oggi, in formato YYYY-MM-DD. */
export function finestra(n: number, oggi: string): string[] {
  const base = new Date(oggi + "T00:00:00Z");
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() - (n - 1 - i));
    return d.toISOString().slice(0, 10);
  });
}

/**
 * La serie giornaliera, un giorno per colonna.
 *
 * I giorni senza consumo restano nella serie a zero: toglierli farebbe
 * sembrare continuo un uso che è stato a singhiozzo, ed è esattamente
 * l'informazione che serve a capire se un cliente ha smesso.
 */
export function serie(movimenti: Movimento[], giorni: string[]): GiornoSerie[] {
  const indice = new Map<string, GiornoSerie>(
    giorni.map((day) => [day, { day, per: {}, tot: 0 }]),
  );
  for (const m of movimenti) {
    const g = indice.get(m.day);
    if (!g) continue;
    g.per[m.brand] = (g.per[m.brand] ?? 0) + m.valore;
    g.tot += m.valore;
  }
  return giorni.map((d) => indice.get(d)!);
}

/** Media al giorno sulla finestra intera, zeri compresi. */
export function ritmo(totale: number, giorni: number): number {
  return giorni > 0 ? totale / giorni : 0;
}

/**
 * Fra quanti giorni finisce il saldo al ritmo attuale.
 *
 * `null` quando il ritmo è zero, e la distinzione conta: «mai» e «non lo so»
 * non sono la stessa risposta, e chi legge deve poter dire «questo cliente
 * non sta consumando» invece di leggere un infinito travestito da numero.
 */
export function giorniResidui(saldo: number, mediaGiorno: number): number | null {
  if (!(mediaGiorno > 0)) return null;
  if (!(saldo > 0)) return 0;
  return Math.floor(saldo / mediaGiorno);
}

export type Conti = {
  valore: number;
  /** quanto ci è costato, al prezzo unitario del pool */
  costo: number | null;
  /** quanto l'ha pagato il cliente, al prezzo unitario dei suoi acquisti */
  ricavo: number | null;
  /** ricavo − costo */
  ricarico: number | null;
  /** ricarico sul costo: 0,25 = ci guadagni il 25% */
  ricaricoPct: number | null;
};

/**
 * I tre soldi di una quantità di valore consumato.
 *
 * Un prezzo unitario mancante non diventa 1 e non diventa zero: diventa
 * `null`, e la pagina scrive perché manca. Un margine calcolato su un prezzo
 * inventato è peggio di un margine che non c'è — il primo lo credi.
 */
export function conti(
  valore: number,
  costoUnitario: number | null,
  prezzoUnitario: number | null,
): Conti {
  const costo = costoUnitario === null ? null : valore * costoUnitario;
  const ricavo = prezzoUnitario === null ? null : valore * prezzoUnitario;
  const ricarico = costo === null || ricavo === null ? null : ricavo - costo;
  return {
    valore, costo, ricavo, ricarico,
    ricaricoPct: ricarico === null || !costo ? null : ricarico / costo,
  };
}

/**
 * Il prezzo di un euro di valore, da una somma di acquisti.
 *
 * Serve sia per il pool (quanto paghi tu) sia per gli ordini di un cliente
 * (quanto paga lui): è la stessa divisione, e tenerla in un posto solo evita
 * che le due metà del margine si calcolino in modo diverso.
 */
export function unitario(pagato: number, valore: number): number | null {
  return valore > 0 ? pagato / valore : null;
}
