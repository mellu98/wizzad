// La libreria b-roll: ritrovare un pezzo di girato, e sapere cosa manca.
//
// Il problema non è produrre: di clip ce ne sono già centinaia. Il problema è
// che una clip prodotta sei settimane fa, dentro un'altra ad, non la ritrova
// nessuno — e allora si rigenera, e si ripaga. Un montatore non tiene i file
// in una cartella «video»: tiene durata, formato, cosa si vede, se qualcuno
// parla, e se quel pezzo si può mandare in onda.
//
// Questo modulo è la parte che DECIDE: quale clip può stare sotto un certo
// pezzo di voce, quali sono escluse e perché, e cosa resta da generare. È
// puro — nessuna query, nessun I/O — perché «questa clip va bene qui?» non
// ammette una risposta che cambia a ogni chiamata, e perché si verifica
// riproducendola (`scripts/prova-libreria.ts`), non guardando un montaggio
// venuto male.

// La somiglianza della RICERCA non è quella della variante. La variante
// chiede «è la stessa battuta?» e vuole parole identiche; la ricerca chiede
// «questa clip parla di quello che dice il beat?», e lì «notte» e «notturno»
// sono la stessa cosa, mentre «la», «sul», «per» non dicono niente ma
// pesavano come «comodino». Misurato su un copione vero: «La sera lo lasci
// sul comodino, pronto per la notte» contro «Bite notturno trasparente sul
// comodino» faceva 29%, un punto sotto la soglia — la clip giusta restava
// fra quelle da generare.
const VUOTE = new Set([
  "il", "lo", "la", "i", "gli", "le", "un", "uno", "una", "di", "del", "della", "dei", "delle", "dello", "degli",
  "a", "al", "alla", "ai", "alle", "allo", "da", "dal", "dalla", "dai", "in", "nel", "nella", "nei", "nelle",
  "su", "sul", "sulla", "sui", "sulle", "per", "con", "tra", "fra", "e", "ed", "o", "ma", "che", "non", "si",
  "ti", "mi", "ci", "vi", "ne", "se", "è", "e'", "sono", "questo", "questa", "quello", "quella", "come", "piu",
  "the", "a", "an", "of", "on", "in", "at", "to", "and", "with", "for", "from", "by", "is", "its",
]);
function radici(testo: string): Set<string> {
  return new Set((testo ?? "").toLowerCase()
    .normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((p) => p.length > 1 && !VUOTE.has(p))
    // Via la desinenza, non le lettere: «denti» → dent, «mascelle» → mascell.
    // Tagliare a quattro lettere faceva di «denti» e «dentista» la stessa
    // parola, e «i denti non si toccano» pescava la poltrona del dentista.
    .map((p) => (p.length > 4 ? p.replace(/[aeiou]+$/, "") : p)));
}

/**
 * Quanto una radice del beat è presente nella clip: 1 se c'è uguale, ½ se
 * una è l'inizio dell'altra («nott» / «notturn», «dent» / «dentist») — stessa
 * famiglia di parole, non per forza la stessa cosa — 0 altrimenti.
 */
function presenza(r: string, B: Set<string>): number {
  if (B.has(r)) return 1;
  if (r.length < 4) return 0;
  for (const x of B) if (x.length >= 4 && (x.startsWith(r) || r.startsWith(x))) return 0.5;
  return 0;
}

/**
 * Quanto la clip `b` parla di quello che dice il beat `a`: la media fra la
 * **copertura** del beat (quante delle sue parole la clip ha) e Dice.
 *
 * Dice da solo puniva le clip schedate meglio: più tag ha una scheda, più il
 * denominatore cresce, e la clip col bite sul comodino — «dimostrazione,
 * muta, prodotto, bite, comodino, notte, macro» — scendeva sotto una clip
 * senza tag che diceva meno. La copertura guarda dal lato del beat, che è la
 * domanda vera; Dice resta nella media perché una clip che contiene TUTTO il
 * vocabolario non vinca su tutto.
 */
export function somiglianza(a: string, b: string): number {
  const A = radici(a), B = radici(b);
  if (A.size === 0 || B.size === 0) return 0;
  let comuni = 0;
  for (const x of A) comuni += presenza(x, B);
  return (comuni / A.size + (2 * comuni) / (A.size + B.size)) / 2;
}

// ─────────────────────────────────────────────────────────────
// Cosa sappiamo di un pezzo di girato
// ─────────────────────────────────────────────────────────────

