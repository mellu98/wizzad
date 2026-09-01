// Consapevolezza e sofisticazione — le due coordinate di Schwartz.
//
// Il progetto aveva già la piramide dei bisogni (`angoli.ts`): dice COSA
// promettere. Mancavano le altre due, e sono quelle che decidono se la
// promessa arriva:
//
//   * la CONSAPEVOLEZZA è del lettore — quanto già sa del suo problema e
//     della nostra soluzione. Decide il LAVORO che l'ad deve fare;
//   * la SOFISTICAZIONE è del MERCATO — quanta pubblicità su questa
//     categoria ha già visto. Decide QUANTO devi differenziarti.
//
// Sono indipendenti, e confonderle è l'errore che costa di più: si può essere
// consapevolissimi del prodotto in un mercato al primo stadio (raro) o
// completamente ignari in un mercato al quinto (il caso più difficile e più
// caro che esista).
//
// Perché non è teoria: **un'ad scritta al livello sbagliato non fallisce, e
// questo è il problema.** Gira, spende, raccoglie qualche clic e non converte
// — e il rapporto dice «creatività debole» quando il difetto era che parlava
// a qualcuno che non era lì.

export type LivelloId = "ignaro" | "problema" | "soluzione" | "prodotto" | "pronto";

export type Livello = {
  id: LivelloId;
  n: 1 | 2 | 3 | 4 | 5;
  nome: string;
  /** Dove sta la testa del lettore quando l'ad lo intercetta. */
  chi: string;
  /** L'unico compito dell'ad a questo livello. Uno, non tre. */
  lavoro: string;
  /** Come deve aprire. La prima riga cambia più di tutto il resto. */
  apre: string;
  /** Che prova regge a questo livello: sotto non basta, sopra è sprecata. */
  prova: string;
  /** Cosa si rompe se scrivi qui per sbaglio. */
  errore: string;
  /** Quanta gente c'è. Tanta gente, poca intenzione: sono inversi. */
  volume: "alto" | "medio" | "basso";
  intento: "basso" | "medio" | "alto";
};

export const LIVELLI: Livello[] = [
  {
    id: "ignaro", n: 1, nome: "Ignaro",
    chi: "Non sa di avere un problema. Convive col sintomo e lo chiama vita normale.",
    lavoro: "Dare un nome al sintomo, e farglielo riconoscere come problema.",
    apre: "Con una scena della sua giornata, non con il problema. Il problema arriva dopo che si è riconosciuto.",
    prova: "Nessuna prova di prodotto: qui la prova è che la scena sia vera. Se non si riconosce, la prova non serve.",
    errore: "Nominare il prodotto qui è parlare a un pubblico che non ha ancora la domanda: l'ad viene ignorata, non rifiutata.",
    volume: "alto", intento: "basso",
  },
  {
    id: "problema", n: 2, nome: "Consapevole del problema",
    chi: "Sa cosa gli fa male. Non sa che esiste un modo per risolverlo.",
    lavoro: "Mostrare che una soluzione esiste, e che il problema ha una causa che nessuno gli ha detto.",
    apre: "Nominando il problema con le sue parole — quelle che usa lui, non quelle da azienda.",
    prova: "La causa nascosta, spiegata in modo che possa ripeterla a qualcun altro.",
    errore: "Saltare alla soluzione senza la causa: resta uno dei tanti che promettono, e ha già provato altri.",
    volume: "alto", intento: "medio",
  },
  {
    id: "soluzione", n: 3, nome: "Consapevole della soluzione",
    chi: "Sa che esistono soluzioni come la nostra. Non sa perché la nostra.",
    lavoro: "Provare che il nostro meccanismo è diverso, non che il nostro prodotto è migliore.",
    apre: "Con la differenza. Perché quello che ha già provato non ha funzionato.",
    prova: "Il meccanismo, con i numeri: è il livello dove la specificità vale più della promessa.",
    errore: "Ripetere la promessa di categoria: l'ha già sentita, e ripeterla ti mette nel mucchio.",
    volume: "medio", intento: "medio",
  },
  {
    id: "prodotto", n: 4, nome: "Consapevole del prodotto",
    chi: "Conosce noi. Non ha ancora comprato, e ha un motivo preciso.",
    lavoro: "Togliere l'ultimo ostacolo: prova sociale, rischio, prezzo.",
    apre: "Con la prova o con l'obiezione, dritto. Qui il racconto lungo annoia.",
    prova: "Testimonianze di persone visibilmente diverse fra loro, garanzia, confronto di prezzo.",
    errore: "Rispiegargli il problema: sa già tutto, e ricominciare da capo suona come se non lo conoscessimo.",
    volume: "basso", intento: "alto",
  },
  {
    id: "pronto", n: 5, nome: "Pronto a comprare",
    chi: "Vuole comprare. Aspetta un motivo per farlo adesso.",
    lavoro: "Dare l'offerta e togliere l'attrito. Nient'altro.",
    apre: "Con l'offerta.",
    prova: "La garanzia e la disponibilità. Il resto è rumore.",
    errore: "Fargli leggere una storia: qui ogni riga in più è un'occasione di ripensarci.",
    volume: "basso", intento: "alto",
  },
];

