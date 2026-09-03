// La lettera nativa: un'ad che non sembra un'ad, in cui vende il TESTO.
//
// È il formato «foto casuale + copy lungo» del feed. Chi lo vede si ferma
// perché l'immagine sembra uscita da un rullino, non da un'agenzia; poi apre
// «vedi altro» e legge una storia in prima persona che lo porta, un passo per
// volta, a credere che questo prodotto gli darà quello che vuole — e a
// volerlo adesso. È una VSL scritta: niente riprese, niente attori, e per
// questo scala.
//
// Non è il «post nativo» di `nativa.ts`, che vieta prezzo, garanzia e CTA e
// chiude con un accenno. Qui il prodotto ENTRA (tardi, oltre un terzo del
// pezzo), le alternative vengono screditate una per una, e la chiusura porta
// garanzia e invito. Sono due scuole del formato lungo e vanno tenute
// separate: mescolarle produce un post che vende troppo o una lettera che
// non chiude.
//
// Le regole ferme, e da dove vengono:
//
//   1. **il testo vende, la foto ferma.** L'errore tipico è spendere sulla
//      foto: la foto deve solo sembrare vera e un po' strana, senza scritte,
//      senza prodotto in posa. Se il click costa poco ma nessuno compra, il
//      problema è il corpo, non l'immagine;
//   2. **l'hook sta nei primi ~125 caratteri** (quello che il feed mostra
//      prima di «vedi altro»), apre un buco e non lo chiude, non nomina il
//      prodotto né la marca. Menzionare il prodotto in apertura, in un
//      mercato saturo, suona come pubblicità e si scorre via;
//   3. **la relazionabilità si costruisce con dati concreti**: nome, età,
//      dove vive, che lavoro fa. Chi legge deve potersi vedere. L'età del
//      narratore è l'età del pubblico;
//   4. **i tentativi falliti vanno nominati e screditati** — con garbo, e
//      col meccanismo: «non tocca la causa», non «fa schifo». In un mercato
//      affollato è il passaggio che chiude la domanda «e questo perché
//      sarebbe diverso?»;
//   5. **la causa (meccanismo del problema) prima del prodotto**: una causa
//      che nessuno gli aveva detto e che nessun'altra soluzione tocca. Poi il
//      meccanismo della soluzione, che risponde a QUELLA causa. Insieme
//      mettono il prodotto in una categoria di uno; un meccanismo forte regge
//      anche un hook debole, il contrario no;
//   6. **il prodotto entra tardi**, dopo che la storia lo ha reso l'unica
//      uscita. Nei pezzi che girano compare oltre un terzo del testo, spesso
//      a metà;
//   7. **il corpo ha due lavori**: far credere con certezza che funzionerà,
//      e dare un motivo per agire ora — il futuro che si guadagna o il costo
//      di aspettare. Senza il secondo, l'ad piace e non converte;
//   8. **la lunghezza si modella sul riferimento** (±10%): un pezzo che gira
//      da settimane sta funzionando a QUELLA lunghezza. Senza riferimento,
//      almeno 1.000 caratteri; i pezzi buoni stanno fra 700 e 2.000 parole;
//   9. **una lettera genera venti ads**: si cambiano hook e narratore, non la
//      struttura. Su Meta i quattro hook sono varianti di testo primario
//      dello stesso annuncio; le foto si testano a parte;
//  10. **si prende la struttura da un'altra categoria**, non dal concorrente
//      diretto: i concorrenti si copiano a vicenda.
//
// Tutto puro: qui non si chiama niente. Le prove stanno in
// `scripts/prova-native-lettera.ts`.

export type Beat = {
  id: string;
  nome: string;
  obiettivo: string;
  regola: string;
  errore: string;
};

