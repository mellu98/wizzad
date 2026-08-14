// Lo stato di un abbonamento, e cosa si può fare da lì.
//
// File **puro**: nessuna query, nessun I/O, e la data di oggi arriva come
// parametro. È la stessa scelta di `lib/ruota.ts` e per lo stesso motivo — da
// qui dipende se un cliente entra o resta fuori, e una funzione del genere si
// verifica riproducendola, non guardandola funzionare.
//
// Lo stato NON è una colonna. Si calcola da quattro date e due bandierine, e
// il motivo è concreto: uno stato scritto in tabella va aggiornato da qualcuno
// alla mezzanotte giusta. Se quel qualcuno non gira — ed è la cosa più facile
// del mondo — un cliente resta «attivo» un mese dopo aver smesso di pagare,
// oppure viene chiuso il giorno prima di un rinnovo andato a buon fine.

export type CampiAbbonamento = {
  status: string;                 // active | suspended
  pagamento_stato: string;        // nessuno | attivo | scaduto
  prova_fino_al: string | null;
  rinnovo_il: string | null;
  disdetta_il: string | null;
  attivo_fino_al: string | null;
  piano_prossimo: string | null;
  chiuso_il: string | null;
  /** piano gratuito: niente da pagare, niente da disdire, nessuna prova che scade */
  gratuito?: boolean;
};

export type StatoAbbonamento =
  | "gratuito"        // piano senza prezzo (dev, team): aperto finché non viene sospeso
  | "prova"           // sta provando, non paga, ha accesso
  | "prova_scaduta"   // la prova è finita e non è mai partito un pagamento
  | "attivo"          // paga e si rinnova
  | "in_disdetta"     // ha disdetto: accesso fino alla fine del periodo pagato
  | "chiuso"          // il periodo è finito dopo una disdetta
  | "sospeso";        // fermato da noi: mancato pagamento o decisione manuale

export type Quadro = {
  stato: StatoAbbonamento;
  /** ha accesso al prodotto adesso? */
  accesso: boolean;
  /** la data che conta per questo stato (fine prova, rinnovo, fine accesso) */
  scadenza: string | null;
  /** giorni a quella data: negativo = passata */
  giorni: number | null;
  /** una riga che dice cosa sta succedendo, senza gergo */
  titolo: string;
  spiegazione: string;
  /** cosa può fare il cliente da qui */
  puo: {
    disdire: boolean;
    riattivare: boolean;   // annullare una disdetta non ancora effettiva
    riprendere: boolean;   // ricominciare dopo la chiusura
    cambiarePiano: boolean;
  };
};

const giorniFra = (da: string, a: string): number =>
  Math.round((new Date(a + "T00:00:00Z").getTime() - new Date(da + "T00:00:00Z").getTime()) / 86_400_000);

/**
 * Che cosa è questo abbonamento, oggi.
 *
 * L'ordine dei controlli è la parte che conta, e va letto dall'alto:
 * la sospensione batte tutto (l'abbiamo decisa noi), poi la disdetta, poi il
 * pagamento, poi la prova. Invertire prova e pagamento farebbe apparire «in
 * prova» un cliente che sta già pagando.
 */