export const livelloById = (id: string | null | undefined): Livello | null =>
  LIVELLI.find((l) => l.id === id) ?? null;

// ─────────────────────────────────────────────────────────────
// La sofisticazione: è del mercato, non tua
// ─────────────────────────────────────────────────────────────

export type Stadio = {
  n: 1 | 2 | 3 | 4 | 5;
  nome: string;
  /** Cosa ha già sentito il mercato. */
  sentito: string;
  /** Cosa deve fare la tua ad ADESSO per non essere una copia. */
  mossa: string;
  /** L'errore tipico dello stadio: quasi sempre è giocare lo stadio prima. */
  errore: string;
};

export const STADI: Stadio[] = [
  {
    n: 1, nome: "Primo sul mercato",
    sentito: "Niente. La categoria è nuova.",
    mossa: "Dire la promessa nel modo più semplice possibile. Basta essere chiari.",
    errore: "Complicare. A questo stadio il meccanismo non serve: rallenta e basta.",
  },
  {
    n: 2, nome: "La promessa si ripete",
    sentito: "La stessa promessa, da qualcun altro.",
    mossa: "Alzarla: più veloce, più grande, più facile. Ancora sulla promessa, non sul come.",
    errore: "Ripetere la promessa identica: sei il secondo a dire la stessa cosa, e il secondo non lo ricorda nessuno.",
  },
  {
    n: 3, nome: "Le promesse sono esaurite",
    sentito: "Tutte le promesse, comprese quelle esagerate. Non ci crede più.",
    mossa: "Spostarsi sul MECCANISMO: perché funziona. È il momento in cui la spiegazione diventa il prodotto.",
    errore: "Alzare ancora la promessa: a questo stadio una promessa più grande legge come una bugia più grande.",
  },
  {
    n: 4, nome: "Anche i meccanismi si assomigliano",
    sentito: "Anche il tuo meccanismo, o uno che gli somiglia.",
    mossa: "Rendere il meccanismo più specifico, più semplice o più dimostrabile di quello degli altri.",
    errore: "Nominare un meccanismo generico: un meccanismo che potrebbero rivendicare anche loro non è un meccanismo.",
  },
  {
    n: 5, nome: "Nessuno crede più a niente",
    sentito: "Tutto. È stanco e diffidente.",
    mossa: "Smettere di parlare del prodotto e parlare di LUI: identificazione, appartenenza, chi diventa. La prova prende il posto della promessa.",
    errore: "Insistere sul prodotto: a questo stadio ogni claim conferma che sei uno dei tanti.",
  },
];

export const stadioByN = (n: number): Stadio | null => STADI.find((s) => s.n === n) ?? null;

// ─────────────────────────────────────────────────────────────
// La combinazione: è lì che si decide l'ad
// ─────────────────────────────────────────────────────────────

export type Briefing = {
  livello: Livello;
  stadio: Stadio;
  /** Il compito dell'ad in una riga. È questo che va in cima al prompt. */
  compito: string;
  /** Cosa NON fare, dato questo incrocio. */
  evita: string;
  /** Quanto costa provarci: alcune caselle sono care e vanno scelte apposta. */
  difficolta: "bassa" | "media" | "alta";
  /** Quando la casella è cara, il perché — e l'alternativa più economica. */
  nota: string | null;
};

/**
 * Il briefing per una casella della matrice.
 *
 * La regola che governa la difficoltà: **la distanza si paga**. Più il
 * lettore è lontano dall'acquisto (livello basso) e più il mercato è stanco
 * (stadio alto), più lungo e più caro deve essere il pezzo per arrivare.
 * Le due cose si sommano, non si annullano.
 */
export function briefing(livelloId: LivelloId, stadioN: number): Briefing | null {
  const livello = livelloById(livelloId);
  const stadio = stadioByN(stadioN);
  if (!livello || !stadio) return null;

  const distanza = (6 - livello.n) + stadio.n; // 2 (vicino/nuovo) … 10 (lontano/stanco)
  const difficolta: Briefing["difficolta"] = distanza >= 8 ? "alta" : distanza >= 6 ? "media" : "bassa";

  const compito = `${livello.lavoro} ${stadio.mossa}`;
  const evita = `${livello.errore} ${stadio.errore}`;

  let nota: string | null = null;
  if (difficolta === "alta") {
    nota = livello.n <= 2
      ? "Casella cara: pubblico lontano dall'acquisto in un mercato già stanco. Serve il formato lungo (advertorial o nativa), non una statica. Se il budget è piccolo, parti da un livello più alto e torna qui quando c'è margine."
      : "Casella cara per lo stadio: qui la promessa non basta più, e il meccanismo va reso dimostrabile. Prevedi la prova, non solo il testo.";
  } else if (difficolta === "bassa" && livello.n >= 4) {
    nota = "Casella facile ma piccola: qui c'è poca gente. Va bene per incassare, non per scalare.";
  }

  return { livello, stadio, compito, evita, difficolta, nota };
}