/** L'anatomia, nell'ordine in cui si legge. È il briefing per chi scrive. */
export const BEATS: Beat[] = [
  { id: "hook", nome: "Hook",
    obiettivo: "Fermare il pollice e far aprire «vedi altro».",
    regola: "Entro 125 caratteri. Un fatto strano o un dettaglio non spiegato, in prima persona. Niente prodotto, niente marca, niente domanda retorica.",
    errore: "Un titolo da pubblicità, o una frase che chiude il buco che ha appena aperto." },
  { id: "lead", nome: "La vita del narratore",
    obiettivo: "Far dire a chi legge «questa sono io».",
    regola: "Nome, età, città, lavoro, la persona accanto. Poi il problema com'è vissuto ogni giorno: scene, non aggettivi. L'età del narratore è l'età del pubblico.",
    errore: "Un narratore senza dati, o di un'età che il pubblico non riconosce." },
  { id: "tentativi", nome: "Quello che ho provato",
    obiettivo: "Chiudere le alternative che il lettore ha già in testa.",
    regola: "Da tre a cinque soluzioni provate, nominate, ognuna scartata con un motivo tecnico: non tocca la causa. Le più pubblicizzate del mercato ci devono essere.",
    errore: "Insultare le alternative, o non nominarle: il lettore le nomina da solo e non gli rispondi." },
  { id: "causa", nome: "La causa vera",
    obiettivo: "Ridefinire il problema in qualcosa che nessuno gli aveva detto.",
    regola: "Un meccanismo concreto, fisico, con un nome e una spiegazione di due frasi. Deve rendere inutili i tentativi appena scartati.",
    errore: "Una causa vaga («lo stile di vita») o una che le alternative già toccano." },
  { id: "meccanismo", nome: "Come si risolve",
    obiettivo: "Far vedere che la soluzione risponde a QUELLA causa e a nient'altro.",
    regola: "Cosa fa il prodotto sul meccanismo, con la scala giusta (mg, minuti, settimane). Ancora senza nome del prodotto, o appena prima.",
    errore: "Elencare ingredienti o funzioni senza legarli alla causa." },
  { id: "prodotto", nome: "Il prodotto entra",
    obiettivo: "Nominarlo quando è già l'unica uscita.",
    regola: "Dopo almeno un terzo del testo. Lo porta qualcuno dentro la storia (una nuora, un farmacista, un'amica), non l'autore.",
    errore: "Nominarlo nell'hook o nel primo terzo." },
  { id: "trasformazione", nome: "Cosa è cambiato",
    obiettivo: "Far credere con certezza.",
    regola: "Graduale: settimana per settimana, con dettagli piccoli e verificabili. Le persone intorno che se ne accorgono.",
    errore: "Guarito dal primo giorno." },
  { id: "spinta", nome: "Perché adesso",
    obiettivo: "Dare un motivo per agire oggi.",
    regola: "O il futuro che si guadagna, o il costo di ogni giorno in più. Uno dei due, detto con una scena.",
    errore: "Nessuna spinta: l'ad piace e non converte." },
  { id: "prova", nome: "La prova",
    obiettivo: "Togliere l'ultimo dubbio.",
    regola: "Un numero, uno studio, altre persone come il narratore. Solo dati che esistono nel contesto: niente inventato.",
    errore: "Prove inventate, o loghi e recensioni che non esistono." },
  { id: "chiusura", nome: "Chiusura morbida",
    obiettivo: "Aprire la porta senza spingere.",
    regola: "Garanzia, dove si trova, un invito in una riga. Niente urgenza finta, niente maiuscole.",
    errore: "Chiudere come un'ad: «compra ora», «ultimi pezzi»." },
];

/** L'hook deve stare in quello che il feed mostra prima di «vedi altro». */
export const HOOK_MAX = 125;
/** Sotto, non c'è la storia. */
export const CARATTERI_MIN = 1000;
/** La banda dei pezzi che girano, in parole. */
export const PAROLE_MIN = 700;
export const PAROLE_MAX = 2000;
/** Quanto ci si può discostare dal riferimento. */
export const SCARTO_RIFERIMENTO = 0.10;
/** Prima di qui il prodotto non entra. */
export const INGRESSO_MIN = 0.33;
/** Tentativi falliti da nominare, almeno. */
export const TENTATIVI_MIN = 3;

/** La specifica di un riferimento smontato: è ciò che si riusa, non le parole. */
export type Specifica = {
  hook: string;
  narratore: string;
  voce: string;
  arco_emotivo: string[];
  struttura: { beat: string; cosa_fa: string; quota: number }[];
  ingresso_prodotto: number;
  prove: string[];
  chiusura: string;
  parole: number;
};

export type Rilievo = { gravita: "ferma" | "avvisa"; testo: string };

export const parole = (t: string) => (t.trim().match(/\S+/g) ?? []).length;

const CHIUSURA_DURA = /\b(compra ora|acquista ora|ordina ora|clicca qui|clicca sul link|affrettati|ultimi pezzi|solo oggi|buy now|shop now|order now|click here|limited time)\b/i;
const PROVATO = /\b(ho provato|avevo provato|ho tentato|provai|ho comprato|ho preso|tried|i bought)\b/gi;

function primaOccorrenza(testo: string, nomi: string[]): number | null {
  let min: number | null = null;
  for (const n of nomi) {
    const q = n.trim();
    if (!q) continue;
    const re = new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const m = re.exec(testo);
    if (m && (min === null || m.index < min)) min = m.index;
  }
  return min;
}

/**
 * Il controllo: la metà che si conta. Lunghezza, hook, posizione del prodotto,
 * tentativi nominati, chiusura. Il resto — se la causa è credibile, se il
 * meccanismo le risponde, se suona vera — resta al modello.
 */
