// Motore di decisione sulle ads. Funzione PURA: nessun I/O, nessuna query.
// È la funzione che spegne le inserzioni, quindi deve poter essere letta e
// verificata riga per riga senza avere un database davanti.
//
// Il principio: non si stacca un'ad perché "va male oggi". Si stacca quando la
// spesa accumulata è abbastanza da dirlo con una probabilità di sbagliare che
// abbiamo scelto e che dichiariamo in interfaccia.

export type Verdetto = "scala" | "tieni" | "modifica" | "stacca" | "attesa";

export type SoglieBrand = {
  cpaTarget: number;
  cpaBreakeven: number;
  killMultiple: number;        // quante volte il CPA target prima di poter staccare a zero ordini
  minOrdini: number;           // ordini minimi per un verdetto positivo
  deliveryRate: number | null; // media del brand, per confronto
  ctrMediana: number | null;
  cpmMediana: number | null;
  cvrMediana: number | null;
};

export type RigaAd = {
  ad_id: string;
  spend: number;
  ordini_reali: number;
  meta_purchases: number;
  consegnati: number;
  terminali: number;
  impressions: number;
  link_clicks: number;
  frequency: number | null;
  ctr: number | null;
  cpm: number | null;
  cvr: number | null;
  delivery_rate_ad: number | null;
  effective_status?: string | null;
};

export type Esito = {
  verdetto: Verdetto;
  motivo: string;
  azione: string;
  leva: "creativita" | "landing" | "pubblico" | "qualita_lead" | "budget" | "nessuna";
  /** ordini usati per il giudizio e da dove vengono */
  ordini: number;
  fonte_ordini: "reale" | "meta" | "nessuna";
  cpa: number | null;
  /** CPA nell'ipotesi più favorevole compatibile coi dati (90%) */
  cpa_ottimistico: number | null;
  /** CPA nell'ipotesi più sfavorevole compatibile coi dati (90%) */
  cpa_pessimistico: number | null;
  /** probabilità di sbagliare, quando il verdetto è statistico */
  rischio_errore: number | null;
};

// ── Poisson ────────────────────────────────────────────────────────────────
// Le conversioni sono eventi rari: contarle come se fossero una media stabile
// è il modo classico di uccidere ads buone il lunedì mattina.

function poissonPmf(k: number, lambda: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  let logP = -lambda + k * Math.log(lambda);
  for (let i = 2; i <= k; i += 1) logP -= Math.log(i);
  return Math.exp(logP);
}

function poissonCdf(k: number, lambda: number): number {
  let somma = 0;
  for (let i = 0; i <= k; i += 1) somma += poissonPmf(i, lambda);
  return Math.min(1, somma);
}

/**
 * Intervallo di confidenza sul numero atteso di conversioni, dato che ne
 * abbiamo osservate `k`. Bisezione sulla CDF: esatto quanto serve e senza
 * tabelle chi-quadro da copiare a mano.
 */
export function intervalloPoisson(k: number, alpha = 0.05): { basso: number; alto: number } {
  // limite basso: il λ più piccolo per cui vedere ≥ k resta plausibile
  let basso = 0;
  if (k > 0) {
    let lo = 0, hi = k + 10 * Math.sqrt(k + 1) + 10;
    for (let i = 0; i < 60; i += 1) {
      const mid = (lo + hi) / 2;
      // P(X ≥ k | mid) = 1 − CDF(k−1)
      if (1 - poissonCdf(k - 1, mid) < alpha) lo = mid; else hi = mid;
    }
    basso = (lo + hi) / 2;
  }
  // limite alto: il λ più grande per cui vedere ≤ k resta plausibile
  let lo = 0, hi = k + 10 * Math.sqrt(k + 1) + 10;
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2;
    if (poissonCdf(k, mid) > alpha) lo = mid; else hi = mid;
  }
  return { basso, alto: (lo + hi) / 2 };
}

const eur = (n: number) => n.toFixed(2).replace(".", ",") + " €";
const pct = (n: number) => (100 * n).toFixed(1).replace(".", ",") + "%";

// ── Il verdetto ────────────────────────────────────────────────────────────