/** Una riga della libreria, come la legge chi deve montare. */
export type Media = {
  id: number;
  url: string;
  /** `video` o `image`: una statica in una VSL è una card, non una clip. */
  kind: "video" | "image" | string;
  titolo?: string | null;
  /** Il prompt che l'ha generata, quando c'è: è testo cercabile, non un titolo. */
  prompt?: string | null;
  tag?: string[] | null;
  note?: string | null;
  durata_s?: number | null;
  larghezza?: number | null;
  altezza?: number | null;
  /** Qualcuno parla dentro la clip. `null` = non lo sappiamo. */
  parlato?: boolean | null;
  /** Lo stile visivo dichiarato sull'ad che l'ha prodotta. */
  style?: string | null;
  diritti?: "pubblicabile" | "solo_studio" | string | null;
  archiviata?: boolean | null;
  /** Da dove viene: `generated`, `upload` (girata da te), `reference` (altrui). */
  source?: string | null;
  /** In quante ads è già finita. Si legge da `v_media_usi`, non è una colonna. */
  usi?: number | null;
  /** L'ad in cui è nata: serve a non rimettere due volte lo stesso pezzo. */
  project_id?: number | null;

  // ── La scheda del montatore ────────────────────────────────────────────
  /** Che pezzo è: talking head, b-roll, dimostrazione… (vedi `TIPOLOGIE`). */
  tipologia?: string | null;
  /** Quando è stato GIRATO, che non è quando è entrato in libreria. */
  girata_il?: string | null;
  /** Dove: casa, cucina, esterno. Testo libero: un luogo è del brand. */
  luogo?: string | null;
  /** Chi appare. In un archivio di talking head è il primo filtro. */
  soggetto?: string | null;
  /** L'angolo: la ragione per cui quella clip esiste. */
  angolo?: string | null;
  /** Cosa dice, parola per parola. Su un parlato è il campo che la ritrova. */
  copione?: string | null;
  qualita?: string | null;
  stato?: string | null;
  /** Quando è entrata in libreria. */
  created_at?: string | null;
};

/**
 * Il codice con cui chiami una clip: `CLP-2274`.
 *
 * Deriva dall'id e NON è una colonna: un contatore separato andrebbe tenuto
 * allineato da qualcuno, e il giorno in cui salta due righe diverse portano
 * lo stesso codice — in un archivio è l'errore che rende inutile l'archivio.
 * L'id non cambia mai, quindi il codice nemmeno.
 */
export const codiceClip = (id: number) => `CLP-${String(id).padStart(3, "0")}`;

/**
 * Le tipologie. Il catalogo sta qui e non in un vincolo del database: cresce
 * ogni volta che si gira un formato nuovo, e una regola che costa una
 * migration è una regola che si aggira scrivendo nel campo sbagliato.
 */
export const TIPOLOGIE: { id: string; label: string; parla: boolean | null }[] = [
  { id: "talking_head", label: "UGC / Talking head", parla: true },
  { id: "testimonianza", label: "Testimonianza", parla: true },
  { id: "voce_fuori_campo", label: "Voce fuori campo (clip muta)", parla: false },
  { id: "broll", label: "B-roll", parla: false },
  { id: "dimostrazione", label: "Dimostrazione", parla: null },
  { id: "unboxing", label: "Unboxing", parla: null },
  { id: "prodotto", label: "Prodotto (macro, packshot)", parla: false },
  { id: "anatomia", label: "Anatomia / medico", parla: false },
  { id: "lifestyle", label: "Lifestyle / ambiente", parla: null },
  { id: "ad_intera", label: "Ad intera (riferimento)", parla: null },
];

export const QUALITA = ["grezza", "montata", "pronta"] as const;
export const STATI = ["da_usare", "in_uso", "usata", "scartata"] as const;

/**
 * Se la tipologia lo dice, «qualcuno parla» non va chiesto.
 *
 * Un talking head parla per definizione, un b-roll no: chiedere la spunta su
 * quei due è chiedere una cosa che si sa già. Dove la tipologia non decide
 * (una dimostrazione può essere muta o commentata) resta `null`, e la card
 * continua a chiederlo — perché lì il dubbio è reale.
 */
export function parlaDaTipologia(tipologia?: string | null): boolean | null {
  return TIPOLOGIE.find((t) => t.id === tipologia)?.parla ?? null;
}

export type Orientamento = "9:16" | "1:1" | "16:9";

