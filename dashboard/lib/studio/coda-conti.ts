/**
 * Le decisioni della coda. File **puro**: nessuna query, nessun I/O.
 *
 * Oggi la coda non esiste: «Genera tutto» è un ciclo `for` dentro il BROWSER
 * che spara una POST per scena e poi aspetta con un `setTimeout`. Tre
 * conseguenze, tutte misurate sui dati veri:
 *
 * 1. **chiudere la scheda ferma il lavoro.** Le generazioni già partite
 *    arrivano — il callback del fornitore le raccoglie — ma le successive non
 *    partono mai. Un'ad da 28 scene lasciata a metà è un'ad da rifare a mano;
 * 2. **la pazienza del batch è 4 minuti** (40 attese da 6 secondi), ma il 3,9%
 *    delle immagini ci mette di più, e la più lenta ha impiegato **19 minuti**.
 *    Quelle scene passano alla fase clip senza il frame iniziale e vengono
 *    saltate: la scena resta vuota e nessuno dice perché;
 * 3. **nessun limite di concorrenza.** Il picco misurato è di **22 job in volo
 *    insieme**: tutti prenotano budget insieme, tutti interrogano il fornitore
 *    insieme, e il polling che li chiude è un ciclo sequenziale che con 22 job
 *    fa 22 chiamate HTTP in fila dentro una sola richiesta.
 *
 * Qui dentro c'è la matematica di una coda che vive sul server: quanti posti
 * sono liberi, di chi è il turno, cosa si prende, quando si riprova.
 */

// ─────────────────────────────────────────────────────────────
// Quanti ne possono volare insieme
// ─────────────────────────────────────────────────────────────

/**
 * Il tetto di concorrenza per brand.
 *
 * Non è un numero tondo scelto a caso: con mediana 41s per un'immagine e 111s
 * per una clip, sei in volo tengono il fornitore occupato senza che la coda
 * diventi una raffica. Più alto non finisce prima — il collo di bottiglia è il
 * fornitore, non noi — e peggiora tutto il resto: il polling si allunga, il
 * budget si prenota tutto insieme, e un errore sistemico si moltiplica per
 * ventidue prima che qualcuno se ne accorga.
 */
export const IN_VOLO_PER_BRAND = 6;

/** Il tetto complessivo: protegge il conto del fornitore, che è uno solo. */
export const IN_VOLO_TOTALE = 18;

export type Posti = {
  /** quanti se ne possono avviare adesso per questo brand */
  liberi: number;
  motivo: "ok" | "tetto_brand" | "tetto_totale";
};

/**
 * Quanti posti restano per questo brand.
 *
 * Il minimo fra i due tetti, mai negativo. Il motivo si restituisce perché
 * «la coda non avanza» e «la coda non avanza PER TE» sono due messaggi
 * diversi: il primo si aspetta, il secondo si capisce.
 */
export function posti(inVoloBrand: number, inVoloTotale: number): Posti {
  const perBrand = IN_VOLO_PER_BRAND - inVoloBrand;
  const perTutti = IN_VOLO_TOTALE - inVoloTotale;
  const liberi = Math.max(0, Math.min(perBrand, perTutti));
  return {
    liberi,
    motivo: liberi > 0 ? "ok" : perBrand <= 0 ? "tetto_brand" : "tetto_totale",
  };
}

// ─────────────────────────────────────────────────────────────
// Di chi è il turno
// ─────────────────────────────────────────────────────────────

export type VoceCoda = {
  id: number;
  brand: string;
  progetto: number | null;
  tipo: "image" | "video";
  /** più basso = prima. L'ordine dentro un progetto è quello delle scene */
  ordine: number;
  tentativi: number;
  /** quando si può riprovare, ISO. null = subito */
  riprova_dopo: string | null;
};

