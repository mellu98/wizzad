// Il copy di pubblicazione: testo principale, titolo e descrizione, in due
// varianti, scritti **quando l'ad è finita**.
//
// È l'ultimo pezzo che manca fra «l'ad è montata» e «l'ad è caricata», ed è
// anche quello che di solito si scrive peggio: si arriva stanchi, il montaggio
// ha già mangiato la giornata, e il testo principale finisce per essere una
// descrizione del prodotto invece che l'apertura dell'ad che sta sotto.
//
// Qui il sistema ha un vantaggio che una persona non ha: **sa esattamente cosa
// dice l'ad**, battuta per battuta, sezione per sezione. Il testo principale
// non va inventato — va estratto.
//
// ── Perché solo a lavoro finito ───────────────────────────────────────────
//
// Il gate non è prudenza, è correttezza. Su un'ad a metà il copione può ancora
// cambiare, e un testo principale scritto su una battuta che poi viene
// riscritta promette una cosa che l'ad non dice più. E il caso peggiore non è
// il testo sbagliato: è il testo GIUSTO su un'ad diversa, che nessuno rilegge
// perché è già stato approvato.
//
// Lo stato lo calcola `stato-ad.ts`, che è già la verità su «a che punto è»:
// una seconda definizione di «completa» sarebbe divergente al primo ritocco.
//
// ── Perché due varianti e non cinque ──────────────────────────────────────
//
// Per un test pieno Meta ne vuole cinque, e sui formati nativi il metodo è
// esattamente quello: cinque hook, stesso corpo. Ma lì il corpo è testo, e un
// hook nuovo si attacca a un corpo che non cambia. Qui il corpo è **l'ad
// girata**: entrambe le varianti devono descrivere quelle clip, e le direzioni
// d'attacco davvero diverse che una singola ad regge sono poche. Due che
// entrano da due porte diverse valgono più di cinque che dicono la stessa cosa
// con parole girate — e il codice qui sotto si rifiuta di consegnare la seconda
// versione della prima.
//
// Tutto puro: nessuna query, nessuna rete. Prove in
// `scripts/prova-pubblicazione.ts`.

import { statoAd, contaScene, type Conteggi } from "@/lib/studio/stato-ad";
import { somiglianza } from "@/lib/studio/variante";
import { numeriALettere, righe, primeTreRighe, parole, TITOLO_META_MAX } from "@/lib/studio/nativa";

// ─────────────────────────────────────────────────────────────
// Il cancello
// ─────────────────────────────────────────────────────────────

export type Prontezza = {
  pronta: boolean;
  /** perché no, quando no: la stessa frase che si legge in pagina */
  perche: string | null;
  /** lo stato calcolato, per non ricalcolarlo fuori */
  stato: ReturnType<typeof statoAd>;
};

const PERCHE: Record<string, string> = {
  vuota: "L'ad non ha ancora scene.",
  da_scrivere: "Ci sono scene senza battuta: il testo principale si estrae dal copione, e il copione non è finito.",
  da_dirigere: "Ci sono battute senza regia.",
  da_girare: "Mancano i fotogrammi: finché le scene possono cambiare, il copy le descriverebbe a vuoto.",
  da_animare: "Mancano delle clip.",
  da_ridoppiare: "Ci sono clip che pronunciano ancora le battute di prima: il copy descriverebbe un'ad che non esiste.",
};

/**
 * Il copy di pubblicazione si scrive solo su un'ad completa.
 *
 * Non è un'opinione sul metodo: è che il testo principale è l'apertura di
 * QUESTA ad, e su un'ad che può ancora cambiare descrive qualcosa che fra
 * un'ora non c'è più.
 */
export function prontezza(c: Conteggi): Prontezza {
  const stato = statoAd(c);
  return {
    pronta: stato.stato === "completa",
    perche: stato.stato === "completa" ? null : (PERCHE[stato.stato] ?? "L'ad non è completa."),
    stato,
  };
}

/** Comodità: la prontezza direttamente dalle righe delle scene. */
export function prontezzaDaScene(scene: Parameters<typeof contaScene>[0]): Prontezza {
  return prontezza(contaScene(scene));
}

// ─────────────────────────────────────────────────────────────
// Il brief: cosa il modello riceve
// ─────────────────────────────────────────────────────────────

export type SceneBrief = {
  idx: number;
  speech: string | null;
  section: string | null;
  duration_s: number;
};

export type ProgettoBrief = {
  name: string;
  angle: string | null;
  brief: string | null;
  lingua: string | null;
  aspect_ratio: string | null;
  flow: string | null;
};