export function controlla(copy: string, c: {
  /** i nomi che non devono comparire presto: prodotto e marca */
  prodotto?: string | null; marca?: string | null;
  /** le parole del riferimento: se c'è, vince sulla banda */
  paroleRiferimento?: number | null;
  /** le alternative che dovevano essere nominate */
  alternative?: string[];
} = {}): Rilievo[] {
  const out: Rilievo[] = [];
  const testo = copy.trim();
  if (!testo) return [{ gravita: "ferma", testo: "Il copy è vuoto." }];

  // 1. La lunghezza
  const n = parole(testo);
  const rif = c.paroleRiferimento ?? null;
  if (rif && rif > 0) {
    const giu = Math.round(rif * (1 - SCARTO_RIFERIMENTO));
    const su = Math.round(rif * (1 + SCARTO_RIFERIMENTO));
    if (n < giu || n > su) out.push({ gravita: "ferma", testo: `${n} parole contro le ${rif} del riferimento: si sta fra ${giu} e ${su}. Il riferimento gira a quella lunghezza.` });
  } else {
    if (testo.length < CARATTERI_MIN) out.push({ gravita: "ferma", testo: `${testo.length} caratteri: sotto ${CARATTERI_MIN} non c'è la storia, e il formato vive della storia.` });
    else if (n < PAROLE_MIN) out.push({ gravita: "avvisa", testo: `${n} parole: i pezzi che girano stanno fra ${PAROLE_MIN} e ${PAROLE_MAX}.` });
    if (n > PAROLE_MAX) out.push({ gravita: "avvisa", testo: `${n} parole: oltre ${PAROLE_MAX} non si finisce di leggere.` });
  }

  // 2. L'hook: i primi 125 caratteri
  const hook = testo.slice(0, HOOK_MAX);
  const primaRiga = testo.split(/\n/)[0] ?? "";
  if (primaRiga.length > HOOK_MAX) out.push({ gravita: "avvisa", testo: `La prima riga ha ${primaRiga.length} caratteri: il feed ne mostra ${HOOK_MAX} prima di «vedi altro», e l'hook deve stare lì.` });
  if (/\?/.test(hook)) out.push({ gravita: "avvisa", testo: "Domanda nell'hook: una domanda retorica si annuncia come pubblicità. Un fatto non spiegato tiene di più." });
  const nomi = [c.prodotto, c.marca].filter((x): x is string => !!x && x.trim() !== "");
  const inHook = primaOccorrenza(hook, nomi);
  if (inHook !== null) out.push({ gravita: "ferma", testo: "Prodotto o marca nei primi 125 caratteri: in un mercato saturo suona come pubblicità e si scorre via." });

  // 3. Il prodotto entra tardi
  const pos = primaOccorrenza(testo, nomi);
  if (nomi.length && pos === null) out.push({ gravita: "avvisa", testo: "Il prodotto non viene mai nominato: la lettera vende qualcosa che non dice." });
  if (pos !== null) {
    const quota = pos / testo.length;
    if (quota < INGRESSO_MIN) out.push({ gravita: "ferma", testo: `Il prodotto entra al ${Math.round(quota * 100)}% del testo: prima di un terzo la storia non lo ha ancora reso l'unica uscita.` });
  }

  // 4. I tentativi falliti
  const tentativi = (testo.match(PROVATO) ?? []).length;
  const nominate = (c.alternative ?? []).filter((a) => a.trim() && new RegExp(`\\b${a.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(testo));
  if (c.alternative?.length && nominate.length < Math.min(TENTATIVI_MIN, c.alternative.length)) {
    out.push({ gravita: "ferma", testo: `Alternative nominate: ${nominate.length} su ${c.alternative.length}. Il lettore le ha già in testa: vanno chiuse una per una.` });
  } else if (!c.alternative?.length && tentativi < 2) {
    out.push({ gravita: "avvisa", testo: "Non si legge nessun tentativo fallito («ho provato…»): senza, la domanda «e questo perché sarebbe diverso?» resta aperta." });
  }

  // 5. La chiusura
  const coda = testo.slice(Math.floor(testo.length * 0.85));
  if (CHIUSURA_DURA.test(coda)) out.push({ gravita: "ferma", testo: "Chiusura dura («compra ora», «ultimi pezzi»): la lettera chiude morbida, con la garanzia e un invito in una riga." });

  return out;
}

export const pubblicabile = (r: Rilievo[]) => !r.some((x) => x.gravita === "ferma");

/** Quante ads escono da una lettera con N hook e M narratori. */
export const combinazioni = (hook: number, narratori: number) => Math.max(0, hook) * Math.max(1, narratori);

/** Il blocco di dottrina per il system prompt: costruito da qui, non ricopiato. */
export function bloccoLetteraNativa(): string {
  const b = BEATS.map((x, i) => `${i + 1}. ${x.nome.toUpperCase()} — obiettivo: ${x.obiettivo} Regola: ${x.regola} Errore: ${x.errore}`).join("\n");
  return [
    "",
    "## LA LETTERA NATIVA (l'ordine è la vendita; etichetta i beat nell'output)",
    b,
    "",
    `Hook entro ${HOOK_MAX} caratteri, senza prodotto né marca. Il prodotto entra dopo almeno il ${Math.round(INGRESSO_MIN * 100)}% del testo. Almeno ${TENTATIVI_MIN} alternative nominate e scartate col meccanismo. Lunghezza: quella del riferimento ±${Math.round(SCARTO_RIFERIMENTO * 100)}%, altrimenti ${PAROLE_MIN}-${PAROLE_MAX} parole.`,
    "Il testo vende, la foto ferma: la foto non porta scritte e non è una posa di prodotto.",
    "Prima persona, frasi corte, dettagli che si possono verificare. Niente prove inventate: se un dato non è nel contesto, la frase si scrive senza dato.",
  ].join("\n");
}