/**
 * Le prossime da avviare, a giro equo fra i brand.
 *
 * **Un cliente che accoda cento statiche non deve mettere in attesa gli altri.**
 * Con una coda in ordine di arrivo il primo che preme prende tutta la capacità,
 * e gli altri aspettano il suo comodo: non è un problema teorico — un lotto di
 * statiche è esattamente questo, e il sistema li produce a decine.
 *
 * Il giro è **round-robin sui brand**: si prende una voce per brand a rotazione
 * finché ci sono posti. Dentro il brand vale l'ordine — che per un progetto è
 * l'ordine delle scene, così le prime arrivano prima e si vede subito se il
 * risultato è quello giusto.
 */
export function prossime(
  coda: VoceCoda[],
  postiPerBrand: Map<string, number>,
  adesso: string,
  /**
   * La corsia preferenziale (piano C): questi brand vengono serviti PRIMA a
   * ogni giro del round-robin. Non è un sorpasso totale — il giro resta un
   * giro e ogni brand prende al massimo i suoi posti — è l'ordine dentro il
   * giro: quando i posti globali sono meno dei pretendenti, la corsia decide
   * chi entra e chi aspetta il prossimo evento.
   */
  prioritari: ReadonlySet<string> = new Set(),
): VoceCoda[] {
  const pronte = coda
    .filter((v) => !v.riprova_dopo || v.riprova_dopo <= adesso)
    .sort((a, b) => a.ordine - b.ordine || a.id - b.id);

  const perBrand = new Map<string, VoceCoda[]>();
  for (const v of pronte) {
    const l = perBrand.get(v.brand) ?? [];
    l.push(v);
    perBrand.set(v.brand, l);
  }

  // I brand si girano in ordine alfabetico e non per «chi ha accodato prima»:
  // deve essere deterministico, o due giri consecutivi darebbero due ordini
  // diversi e la stessa coda sembrerebbe muoversi a caso. La corsia sta
  // DENTRO il determinismo: prima i prioritari (alfabetici), poi gli altri.
  const brands = [...perBrand.keys()].sort((a, b) => {
    const pa = prioritari.has(a) ? 0 : 1;
    const pb = prioritari.has(b) ? 0 : 1;
    return pa - pb || (a < b ? -1 : a > b ? 1 : 0);
  });
  const scelte: VoceCoda[] = [];
  const rimasti = new Map(brands.map((b) => [b, postiPerBrand.get(b) ?? 0]));

  let mosso = true;
  while (mosso) {
    mosso = false;
    for (const b of brands) {
      const posti_ = rimasti.get(b) ?? 0;
      const lista = perBrand.get(b) ?? [];
      if (posti_ <= 0 || lista.length === 0) continue;
      scelte.push(lista.shift()!);
      rimasti.set(b, posti_ - 1);
      mosso = true;
    }
  }
  return scelte;
}

// ─────────────────────────────────────────────────────────────
// Quando si riprova
// ─────────────────────────────────────────────────────────────

export const TENTATIVI_MAX = 3;

/** Quanto si ferma un brand quando il conto del fornitore è a secco. */
export const SOSPENSIONE_CREDITI_S = 30 * 60;

export type Riprova =
  | { azione: "riprova"; fra: number; tentativo: number }
  | { azione: "sospendi"; fra: number; motivo: string }
  | { azione: "arrenditi"; motivo: string };

/**
 * Cosa fare dopo un fallimento.
 *
 * TRE famiglie di errore, e trattarle uguale è il modo di sprecare soldi o
 * tempo:
 *
 * - **transitorio** — il fornitore è occupato, la rete è caduta, un 5xx. Si
 *   riprova con attesa crescente (30s, 2min, 8min): il quadruplo ogni volta,
 *   perché se il problema dura, insistere ogni trenta secondi non lo risolve e
 *   intanto tiene occupato un posto;
 * - **crediti finiti** — riprovare SUBITO non li fa tornare, ma una ricarica
 *   sì: la voce non muore, il BRAND si sospende per mezz'ora. È la differenza
 *   fra «ricarichi e la coda riparte da sola» e ventotto righe fallite da
 *   riaccodare a mano — che è esattamente il grappolo di errori identici che
 *   questa coda esiste per eliminare;
 * - **definitivo** — modello inesistente, prompt rifiutato, chiave sbagliata.
 *   Riprovare non cambia niente: cambia solo il momento in cui te lo dice.
 *
 * Il tetto di tre tentativi non è prudenza generica: una generazione che
 * fallisce tre volte con lo stesso errore è un problema di configurazione, e
 * la quarta costa soldi per confermarlo.
 */