/**
 * Il formato di un file, dalle sue misure.
 *
 * Non è una colonna e non lo diventa: larghezza e altezza sono il fatto,
 * l'orientamento è una lettura. Scritto in tabella sarebbe un valore
 * calcolato che smette di essere vero il giorno in cui qualcuno ritaglia il
 * file senza aggiornarlo.
 *
 * La tolleranza esiste perché i motori non consegnano mai misure esatte:
 * 716×1284 è 0,557, e nessuno lo chiamerebbe «quasi quadrato».
 */
export function orientamento(w?: number | null, h?: number | null): Orientamento | null {
  if (!w || !h || w <= 0 || h <= 0) return null;
  const r = w / h;
  if (r < 0.8) return "9:16";
  if (r > 1.25) return "16:9";
  return "1:1";
}

// ─────────────────────────────────────────────────────────────
// Chi è escluso, e perché
// ─────────────────────────────────────────────────────────────

/** Cosa chiede chi sta montando. */
export type Richiesta = {
  /** Il testo del beat: la voce che passerà sopra questa immagine. */
  testo: string;
  /** Quanti secondi di immagine servono per coprirlo. */
  secondi?: number | null;
  /** Il formato dell'ad. Un 16:9 dentro un 9:16 sono due fasce nere. */
  formato?: Orientamento | null;
  /** Lo stile dell'ad, quando ne dichiara uno. */
  stile?: string | null;
  /** Sotto una voce fuori campo NESSUNA clip può parlare. */
  voceFuoriCampo?: boolean;
  /** L'ad finisce in onda: il materiale di studio resta fuori. */
  pubblica?: boolean;
  /** Id già presi da altri beat di QUESTA ad: la stessa clip non torna due volte. */
  esclusi?: number[];
};

/** Perché un pezzo non può essere usato qui. Uno solo, il primo che morde. */
export type Scarto =
  | "archiviata"
  | "non è una clip"
  | "parla"
  | "non sappiamo se parla"
  | "formato diverso"
  | "stile diverso"
  | "solo studio"
  | "durata sconosciuta"
  | "già usata in questa ad";

/**
 * I motivi per cui una clip NON entra. Sono filtri, non punteggi: nessuna
 * somiglianza di testo compensa una bocca che si muove sotto una voce narrante.
 *
 * L'ordine conta solo per la spiegazione — si dichiara il primo motivo, non
 * tutti — e mette per primo quello che si nota guardando l'ad montata.
 */
export function scarto(m: Media, r: Richiesta): Scarto | null {
  if (m.archiviata) return "archiviata";
  if (m.kind !== "video") return "non è una clip";
  if ((r.esclusi ?? []).includes(m.id)) return "già usata in questa ad";

  if (r.voceFuoriCampo) {
    // Una clip che parla, sotto una voce fuori campo, è due voci insieme: si
    // sente al primo ascolto e non si aggiusta in montaggio.
    if (m.parlato === true) return "parla";
    // E «non lo so» non vale come no. Su un materiale non schedato il dubbio
    // costa un montaggio da rifare, mentre dichiararlo costa una spunta: la
    // libreria chiede di dirlo invece di tirare a indovinare.
    if (m.parlato == null) return "non sappiamo se parla";
  }

  if (r.pubblica !== false && m.diritti === "solo_studio") return "solo studio";

  if (r.formato) {
    const o = orientamento(m.larghezza, m.altezza);
    // Un file senza misure non viene scartato: non sapere il formato è un
    // buco della scheda, non un difetto del girato. Lo dichiara la scheda.
    if (o && o !== r.formato) return "formato diverso";
  }

  // Lo stile si confronta solo quando entrambi lo dichiarano: un pezzo di
  // girato vero non ha uno stile del catalogo, e scartarlo per questo
  // toglierebbe dalla libreria proprio il materiale che il CEO ha filmato.
  if (r.stile && m.style && m.style !== r.stile) return "stile diverso";

  if (r.secondi != null && m.durata_s == null) return "durata sconosciuta";
  return null;
}

// ─────────────────────────────────────────────────────────────
// Quanto una clip c'entra con quello che si sta raccontando
// ─────────────────────────────────────────────────────────────