export type Brief = {
  nome: string;
  angolo: string | null;
  lingua: string | null;
  formato: string | null;
  flow: string | null;
  /** la prima battuta: è l'apertura vera dell'ad, e il testo principale ci deve arrivare sopra */
  hook: string;
  /** l'ultima battuta */
  chiusura: string;
  /** tutte le battute in ordine, una per riga */
  copione: string;
  battute: number;
  secondi: number;
  /** le sezioni attraversate, in ordine, senza ripetizioni consecutive */
  percorso: string[];
};

/**
 * Il brief che il modello riceve, montato **deterministicamente** dall'ad.
 *
 * Nessuna scelta creativa succede qui: si ordinano le scene, si prendono le
 * battute, si dichiara il percorso. La stessa ad produce sempre lo stesso
 * brief — che è ciò che permette di rifare il copy e ottenere una differenza
 * dovuta al modello e non a un contesto cambiato sotto.
 */
export function briefDaAd(p: ProgettoBrief, scene: SceneBrief[]): Brief {
  const ordinate = [...scene].sort((a, b) => a.idx - b.idx)
    .filter((s) => (s.speech ?? "").trim() !== "");
  const battute = ordinate.map((s) => (s.speech ?? "").trim());

  const percorso: string[] = [];
  for (const s of [...scene].sort((a, b) => a.idx - b.idx)) {
    const sez = (s.section ?? "").trim();
    if (sez === "" || sez === percorso[percorso.length - 1]) continue;
    percorso.push(sez);
  }

  return {
    nome: p.name,
    angolo: (p.angle ?? "").trim() || null,
    lingua: p.lingua ?? null,
    formato: p.aspect_ratio ?? null,
    flow: p.flow ?? null,
    hook: battute[0] ?? "",
    chiusura: battute[battute.length - 1] ?? "",
    copione: battute.join("\n"),
    battute: battute.length,
    secondi: scene.reduce((t, s) => t + (Number(s.duration_s) || 0), 0),
    percorso,
  };
}

// ─────────────────────────────────────────────────────────────
// I campi, e quanto ci sta
// ─────────────────────────────────────────────────────────────

/**
 * Quante varianti. Due, non cinque: vedi la nota in testa al file.
 *
 * Sta qui e non sparso nel prompt perché il numero compare in tre posti — la
 * richiesta al modello, la validazione, l'interfaccia — e tre copie di un
 * numero sono tre numeri il giorno che uno cambia.
 */
export const VARIANTI = 2;

/**
 * La lunghezza consigliata da Meta per il campo titolo e per la descrizione.
 *
 * Non sono limiti duri: la piattaforma accetta di più e taglia. Sono la
 * lunghezza oltre la quale sul feed mobile il testo **non si vede**, che è
 * peggio di non averlo scritto — perché sul cruscotto sembra ci sia.
 */
export const DESCRIZIONE_MAX = 30;
export { TITOLO_META_MAX };

export type Variante = {
  /** il testo principale: quello che sta sopra il video */
  testo: string;
  /** il campo titolo */
  titolo: string;
  /** la descrizione del link */
  descrizione: string;
  /** da quale porta entra questa variante: serve a impedire due gemelle */
  porta: string;
};

// ─────────────────────────────────────────────────────────────
// La validazione
// ─────────────────────────────────────────────────────────────

export type Gravita = "ferma" | "avvisa";
export type Rilievo = { regola: string; gravita: Gravita; variante: number | null; cosa: string };

const ril = (regola: string, gravita: Gravita, variante: number | null, cosa: string): Rilievo =>
  ({ regola, gravita, variante, cosa });

/**
 * Sopra questa somiglianza le due varianti sono la stessa scritta due volte.
 *
 * Più bassa della soglia del ritocco di una variante d'ad (0,72) e più alta di
 * quella dei desideri gemelli (0,6): qui si confrontano testi lunghi, dove Dice
 * sale da solo perché le parole comuni sono tante. Il caso che deve prendere è
 * quello vero — stessa apertura riformulata — non due testi che parlano dello
 * stesso prodotto, che si somigliano per forza.
 */
export const SOGLIA_GEMELLE = 0.65;

/** Chiusure dure: un testo principale invita a guardare, non ordina di comprare. */
const IMPERATIVI = [
  "compra ora", "acquista ora", "ordina ora", "clicca qui", "affrettati",
  "non perdere", "ultimi pezzi", "buy now", "shop now", "order now",
];