export function riprova(errore: string, tentativiFatti: number): Riprova {
  const e = errore.toLowerCase();

  // Prima dei definitivi: «insufficient credits» contiene parole che
  // sembrerebbero definitive, ma una ricarica lo risolve.
  //
  // La sospensione però ha un tetto: otto giri da mezz'ora sono quattro ore
  // di conto a secco, e a quel punto la ricarica non sta arrivando — tenere
  // la voce «in attesa» per sempre sarebbe la scena che gira all'infinito,
  // solo spostata nella coda.
  if (/credit|insufficient|balance|quota|not enough|top.?up/.test(e)) {
    if (tentativiFatti >= 8) {
      return { azione: "arrenditi", motivo: "il conto del fornitore è rimasto a secco per ore: ricarica e riaccoda" };
    }
    return { azione: "sospendi", fra: SOSPENSIONE_CREDITI_S, motivo: "il conto del fornitore è a secco: si riprova dopo la ricarica" };
  }

  const definitivo =
    /model|not found|unsupported|invalid|rifiut|policy|safety/.test(e) ||
    /unauthor|forbidden|401|403/.test(e);
  if (definitivo) return { azione: "arrenditi", motivo: "errore che non cambia riprovando" };

  const tentativo = tentativiFatti + 1;
  if (tentativo > TENTATIVI_MAX) {
    return { azione: "arrenditi", motivo: `${TENTATIVI_MAX} tentativi falliti con lo stesso esito` };
  }
  // 30s, 120s, 480s: il quadruplo ogni volta.
  return { azione: "riprova", fra: 30 * 4 ** (tentativo - 1), tentativo };
}

// ─────────────────────────────────────────────────────────────
// Cosa si accoda, e quando una voce è pronta
// ─────────────────────────────────────────────────────────────

export type TipoVoce = "immagine" | "video" | "lipsync";

export type ScenaCoda = {
  id: number;
  idx: number;
  prompt: string | null;
  /**
   * Cosa si vede, scritto a mano. Su un INSERTO è l'unico testo che esiste:
   * un b-roll non ha battuta, e chi lo aggiunge dallo Storyboard scrive lì.
   */
  direttive?: string | null;
  start_image_url: string | null;
  video_url: string | null;
  status: string | null;
  /** l'inserto b-roll porta l'indice della madre: serve a metterlo DOPO di lei */
  parent_scene_id?: number | null;
};

/**
 * La regia con cui si gira questa scena.
 *
 * Su una battuta è `prompt` e basta. Su un INSERTO vale anche `direttive`,
 * perché è lì che finisce quello che scrivi nel riquadro B-ROLL: gli inserti
 * aggiunti a mano nascevano senza `prompt`, quindi il piano li scartava come
 * «scene senza regia» e «Genera tutto» li saltava **in silenzio** — l'ad
 * usciva senza gli inserti e niente lo diceva.
 */
export function regiaScena(s: Pick<ScenaCoda, "prompt" | "direttive" | "parent_scene_id">): string {
  const p = (s.prompt ?? "").trim();
  if (p) return p;
  return s.parent_scene_id ? (s.direttive ?? "").trim() : "";
}

/**
 * Cosa serve a un progetto, scena per scena.
 *
 * È la stessa decisione che «Genera tutto» prendeva nel browser, resa pura e
 * quindi provabile: immagine dove manca il frame, clip dove manca la clip,
 * ridoppio dove la variante ha lasciato una scena in `ritocco`.
 *
 * L'ordine codifica le ondate senza bisogno di ondate: le immagini stanno
 * prima (idx), le clip dopo (1000+idx), i ridoppi in fondo (2000+idx) —
 * costano un sesto di una clip nuova, quindi il budget deve arrivarci. La
 * clip di una scena il cui frame non è ancora arrivato non parte comunque:
 * lo dice `prontaPerAvvio`, non la posizione in coda.
 */