/** Il testo su cui si cerca: titolo, tag e note pesano più del prompt. */
function testoCercabile(m: Media): { forte: string; debole: string } {
  return {
    // Quello che una persona ha scritto per ritrovarla, più le tre domande
    // con cui si cerca davvero in un archivio: chi appare, di cosa parla,
    // dove è girata. E **cosa dice**: su un talking head è il campo che la
    // ritrova, perché una clip parlata si cerca per la frase che pronuncia.
    forte: [
      m.titolo ?? "", (m.tag ?? []).join(" "), m.note ?? "",
      m.soggetto ?? "", m.angolo ?? "", m.luogo ?? "", m.copione ?? "",
    ].join(" ").trim(),
    // Il prompt: è in inglese, è lungo, ed è quasi uguale fra venti varianti
    // della stessa cosa. Aiuta, ma non decide.
    debole: (m.prompt ?? "").trim(),
  };
}

export type Candidato = {
  media: Media;
  /** 0–1: quanto c'entra con il beat. */
  punteggio: number;
  /** La clip copre tutto il beat, o ne lascia scoperta una parte. */
  copre: boolean;
  /** I secondi che restano scoperti, quando la clip è più corta del beat. */
  manca: number;
};

const PESO_FORTE = 1;
const PESO_DEBOLE = 0.45;

/** Sotto questa soglia non è un candidato: è un'altra cosa che capita di avere. */
export const SOGLIA_PERTINENZA = 0.12;

/**
 * Le clip che possono stare sotto questo beat, dalla più pertinente.
 *
 * Il punteggio è un **giudizio dichiarato, non una misura** — stessa regola
 * del punteggio dei momenti nel Clipping: ordina la lista, non decide da
 * solo. Chi monta guarda le prime e sceglie; quello che il punteggio deve
 * garantire è che la clip giusta stia fra le prime, non che sia la prima.
 *
 * Quello che NON fa: chiamare un modello. Cercare in una libreria è confronto
 * di testo, e un modello darebbe una risposta diversa a ogni chiamata sulla
 * stessa domanda — oltre a costare una chiamata per beat per clip.
 */
export function cerca(libreria: Media[], r: Richiesta): Candidato[] {
  const out: Candidato[] = [];
  for (const m of libreria) {
    if (scarto(m, r)) continue;
    const { forte, debole } = testoCercabile(m);
    const p = Math.min(
      1,
      somiglianza(r.testo, forte) * PESO_FORTE + somiglianza(r.testo, debole) * PESO_DEBOLE,
    );
    if (p < SOGLIA_PERTINENZA) continue;
    const dur = m.durata_s ?? 0;
    const serve = r.secondi ?? 0;
    out.push({
      media: m,
      punteggio: p,
      copre: serve <= 0 || dur >= serve,
      manca: serve > 0 && dur < serve ? Math.round((serve - dur) * 10) / 10 : 0,
    });
  }
  // A parità di pertinenza vince quella meno usata: rimettere in onda sempre
  // lo stesso pezzo è il modo in cui una libreria grande sembra piccola.
  return out.sort((a, b) =>
    b.punteggio - a.punteggio ||
    (a.media.usi ?? 0) - (b.media.usi ?? 0) ||
    b.media.id - a.media.id,
  );
}

// ─────────────────────────────────────────────────────────────
// Il piano: cosa c'è, cosa manca, quanto costa
// ─────────────────────────────────────────────────────────────

export type Beat = {
  idx: number;
  testo: string;
  secondi: number;
};

export type VoceDelPiano =
  | {
      idx: number;
      testo: string;
      secondi: number;
      esito: "riuso";
      media: Media;
      punteggio: number;
      /** Le altre che andavano bene: chi monta può cambiare senza rifare la ricerca. */
      alternative: Media[];
    }
  | {
      idx: number;
      testo: string;
      secondi: number;
      esito: "genera";
      /** Perché non si è riusato niente: «niente di pertinente» o il motivo vero. */
      motivo: string;
      /** Le scartate per un soffio: a volte basta allargare il formato. */
      vicine: Candidato[];
    };

export type PianoLibreria = {
  voci: VoceDelPiano[];
  riusate: number;
  daGenerare: number;
  /** I secondi coperti da materiale che esiste già. */
  secondiRiusati: number;
  costo: number;
  /** Quanto sarebbe costato generare tutto: è il numero che dice se conviene. */
  costoSenzaLibreria: number;
};

/** Sotto questa pertinenza si genera invece di riusare: una clip che non
 *  c'entra, messa sotto la voce giusta, è peggio di una clip che manca —
 *  la prima la pubblichi, la seconda la vedi. */
export const SOGLIA_RIUSO = 0.3;