export function statoAbbonamento(a: CampiAbbonamento, oggi: string): Quadro {
  const g = (d: string | null) => (d ? giorniFra(oggi, d) : null);

  // 1. Sospeso: l'abbiamo fermato noi, per mancato pagamento o a mano.
  if (a.status === "suspended") {
    return {
      stato: "sospeso", accesso: false, scadenza: null, giorni: null,
      titolo: "Account sospeso",
      spiegazione: "L'accesso è fermo. I dati ci sono tutti e tornano appena l'account riparte.",
      puo: { disdire: false, riattivare: false, riprendere: true, cambiarePiano: false },
    };
  }

  // 2. Gratuito: non c'è niente da pagare, quindi niente da disdire e nessuna
  //    prova da far scadere. Viene DOPO la sospensione di proposito: un tester
  //    che combina guai si ferma col bottone, come chiunque altro.
  if (a.gratuito) {
    return {
      stato: "gratuito", accesso: true, scadenza: null, giorni: null,
      titolo: "Piano gratuito",
      spiegazione: "Accesso di test: niente abbonamento, niente scadenze, niente da disdire. Le integrazioni e le chiavi sono le tue.",
      puo: { disdire: false, riattivare: false, riprendere: false, cambiarePiano: false },
    };
  }

  // 3. Disdetto: conta se la fine del periodo pagato è passata o no.
  if (a.disdetta_il) {
    const fine = a.attivo_fino_al;
    const giorni = g(fine);
    if (fine && giorni !== null && giorni >= 0) {
      return {
        stato: "in_disdetta", accesso: true, scadenza: fine, giorni,
        titolo: "Disdetto, ancora attivo",
        spiegazione:
          "Non si rinnoverà più. Fino alla data qui sopra continui a usare tutto come prima — " +
          "hai già pagato quel periodo. Puoi annullare la disdetta finché non scade.",
        puo: { disdire: false, riattivare: true, riprendere: false, cambiarePiano: false },
      };
    }
    return {
      stato: "chiuso", accesso: false, scadenza: fine, giorni,
      titolo: "Abbonamento chiuso",
      spiegazione:
        "Il periodo pagato è finito. I dati restano dove sono e tornano visibili appena riattivi: " +
        "non cancelliamo niente quando qualcuno se ne va.",
      puo: { disdire: false, riattivare: false, riprendere: true, cambiarePiano: false },
    };
  }

  // 4. Paga: è la condizione normale.
  if (a.pagamento_stato === "attivo") {
    const giorni = g(a.rinnovo_il);
    return {
      stato: "attivo", accesso: true, scadenza: a.rinnovo_il, giorni,
      titolo: "Abbonamento attivo",
      spiegazione: a.piano_prossimo
        ? `Al prossimo rinnovo passi al piano ${a.piano_prossimo}, come hai chiesto.`
        : "Si rinnova da solo. Puoi disdire quando vuoi: resti dentro fino alla fine del periodo già pagato.",
      puo: { disdire: true, riattivare: false, riprendere: false, cambiarePiano: true },
    };
  }

  // 5. La prova, se non è ancora finita.
  if (a.prova_fino_al) {
    const giorni = g(a.prova_fino_al);
    if (giorni !== null && giorni >= 0) {
      return {
        stato: "prova", accesso: true, scadenza: a.prova_fino_al, giorni,
        titolo: giorni === 0 ? "Ultimo giorno di prova" : `Prova · ${giorni} giorni`,
        spiegazione:
          "Nessuna carta, nessun addebito, tutto acceso. Alla scadenza non parte niente da solo: " +
          "se non attivi l'abbonamento l'account si ferma e i dati restano.",
        puo: { disdire: false, riattivare: false, riprendere: true, cambiarePiano: true },
      };
    }
    return {
      stato: "prova_scaduta", accesso: false, scadenza: a.prova_fino_al, giorni,
      titolo: "Prova finita",
      spiegazione:
        "La prova è scaduta e non è mai partito un pagamento. Tutto quello che hai fatto è ancora lì: " +
        "riparte da dove l'hai lasciato appena attivi un piano.",
      puo: { disdire: false, riattivare: false, riprendere: true, cambiarePiano: true },
    };
  }

  // 6. Mai partito niente: né prova né pagamento.
  return {
    stato: "prova_scaduta", accesso: false, scadenza: null, giorni: null,
    titolo: "Nessun abbonamento attivo",
    spiegazione: "Non è mai partita né una prova né un pagamento. Scegli un piano per cominciare.",
    puo: { disdire: false, riattivare: false, riprendere: true, cambiarePiano: true },
  };
}

/**
 * Fino a quando resta l'accesso se disdice adesso.
 *
 * Il rinnovo, se lo conosciamo. Altrimenti un mese da oggi — e va detto che è
 * una stima, non promesso come una data certa: prometterne una sbagliata è
 * peggio che ammettere di non saperla.
 */
export function fineDelPeriodo(rinnovo: string | null, oggi: string): { data: string; certa: boolean } {
  if (rinnovo && giorniFra(oggi, rinnovo) >= 0) return { data: rinnovo, certa: true };
  const d = new Date(oggi + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 1);
  return { data: d.toISOString().slice(0, 10), certa: false };
}

/**
 * Un cambio di piano si applica subito o al rinnovo?
 *
 * Salire costa di più e si fa subito: chi paga di più vuole usarlo adesso.
 * Scendere si fa al rinnovo, perché il periodo in corso è già stato pagato al
 * prezzo di prima — applicarlo subito significherebbe o regalare giorni o
 * chiedere un rimborso parziale, e nessuna delle due è quello che il cliente
 * si aspetta cliccando «passa al piano più piccolo».
 */
export function quandoApplicare(prezzoAttuale: number, prezzoNuovo: number): "subito" | "al_rinnovo" {
  return prezzoNuovo > prezzoAttuale ? "subito" : "al_rinnovo";
}