export function pianoAccodamento(
  scene: ScenaCoda[],
  /**
   * Le scene con una generazione GIÀ in volo, per tipo: non si riaccodano.
   * Il piano guardava solo `start_image_url`/`video_url`, e un secondo
   * «Genera tutto» — o due schede aperte — mentre un frame era ancora in
   * generazione metteva in coda un secondo frame per la stessa scena: doppio
   * addebito, e vinceva l'ultimo a scrivere l'URL.
   */
  inVolo: { immagine?: Set<number>; video?: Set<number> } = {},
): { scene_id: number; tipo: TipoVoce; ordine: number }[] {
  const voci: { scene_id: number; tipo: TipoVoce; ordine: number }[] = [];
  const frameInVolo = inVolo.immagine ?? new Set<number>();
  const clipInVolo = inVolo.video ?? new Set<number>();
  for (const s of scene) {
    const conRegia = regiaScena(s) !== "";
    if (s.status === "ritocco") {
      // La scena di una variante: la clip c'è e dice le parole di prima.
      // Col ridoppio già in volo la scena RESTA in `ritocco` (vedi
      // stato-scena.ts: sembrarebbe pronta a metà lavoro), quindi è il volo a
      // dire che non va riaccodato — o se ne pagherebbe un secondo.
      if (!clipInVolo.has(s.id)) voci.push({ scene_id: s.id, tipo: "lipsync", ordine: 2000 + s.idx });
      continue;
    }
    if (!conRegia) continue; // senza regia non c'è niente da girare: si salta, come nel batch
    // Un inserto porta l'indice della MADRE — illustra quella battuta, non ne
    // occupa una propria — quindi a parità di indice finirebbe alla pari con
    // lei. Mezzo posto dopo: se i crediti finiscono a metà batch è meglio
    // avere il parlato senza inserti che gli inserti senza parlato.
    const pos = s.idx + (s.parent_scene_id ? 0.5 : 0);
    // Una scena che ha già la clip non ha bisogno del frame: il frame serve
    // solo a far PARTIRE una clip. Le scene riprese dalla libreria (voce fuori
    // campo, inserti) arrivano con la clip e senza frame, e «Genera tutto»
    // pagava un'immagine che nessuno avrebbe usato.
    if (!s.start_image_url && !s.video_url && !frameInVolo.has(s.id)) voci.push({ scene_id: s.id, tipo: "immagine", ordine: pos });
    if (!s.video_url && !clipInVolo.has(s.id)) voci.push({ scene_id: s.id, tipo: "video", ordine: 1000 + pos });
  }
  return voci;
}

export type Pronta =
  | { esito: "avvia" }
  | { esito: "aspetta"; motivo: string }
  | { esito: "inutile"; motivo: string };

/**
 * Questa voce si può avviare ADESSO?
 *
 * La coda accoda tutto subito — anche la clip di una scena che non ha ancora
 * il frame — e la dipendenza si risolve qui, al momento dell'avvio, guardando
 * lo stato VERO della scena. È quello che rende il «Genera tutto» a scheda
 * chiusa possibile: quando il frame arriva, la clip parte da sola.
 *
 * `inutile` non è un errore: il risultato esiste già (un doppio click, un
 * frame generato a mano nel frattempo). Si chiude la voce senza spendere.
 */
export function prontaPerAvvio(tipo: TipoVoce, s: Pick<ScenaCoda, "start_image_url" | "video_url" | "status">): Pronta {
  if (tipo === "immagine") {
    if (s.start_image_url) return { esito: "inutile", motivo: "il frame c'è già" };
    if (s.video_url) return { esito: "inutile", motivo: "la clip c'è già: il frame non serve" };
    return { esito: "avvia" };
  }
  if (tipo === "video") {
    if (s.video_url) return { esito: "inutile", motivo: "la clip c'è già" };
    if (!s.start_image_url) return { esito: "aspetta", motivo: "manca il frame iniziale" };
    return { esito: "avvia" };
  }
  // lipsync
  return s.status === "ritocco"
    ? { esito: "avvia" }
    : { esito: "inutile", motivo: "la scena non è più in ritocco" };
}