export function valutaAd(r: RigaAd, s: SoglieBrand): Esito {
  // Gli ordini reali attribuiti valgono più di quelli dichiarati da Meta.
  // Se l'attribuzione non copre ancora, si usa Meta e lo si dice.
  const usaReali = r.ordini_reali > 0;
  const ordini = usaReali ? r.ordini_reali : Math.round(r.meta_purchases);
  const fonte: Esito["fonte_ordini"] = usaReali ? "reale" : ordini > 0 ? "meta" : "nessuna";
  const cpa = ordini > 0 ? r.spend / ordini : null;

  const ci = intervalloPoisson(ordini);
  const cpaOttimistico = ci.alto > 0 ? r.spend / ci.alto : null;
  const cpaPessimistico = ci.basso > 0 ? r.spend / ci.basso : null;

  const base: Omit<Esito, "verdetto" | "motivo" | "azione" | "leva" | "rischio_errore"> = {
    ordini, fonte_ordini: fonte, cpa,
    cpa_ottimistico: cpaOttimistico ? Number(cpaOttimistico.toFixed(2)) : null,
    cpa_pessimistico: cpaPessimistico ? Number(cpaPessimistico.toFixed(2)) : null,
  };

  // 1) Non abbastanza dato per decidere. Vale più di qualunque intuizione:
  //    è la regola che impedisce di uccidere le ads buone appena nate.
  if (r.spend < s.cpaTarget) {
    const manca = s.cpaTarget - r.spend;
    return {
      ...base, verdetto: "attesa", leva: "nessuna", rischio_errore: null,
      motivo: `Spesi solo ${eur(r.spend)}: sotto un CPA target non si decide niente.`,
      azione: `Lasciala girare ancora ${eur(manca)}.`,
    };
  }

  // 2) Zero ordini con spesa sufficiente. Il rischio è calcolato, non sentito.
  if (ordini === 0) {
    const multiplo = r.spend / s.cpaTarget;
    if (multiplo >= s.killMultiple) {
      return {
        ...base, verdetto: "stacca", leva: "nessuna",
        rischio_errore: Math.exp(-multiplo),
        motivo: `${eur(r.spend)} e nessun ordine: ${multiplo.toFixed(1)}× il CPA target a vuoto.`,
        azione: `Spegnila. Probabilità di sbagliare: ${pct(Math.exp(-multiplo))}.`,
      };
    }
    return {
      ...base, verdetto: "attesa", leva: "nessuna", rischio_errore: Math.exp(-multiplo),
      motivo: `Nessun ordine, ma ${multiplo.toFixed(1)}× il target non basta per condannarla.`,
      azione: `Decidi a ${eur(s.killMultiple * s.cpaTarget)} di spesa.`,
    };
  }

  // 3) Perde soldi anche nell'ipotesi più favorevole compatibile coi dati.
  //    Questo è il vero "stacca": non il CPA di oggi, ma il migliore che
  //    quei numeri possano ancora giustificare.
  if (cpaOttimistico != null && cpaOttimistico > s.cpaBreakeven) {
    return {
      ...base, verdetto: "stacca", leva: "nessuna", rischio_errore: 0.05,
      motivo: `Anche nell'ipotesi migliore il CPA sarebbe ${eur(cpaOttimistico)}, sopra il break-even di ${eur(s.cpaBreakeven)}.`,
      azione: "Spegnila: con questi numeri perde in ogni scenario plausibile.",
    };
  }

  const cpaVal = cpa as number;

  // Il sintomo evidente, calcolato una volta sola: serve sia per spiegare
  // perché un'ad perde, sia per dire cosa toccare quando è recuperabile.
  const sotto = (v: number | null, med: number | null, quanto = 0.7) =>
    v != null && med != null && med > 0 && v < med * quanto;
  const sopra = (v: number | null, med: number | null, quanto = 1.3) =>
    v != null && med != null && med > 0 && v > med * quanto;

  const sintomo: { leva: Esito["leva"]; motivo: string; azione: string } | null =
    (s.deliveryRate != null && r.delivery_rate_ad != null && r.terminali >= 3 &&
      r.delivery_rate_ad < s.deliveryRate - 0.15)
      ? { leva: "qualita_lead",
          motivo: `consegna al ${pct(r.delivery_rate_ad)} contro il ${pct(s.deliveryRate)} del brand`,
          azione: "Porta lead di bassa qualità: rivedi promessa e pubblico prima del budget." }
    : sotto(r.ctr, s.ctrMediana)
      ? { leva: "creativita",
          motivo: `CTR ${(r.ctr ?? 0).toFixed(2)}% contro una mediana di ${(s.ctrMediana ?? 0).toFixed(2)}%`,
          azione: "L'annuncio non ferma nessuno: cambia hook e primi tre secondi." }
    : sotto(r.cvr, s.cvrMediana)
      ? { leva: "landing",
          motivo: `CVR ${(r.cvr ?? 0).toFixed(2)}% contro una mediana di ${(s.cvrMediana ?? 0).toFixed(2)}%`,
          azione: "Il problema è dopo il clic: pagina, offerta o prezzo." }
    : sopra(r.cpm, s.cpmMediana)
      ? { leva: "pubblico",
          motivo: `CPM ${eur(r.cpm ?? 0)} contro una mediana di ${eur(s.cpmMediana ?? 0)}`,
          azione: "Allarga il pubblico o rivedi i posizionamenti." }
    : null;

  // 3-bis) Il CPA osservato è già oltre il muro. Statisticamente il campione
  //    piccolo lascia ancora spazio a scenari migliori, e va detto — ma un'ad
  //    che oggi perde denaro non si tiene accesa sperando in un campione
  //    sfortunato.
  if (cpaVal > s.cpaBreakeven) {
    const dubbio = cpaOttimistico != null && cpaOttimistico <= s.cpaBreakeven
      ? ` Con ${ordini} ordini non è ancora certo — nell'ipotesi più favorevole sarebbe ${eur(cpaOttimistico)} — ma il dato attuale perde.`
      : "";
    return {
      ...base, verdetto: "stacca", leva: sintomo?.leva ?? "nessuna", rischio_errore: null,
      motivo: `CPA ${eur(cpaVal)} contro un break-even di ${eur(s.cpaBreakeven)}${sintomo ? `: ${sintomo.motivo}` : ""}.${dubbio}`,
      azione: sintomo ? sintomo.azione : "Spegnila: sopra il break-even ogni euro speso toglie margine.",
    };
  }

  // 4) Qualità del lead: la riga che nessun gestore ads scrive. Vale anche
  //    quando il CPA è ottimo — anzi soprattutto: un'ad economica che non
  //    consegna è più cara di una cara che consegna.
  if (sintomo?.leva === "qualita_lead") {
    return {
      ...base, verdetto: "modifica", leva: "qualita_lead", rischio_errore: null,
      motivo: `CPA ${eur(cpaVal)} ma ${sintomo.motivo}.`,
      azione: sintomo.azione,
    };
  }

  // 5) Fatica creativa: non è un'ad da spegnere, è una creatività da cambiare.
  if (r.frequency != null && r.frequency > 2.5 && cpaVal > s.cpaTarget) {
    return {
      ...base, verdetto: "modifica", leva: "creativita", rischio_errore: null,
      motivo: `Frequenza ${r.frequency.toFixed(1)} con CPA ${eur(cpaVal)}: il pubblico l'ha già vista.`,
      azione: "Sostituisci la creatività, tieni il gruppo di inserzioni.",
    };
  }

  // 6) In target.
  if (cpaVal <= s.cpaTarget) {
    if (ordini < s.minOrdini) {
      return {
        ...base, verdetto: "tieni", leva: "nessuna", rischio_errore: null,
        motivo: `CPA ${eur(cpaVal)} sotto target, ma solo ${ordini} ordini: non è ancora un segnale.`,
        azione: "Tienila com'è finché non arriva a volume.",
      };
    }
    return {
      ...base, verdetto: "scala", leva: "budget", rischio_errore: null,
      motivo: `CPA ${eur(cpaVal)} contro un target di ${eur(s.cpaTarget)}, su ${ordini} ordini.`,
      azione: "Alza il budget del 20-30%, non di più: raddoppiare resetta l'apprendimento.",
    };
  }

  // 7) Fra target e break-even: non perde, non arriva. Qui serve sapere COSA
  //    è rotto, altrimenti si ritocca a caso.
  if (sintomo) {
    return {
      ...base, verdetto: "modifica", leva: sintomo.leva, rischio_errore: null,
      motivo: `CPA ${eur(cpaVal)} sopra il target: ${sintomo.motivo}.`,
      azione: sintomo.azione,
    };
  }

  return {
    ...base, verdetto: "modifica", leva: "nessuna", rischio_errore: null,
    motivo: `CPA ${eur(cpaVal)}: sopra il target di ${eur(s.cpaTarget)}, sotto il break-even di ${eur(s.cpaBreakeven)}.`,
    azione: "Non perde ma non arriva: nessun sintomo singolo, prova una variante.",
  };
}

export const VERDETTO_LABEL: Record<Verdetto, string> = {
  scala: "Scala",
  tieni: "Tieni",
  modifica: "Modifica",
  stacca: "Stacca",
  attesa: "In attesa",
};

/** Mediana semplice, per costruire i riferimenti del brand dai suoi dati. */
export function mediana(valori: (number | null | undefined)[]): number | null {
  const v = valori.filter((x): x is number => typeof x === "number" && Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