/**
 * L'ordine in cui attaccare i livelli, dato quello che il mercato è.
 *
 * Non c'è una risposta universale, e il metodo lo dice: per alcuni il primo
 * colpo è il consapevole-del-prodotto, per altri il consapevole-del-problema.
 * Quello che decide è il MERCATO, non la preferenza — quindi la funzione
 * chiede allo stadio, non a chi scrive.
 *
 * - mercato giovane (1-2): la promessa funziona ancora, quindi si parte da
 *   dove c'è volume e si scende;
 * - mercato maturo (3-5): la promessa non passa più, e chi è già informato
 *   converte meglio di chi va educato da zero. Si parte da vicino e si scende
 *   verso il volume solo quando c'è un'ad che regge.
 */
export function ordineLivelli(stadioN: number): { livello: Livello; perche: string }[] {
  const maturo = stadioN >= 3;
  const ordine: LivelloId[] = maturo
    ? ["soluzione", "prodotto", "problema", "pronto", "ignaro"]
    : ["problema", "soluzione", "ignaro", "prodotto", "pronto"];

  return ordine.map((id, i) => {
    const l = livelloById(id)!;
    let perche: string;
    if (i === 0) {
      perche = maturo
        ? "Mercato maturo: chi conosce già le soluzioni converte senza doverlo educare, ed è dove la differenza di meccanismo si può far pesare."
        : "Mercato giovane: la promessa passa ancora, quindi conviene prendere il volume dove il problema è già sentito.";
    } else if (l.volume === "basso") {
      perche = "Poco volume: incassa, non scala. Serve dopo, non per primo.";
    } else if (l.n === 1) {
      perche = "Il più caro: va educato da zero. Ha senso solo con un'ad che funziona già più in alto.";
    } else {
      perche = `${l.lavoro}`;
    }
    return { livello: l, perche };
  });
}

// ─────────────────────────────────────────────────────────────
// Lo stadio si legge dai concorrenti, non si sceglie
// ─────────────────────────────────────────────────────────────

/** Sotto questo numero di ads lette, lo stadio è un'impressione, non una lettura. */
export const ADS_PER_LEGGERE = 6;

export type LetturaStadio = {
  stadio: Stadio | null;
  /** Falso quando le ads lette sono troppo poche: si dichiara, non si indovina. */
  certa: boolean;
  perche: string;
};

/**
 * Lo stadio del mercato, letto dalle ads dei concorrenti che il Brandtracker
 * ha già raccolto e interpretato.
 *
 * È l'unico modo onesto di stabilirlo: la sofisticazione non è una proprietà
 * del prodotto, è quanto il pubblico ha già sentito — e quello si vede solo
 * guardando cosa sta girando adesso.
 *
 * @param ads      quante ads di concorrenti sono state lette
 * @param meccanismi quante di quelle nominano un meccanismo (il come)
 * @param angoliDistinti quanti angoli diversi si contano fra loro
 */
export function stadioDaMercato(ads: number, meccanismi: number, angoliDistinti: number): LetturaStadio {
  if (ads < ADS_PER_LEGGERE) {
    return {
      stadio: null, certa: false,
      perche: `Solo ${ads} ads lette: sotto ${ADS_PER_LEGGERE} lo stadio è un'impressione. Leggine altre nel Brandtracker prima di deciderlo.`,
    };
  }
  const quotaMecc = meccanismi / ads;

  // Nessuno spiega il come e tutti dicono la stessa cosa: il mercato è ancora
  // sulla promessa.
  if (quotaMecc < 0.2) {
    const s = angoliDistinti <= 2 ? 1 : 2;
    return {
      stadio: stadioByN(s), certa: true,
      perche: s === 1
        ? `Quasi nessuno spiega il come (${meccanismi} su ${ads}) e gli angoli sono pochi (${angoliDistinti}): la categoria è ancora giovane.`
        : `Quasi nessuno spiega il come (${meccanismi} su ${ads}) ma gli angoli sono già ${angoliDistinti}: la promessa si sta ripetendo.`,
    };
  }
  // Metà o più nominano un meccanismo: la promessa da sola non regge più.
  if (quotaMecc < 0.6) {
    return {
      stadio: stadioByN(3), certa: true,
      perche: `${meccanismi} ads su ${ads} spiegano il come: il mercato si è spostato dalla promessa al meccanismo.`,
    };
  }
  // Quasi tutti spiegano il come. Se gli angoli sono anche pochi, i
  // meccanismi si assomigliano: siamo al quarto. Se sono tanti, il mercato ha
  // gia' provato tutto e si combatte sull'identificazione.
  const s = angoliDistinti >= 6 ? 5 : 4;
  return {
    stadio: stadioByN(s), certa: true,
    perche: s === 4
      ? `${meccanismi} su ${ads} spiegano il come e gli angoli sono ${angoliDistinti}: i meccanismi cominciano ad assomigliarsi.`
      : `${meccanismi} su ${ads} spiegano il come e si contano ${angoliDistinti} angoli diversi: il mercato ha già sentito tutto.`,
  };
}