/** Quanto si aspetta un frame che non arriva prima di dichiarare persa la clip. */
export const ATTESA_FRAME_MAX_S = 40 * 60;

/**
 * Una voce che aspetta da troppo non aspetta: è persa, e va detto.
 *
 * Quaranta minuti perché la generazione più lenta mai misurata ne ha
 * impiegati diciannove: il doppio del caso peggiore osservato, non un numero
 * tondo. Oltre, il frame non sta arrivando — la sua generazione è fallita o
 * non è mai partita — e una clip che «aspetta» per sempre è la stessa bugia
 * della scena che gira all'infinito in pagina.
 */
export function attesaScaduta(creataIl: string, adesso: string): boolean {
  return (new Date(adesso).getTime() - new Date(creataIl).getTime()) / 1000 > ATTESA_FRAME_MAX_S;
}

// ─────────────────────────────────────────────────────────────
// Quanto manca
// ─────────────────────────────────────────────────────────────

export type Previsione = {
  /** quante restano, in attesa o in volo */
  restano: number;
  /** secondi stimati alla fine, null quando non c'è niente su cui basarsi */
  secondi: number | null;
};

/**
 * Fra quanto finisce la coda di questo progetto.
 *
 * Con `n` da fare, `c` posti e una mediana `m` per generazione, i giri sono
 * `ceil(n / c)` e ogni giro dura `m`. È una stima grossolana di proposito: la
 * precisione non serve, serve sapere se sono due minuti o venti — sotto i due
 * minuti si aspetta guardando, sopra si chiude la scheda e si torna dopo. Ed
 * è proprio quello che oggi non si può fare.
 *
 * Senza una mediana misurata non si inventa un tempo: `null`, e la pagina
 * scrive «non lo so ancora» invece di una barra che mente.
 */
export function previsione(
  daFare: number,
  inVolo: number,
  postiTotali: number,
  medianaSecondi: number | null,
): Previsione {
  const restano = daFare + inVolo;
  if (restano === 0) return { restano: 0, secondi: 0 };
  if (medianaSecondi == null || !(medianaSecondi > 0) || postiTotali <= 0) {
    return { restano, secondi: null };
  }
  return { restano, secondi: Math.ceil(restano / postiTotali) * medianaSecondi };
}

// ─────────────────────────────────────────────────────────────
// Il pool del fornitore
// ─────────────────────────────────────────────────────────────

export type StatoPool = {
  crediti: number | null;
  /** quante generazioni medie ci stanno ancora */
  copre: number | null;
  livello: "ignoto" | "ok" | "da_ricaricare" | "quasi_finito" | "finito";
};

/**
 * Quanto regge il conto del fornitore, e quando va ricaricato.
 *
 * La soglia non è in crediti ma in **generazioni**: «restano 4.200 crediti» non
 * dice niente a nessuno, «restano 26 clip» sì. E la ricarica va chiesta PRIMA
 * del muro, non quando una generazione fallisce — perché a quel punto il
 * cliente ha già visto l'errore, e un cliente che vede «crediti insufficienti»
 * pensa che sia finito il SUO saldo.
 *
 * `costoMedio` viene misurato (`v_costo_generazione`), non dichiarato: KIE
 * ritocca il listino e un numero scritto nel codice sarebbe sbagliato dal
 * giorno dopo.
 */
export function statoPool(
  crediti: number | null,
  costoMedioCrediti: number | null,
  sogliaGenerazioni = 40,
): StatoPool {
  if (crediti == null || costoMedioCrediti == null || !(costoMedioCrediti > 0)) {
    return { crediti, copre: null, livello: "ignoto" };
  }
  const copre = Math.floor(crediti / costoMedioCrediti);
  return {
    crediti, copre,
    livello:
      copre <= 0 ? "finito"
      : copre < sogliaGenerazioni / 4 ? "quasi_finito"
      : copre < sogliaGenerazioni ? "da_ricaricare"
      : "ok",
  };
}