/**
 * Il piano di una VSL contro la libreria: per ogni beat, cosa si riusa e cosa
 * si genera.
 *
 * Due regole che valgono più del risparmio:
 *
 *  1. **una clip non si ripete dentro la stessa ad.** Chi guarda non ricorda
 *     da dove viene un b-roll, ma si accorge benissimo di averlo già visto
 *     trenta secondi prima;
 *  2. **il riuso va guadagnato.** Sotto `SOGLIA_RIUSO` il piano dice «genera»
 *     anche se qualcosa di vagamente simile c'è: una libreria che riempie i
 *     buchi con quello che ha produce un'ad che non racconta niente, e la
 *     differenza fra le due la si paga in conversioni, non in euro.
 */
export function pianoLibreria(
  beats: Beat[],
  libreria: Media[],
  opts: {
    formato?: Orientamento | null;
    stile?: string | null;
    voceFuoriCampo?: boolean;
    pubblica?: boolean;
    /** Quanto costa generare una clip, per dire il conto prima di premere. */
    costoClip?: number;
  } = {},
): PianoLibreria {
  const presi: number[] = [];
  const voci: VoceDelPiano[] = [];
  const costoClip = opts.costoClip ?? 0;

  for (const b of beats) {
    const r: Richiesta = {
      testo: b.testo,
      secondi: b.secondi,
      formato: opts.formato ?? null,
      stile: opts.stile ?? null,
      voceFuoriCampo: opts.voceFuoriCampo !== false,
      pubblica: opts.pubblica,
      esclusi: presi,
    };
    const candidati = cerca(libreria, r);
    const buono = candidati.find((c) => c.copre && c.punteggio >= SOGLIA_RIUSO);

    if (buono) {
      presi.push(buono.media.id);
      voci.push({
        idx: b.idx, testo: b.testo, secondi: b.secondi,
        esito: "riuso", media: buono.media, punteggio: buono.punteggio,
        alternative: candidati
          .filter((c) => c.media.id !== buono.media.id && c.copre && c.punteggio >= SOGLIA_RIUSO)
          .slice(0, 3)
          .map((c) => c.media),
      });
      continue;
    }

    // Il motivo si dichiara sempre, e sono due cose diverse: «non ho niente
    // che parli di questo» e «ce l'ho ma è più corto del beat». La seconda si
    // risolve senza pagare niente, spostando un taglio.
    const corta = candidati.find((c) => !c.copre && c.punteggio >= SOGLIA_RIUSO);
    const motivo = corta
      ? `ce n'è una pertinente ma copre ${corta.media.durata_s ?? 0}s su ${b.secondi}s: mancano ${corta.manca}s`
      : candidati.length === 0
        ? "niente di pertinente in libreria"
        : `niente sopra la soglia di riuso (la migliore è ${(candidati[0].punteggio * 100).toFixed(0)}%)`;

    voci.push({
      idx: b.idx, testo: b.testo, secondi: b.secondi,
      esito: "genera", motivo, vicine: candidati.slice(0, 3),
    });
  }

  const riusate = voci.filter((v) => v.esito === "riuso").length;
  return {
    voci,
    riusate,
    daGenerare: voci.length - riusate,
    secondiRiusati: voci.filter((v) => v.esito === "riuso").reduce((s, v) => s + v.secondi, 0),
    costo: Math.round((voci.length - riusate) * costoClip * 100) / 100,
    costoSenzaLibreria: Math.round(voci.length * costoClip * 100) / 100,
  };
}

/**
 * La scelta di una persona sopra il piano, scena per scena.
 *
 * Il piano propone; chi monta decide. Per ogni beat: un **id** di libreria
 * («usa questa») oppure `"genera"` («la faccio nuova, anche se c'è»). Le
 * scelte non passano per fiducia: arrivano dal browser, quindi ogni clip
 * scelta ripassa dagli stessi filtri del piano (`scarto`) — una clip che
 * parla sotto una voce fuori campo resta fuori anche se l'hai cliccata, e lo
 * si dice — e la stessa clip non può coprire due beat.
 *
 * I beat senza scelta tengono la proposta del piano, ma senza rubare una clip
 * che una persona ha assegnato a un altro beat: le scelte vengono prima.
 */