function controllaVariante(v: Variante, n: number): Rilievo[] {
  const out: Rilievo[] = [];

  // ── Il testo principale ────────────────────────────────────────────────
  const tre = primeTreRighe(v.testo);
  if (tre.length === 0) {
    out.push(ril("Il testo principale è vuoto.", "ferma", n, ""));
  } else {
    const prima = tre[0];
    if (prima.includes("?")) {
      out.push(ril(
        "Punto interrogativo nella prima riga: una domanda retorica si annuncia come pubblicità.",
        "avvisa", n, prima,
      ));
    }
    // La CTA nelle prime tre righe spende il solo spazio che quasi tutti
    // leggono per dire una cosa che sanno già.
    const inizio = tre.join(" ").toLowerCase();
    for (const k of IMPERATIVI) {
      if (inizio.includes(k)) {
        out.push(ril(
          `«${k}» nelle prime tre righe: è l'unico spazio che quasi tutti leggeranno, e lo stai spendendo per la CTA.`,
          "ferma", n, prima,
        ));
        break;
      }
    }
  }
  for (const r of righe(v.testo)) {
    if (/[—–]/.test(r)) { out.push(ril("Trattino lungo nel testo principale: si scrive con la virgola.", "ferma", n, r)); break; }
  }
  for (const r of righe(v.testo)) {
    const num = numeriALettere(r);
    if (num.length > 0) {
      out.push(ril(`«${num[0].parola}» a lettere: chi digita col pollice scrive in cifre.`, "avvisa", n, r));
      break;
    }
  }

  // ── Il titolo ──────────────────────────────────────────────────────────
  const t = v.titolo.trim();
  if (t === "") out.push(ril("Manca il titolo.", "ferma", n, ""));
  else if (t.length > TITOLO_META_MAX) {
    out.push(ril(`Titolo di ${t.length} caratteri: sopra ${TITOLO_META_MAX} si taglia sul feed mobile.`, "ferma", n, t));
  }
  if (t.includes("!")) out.push(ril("Punto esclamativo nel titolo.", "avvisa", n, t));

  // ── La descrizione ─────────────────────────────────────────────────────
  const d = v.descrizione.trim();
  if (d === "") out.push(ril("Manca la descrizione del link.", "ferma", n, ""));
  else if (d.length > DESCRIZIONE_MAX) {
    out.push(ril(
      `Descrizione di ${d.length} caratteri: sopra ${DESCRIZIONE_MAX} non si vede, ed è peggio che non averla scritta — sul cruscotto sembra ci sia.`,
      "avvisa", n, d,
    ));
  }
  if (d !== "" && t !== "" && d.toLowerCase() === t.toLowerCase()) {
    out.push(ril("Descrizione identica al titolo: uno dei due campi non sta lavorando.", "avvisa", n, d));
  }

  if (v.porta.trim() === "") {
    out.push(ril("La variante non dichiara da che porta entra: senza, non si può dire se le due sono davvero diverse.", "avvisa", n, ""));
  }

  return out;
}

export type Esito = {
  rilievi: Rilievo[];
  /** quanto si somigliano i due testi principali, da 0 a 1 */
  somiglianza: number | null;
  consegnabile: boolean;
};

/**
 * Le due varianti, controllate insieme.
 *
 * Il controllo che conta non è su una variante: è **fra** le due. Due varianti
 * che entrano dalla stessa porta non sono un test, sono un testo scritto due
 * volte — e il posto dove te ne accorgi, senza questo controllo, è il
 * cruscotto fra una settimana, quando hanno lo stesso CPA e non sai perché.
 */
export function controllaVarianti(vs: Variante[]): Esito {
  const rilievi: Rilievo[] = [];

  if (vs.length !== VARIANTI) {
    rilievi.push(ril(`${vs.length} varianti invece di ${VARIANTI}.`, "ferma", null, String(vs.length)));
  }
  vs.forEach((v, i) => rilievi.push(...controllaVariante(v, i + 1)));

  let sim: number | null = null;
  if (vs.length >= 2) {
    sim = somiglianza(vs[0].testo, vs[1].testo);
    if (sim >= SOGLIA_GEMELLE) {
      rilievi.push(ril(
        `Le due varianti si somigliano al ${Math.round(sim * 100)}%: è lo stesso testo riscritto, non un secondo tentativo.`,
        "ferma", null, "",
      ));
    }
    const porte = vs.map((v) => v.porta.trim().toLowerCase()).filter((x) => x !== "");
    if (porte.length === 2 && porte[0] === porte[1]) {
      rilievi.push(ril("Le due varianti entrano dalla stessa porta: una delle due è uno slot sprecato.", "ferma", null, porte[0]));
    }
  }

  return {
    rilievi,
    somiglianza: sim,
    consegnabile: vs.length === VARIANTI && !rilievi.some((r) => r.gravita === "ferma"),
  };
}

/** Il conto che serve in pagina: quanto è lungo ogni campo, campo per campo. */
export function misure(v: Variante): { testoParole: number; testoRighe: number; titolo: number; descrizione: number } {
  return {
    testoParole: parole(v.testo),
    testoRighe: righe(v.testo).length,
    titolo: v.titolo.trim().length,
    descrizione: v.descrizione.trim().length,
  };
}