export function pianoConScelte(
  piano: PianoLibreria,
  scelte: Record<number, number | "genera">,
  libreria: Media[],
  opts: {
    formato?: Orientamento | null; stile?: string | null;
    voceFuoriCampo?: boolean; pubblica?: boolean; costoClip?: number;
  } = {},
): PianoLibreria & { avvisi: string[] } {
  const avvisi: string[] = [];
  const perId = new Map(libreria.map((m) => [m.id, m]));
  const presi = new Set<number>();
  const decise = new Map<number, VoceDelPiano>();

  // 1) Le scelte esplicite, in ordine di beat.
  for (const v of piano.voci) {
    const sc = scelte[v.idx];
    if (sc === undefined) continue;
    if (sc === "genera") {
      decise.set(v.idx, { idx: v.idx, testo: v.testo, secondi: v.secondi, esito: "genera", motivo: "scelta tua: si fa nuova", vicine: [] });
      continue;
    }
    const m = perId.get(Number(sc));
    const perche = m
      ? scarto(m, {
          testo: v.testo, secondi: null, formato: opts.formato ?? null, stile: opts.stile ?? null,
          voceFuoriCampo: opts.voceFuoriCampo !== false, pubblica: opts.pubblica, esclusi: [...presi],
        })
      : "non è una clip";
    if (!m || perche) {
      avvisi.push(`Scena ${v.idx}: la clip scelta non può stare qui (${m ? perche : "non è più in libreria"}), resta la proposta del piano.`);
      continue;
    }
    presi.add(m.id);
    decise.set(v.idx, { idx: v.idx, testo: v.testo, secondi: v.secondi, esito: "riuso", media: m, punteggio: 1, alternative: [] });
  }

  // 2) Le proposte del piano per gli altri beat, senza doppioni.
  const voci: VoceDelPiano[] = piano.voci.map((v) => {
    const d = decise.get(v.idx);
    if (d) return d;
    if (v.esito === "riuso" && presi.has(v.media.id)) {
      const alt = v.alternative.find((a) => !presi.has(a.id));
      if (alt) { presi.add(alt.id); return { ...v, media: alt, alternative: v.alternative.filter((a) => a.id !== alt.id) }; }
      return { idx: v.idx, testo: v.testo, secondi: v.secondi, esito: "genera", motivo: "la clip proposta l'hai messa su un'altra scena", vicine: [] };
    }
    if (v.esito === "riuso") presi.add(v.media.id);
    return v;
  });

  const riusate = voci.filter((v) => v.esito === "riuso").length;
  const costoClip = opts.costoClip ?? 0;
  return {
    voci, riusate, avvisi,
    daGenerare: voci.length - riusate,
    secondiRiusati: voci.filter((v) => v.esito === "riuso").reduce((t, v) => t + v.secondi, 0),
    costo: Math.round((voci.length - riusate) * costoClip * 100) / 100,
    costoSenzaLibreria: Math.round(voci.length * costoClip * 100) / 100,
  };
}

// ─────────────────────────────────────────────────────────────
// La scheda: cosa manca per poterla usare
// ─────────────────────────────────────────────────────────────

/**
 * Cosa manca a un file per essere utilizzabile in un piano.
 *
 * Una libreria mente in un modo solo: sembra piena e non si può pescare.
 * Questi tre buchi sono quelli che la rendono impescabile, e si dicono nella
 * card — non si scoprono quando il piano salta il beat senza spiegare.
 */
export function cosaManca(m: Media): string[] {
  const buchi: string[] = [];
  if (m.kind === "video" && m.durata_s == null) buchi.push("la durata");
  if (m.kind === "video" && m.parlato == null) buchi.push("se qualcuno parla");
  if (!orientamento(m.larghezza, m.altezza)) buchi.push("il formato");
  if (!(m.titolo ?? "").trim() && (m.tag ?? []).length === 0) buchi.push("un titolo o dei tag");
  return buchi;
}

/**
 * I tag che si deducono da quello che già sappiamo, senza chiedere niente a
 * nessuno.
 *
 * Non sostituiscono i tag scritti a mano: li **precedono**, perché una
 * libreria che nasce con zero tag non viene mai riempita a mano. Sono poveri
 * di proposito — solo ciò che è scritto nei dati, mai interpretazioni del
 * prompt: un tag sbagliato è peggio di un tag mancante, perché la ricerca ci
 * crede.
 */
export function tagDedotti(m: Media & { shot?: string | null; beat?: string | null }): string[] {
  const t = new Set<string>();
  if (m.parlato === false) t.add("muta");
  if (m.parlato === true) t.add("parlata");
  if (m.shot === "prodotto") t.add("prodotto");
  if (m.beat) t.add(String(m.beat).toLowerCase());
  if (m.style) t.add(String(m.style).toLowerCase());
  if (m.source === "upload") t.add("girata");
  const o = orientamento(m.larghezza, m.altezza);
  if (o) t.add(o);
  return [...t];
}
