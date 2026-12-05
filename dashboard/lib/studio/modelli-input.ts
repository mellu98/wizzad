// Come si costruisce l'input di UNA generazione da una riga del catalogo.
//
// Puro: nessuna query, nessun I/O. Sta separato da `models.ts` (che importa
// `server-only`) perché è la funzione che decide cosa arriva al fornitore —
// riferimenti tagliati, durata ammessa, audio nativo acceso o spento — e una
// decisione che costa crediti si verifica con le prove
// (`scripts/prova-modelli-input.ts`), non guardando i job falliti.

/** La parte della riga di catalogo che serve a costruire l'input. */
/**
 * Il motore del ridoppio (lip-sync su una clip esistente), in un posto solo.
 *
 * Era scritto a mano in cinque file, e in due era ancora quello vecchio
 * («kling/lip-sync», rifiutato dal fornitore e non più in catalogo): la stima
 * del ridoppio nel piano della variante e sul bottone dello Storyboard
 * cadeva così sempre sul numero di ripiego, senza che nessuno lo vedesse.
 */
export const MODELLO_LIPSYNC = "volcengine/video-to-video-lip-sync";

export type ModelloInput = {
  ref_field: string | null;
  ref_max: number;
  duration_field: string | null;
  duration_as_text: boolean;
  duration_min: number | null;
  duration_max: number | null;
  extra: Record<string, unknown>;
};

/**
 * Quale durata ammessa si prende, fra quelle che il motore dichiara.
 *
 * `parla` è tutto: una battuta non si taglia (si sale), una clip muta non si
 * allunga (si va alla più vicina, e a parità si scende).
 */
export function durataAmmessa(ammesse: number[], chiesta: number, parla: boolean): number {
  const ord = [...ammesse].sort((a, b) => a - b);
  if (!ord.length) return chiesta;
  if (parla) return ord.find((v) => v >= chiesta) ?? ord[ord.length - 1];
  return ord.reduce((best, v) =>
    Math.abs(v - chiesta) < Math.abs(best - chiesta) ? v : best, ord[0]);
}

/**
 * Costruisce l'input della richiesta secondo la mappatura del modello.
 *
 * È il punto in cui si evita l'errore silenzioso più caro di tutti: se un
 * modello non accetta riferimenti e noi ne passiamo, i riferimenti vengono
 * ignorati e l'avatar cambia faccia senza che nessuno se ne accorga. Qui la
 * cosa viene dichiarata a chi chiama.
 */
export function costruisciInput(m: ModelloInput, opts: {
  prompt: string;
  aspectRatio?: string;
  riferimenti?: string[];
  durata?: number;
  /**
   * Il seme dell'avatar. A parità di prompt e riferimenti, un seme fisso
   * riduce la varianza fra due generazioni: è la terza gamba della coerenza,
   * dopo le foto e la carta d'identità. Fino a qui `studio_avatars.seed` era
   * una colonna che nessuno leggeva.
   */
  seed?: string | null;
  /**
   * L'audio NATIVO del motore video: la voce e i rumori che il modello
   * inventa. Vale solo per una clip che parla e resta con la sua voce; in
   * tutti gli altri casi — muta, inserto, doppiata (la voce la mette
   * ElevenLabs e il lip-sync la sostituisce) — si paga un audio che si
   * butta. Misurato: Kling 3.0 con audio costa ~20 crediti/s, senza ~7.
   * `undefined` = come dice il catalogo (`extra`).
   */
  audioNativo?: boolean;
  /**
   * La clip parla (default: sì). Decide come si sceglie fra le durate
   * ammesse dal motore: chi parla non si taglia, chi tace non si allunga.
   */
  parla?: boolean;
  /**
   * I personaggi registrati presso il fornitore (Gemini Omni: `character_ids`,
   * creati con `/api/v1/omni/character/create`): volto e voce fissati una
   * volta, richiamati in ogni clip. Entrano solo se il catalogo dichiara come
   * si chiama il campo (`extra.character_field`) e fino a `extra.character_max`;
   * quelli che non ci stanno si dichiarano, come i riferimenti.
   */
  personaggi?: string[];
}): {
  input: Record<string, unknown>;
  riferimentiUsati: number;
  riferimentiIgnorati: number;
  personaggiIgnorati: number;
} {
  const input: Record<string, unknown> = { prompt: opts.prompt };
  if (opts.aspectRatio) input.aspect_ratio = opts.aspectRatio;

  const rif = (opts.riferimenti ?? []).filter(Boolean);
  let usati = 0;
  if (m.ref_field && m.ref_max > 0 && rif.length) {
    const tagliati = rif.slice(0, m.ref_max);
    input[m.ref_field] = tagliati;
    usati = tagliati.length;
  }

  if (opts.durata && m.duration_field) {
    // La durata si stringe nell'intervallo del motore: Kling accetta 3-15s,
    // le scene fino a 30. Fuori intervallo il provider fallirebbe comunque —
    // ma dopo aver prenotato il budget e pagato l'attesa.
    let d = Math.round(opts.durata);
    if (m.duration_min != null) d = Math.max(d, m.duration_min);
    if (m.duration_max != null) d = Math.min(d, m.duration_max);
    // Alcuni motori accettano solo certe durate (Wan: 5, 10, 15; Hailuo:
    // 6, 10): `extra.duration_values` le dichiara, e quale si prende dipende
    // da una cosa sola — se la clip PARLA.
    //
    // Una clip che parla prende la prima ammessa che copre la battuta: più
    // corta taglia la frase, più lunga lascia silenzio, e fra le due il
    // silenzio si monta. Una clip MUTA non ha nessuna frase da tagliare, e
    // i secondi in più non restano vuoti: il modello li riempie inventando.
    // Misurato su un'ad intera (progetto 66, 20 clip su 26 allungate dallo
    // snapping): è lì che il volto deriva, che la macro esce dal soggetto,
    // che le monete diventano biscotti. Quindi muta → la più vicina, e a
    // parità si scende: un secondo da coprire in montaggio costa meno di
    // quattro secondi di invenzione.
    const ammesse = Array.isArray(m.extra?.duration_values)
      ? (m.extra.duration_values as unknown[]).map(Number).filter((n) => Number.isFinite(n)).sort((a, b) => a - b)
      : [];
    if (ammesse.length) d = durataAmmessa(ammesse, d, opts.parla !== false);
    input[m.duration_field] = m.duration_as_text ? String(d) : d;
  }

  // Il seme entra solo se il modello dichiara di accettarlo: `extra.seed_field`
  // dice come si chiama il campo da quel fornitore. Senza dichiarazione non si
  // manda niente — un campo sconosciuto fa rifiutare la richiesta, e il rifiuto
  // arriva prima che il job esista.
  const campoSeed = typeof m.extra?.seed_field === "string" ? m.extra.seed_field : null;
  if (campoSeed && opts.seed != null && String(opts.seed).trim() !== "") {
    const n = Number(opts.seed);
    input[campoSeed] = Number.isFinite(n) ? n : String(opts.seed);
  }

  // I personaggi del fornitore: stessa regola del seme. Senza
  // `extra.character_field` non parte niente, e chi chiama lo sa dal conto
  // degli ignorati — un volto che sparisce in silenzio è l'errore più caro.
  const campoPersonaggi = typeof m.extra?.character_field === "string" ? m.extra.character_field : null;
  const pers = (opts.personaggi ?? []).filter(Boolean);
  let personaggiUsati = 0;
  if (campoPersonaggi && pers.length) {
    const max = Number(m.extra?.character_max);
    const tagliati = pers.slice(0, Number.isFinite(max) && max > 0 ? max : pers.length);
    input[campoPersonaggi] = tagliati;
    personaggiUsati = tagliati.length;
  }

  // `extra` va applicato PER ULTIMO, non per primo.
  //
  // Prima veniva sparso all'inizio e ogni campo calcolato qui lo sovrascriveva:
  // un modello che chiama il formato `image_size` invece di `aspect_ratio` non
  // aveva modo di dirlo, e si ritrovava un `aspect_ratio` che ignora e nessun
  // `image_size`. È lo stesso errore silenzioso di `ref_field`, che era già
  // costato un avatar con la faccia diversa a ogni scena.
  // `seed_field` è metadato NOSTRO, non un parametro del fornitore: dice come
  // si chiama il campo del seme, e mandarlo farebbe rifiutare la richiesta.
  const {
    seed_field: _ignora, audio_field: _ignora2, duration_values: _ignora3,
    character_field: _ignora4, character_max: _ignora5,
    ...extraVero
  } = (m.extra ?? {}) as Record<string, unknown>;
  Object.assign(input, extraVero);

  // L'interruttore dell'audio nativo va DOPO `extra`, perché `extra` porta il
  // default del catalogo (Kling: `sound: true`) e qui decide la scena. Solo
  // se il motore dichiara come si chiama (`extra.audio_field`: Kling `sound`,
  // Wan `audio`, Seedance `generate_audio`): un campo inventato fa rifiutare
  // la richiesta prima che il job esista.
  const campoAudio = typeof m.extra?.audio_field === "string" ? m.extra.audio_field : null;
  if (campoAudio && opts.audioNativo != null) input[campoAudio] = opts.audioNativo;

  return {
    input, riferimentiUsati: usati, riferimentiIgnorati: rif.length - usati,
    personaggiIgnorati: pers.length - personaggiUsati,
  };
}

/** La parte della riga di catalogo che serve a scegliere il motore. */
export type CandidatoSilenzioso = {
  id: number;
  model_id: string;
  label: string;
  enabled: boolean;
  extra: Record<string, unknown> | null;
};

/**
 * Il motore silenzioso, quando conviene.
 *
 * Misurato il 09/09/2026: Kling 3.0 con audio ~20 crediti/s, Wan 2.6 Flash
 * ~4 crediti/s (job 887, 716×1284, movimento fedele al frame). Dove l'audio
 * del motore si butta comunque — scena muta, inserto b-roll, voce fuori
 * campo — pagare Kling è pagare cinque volte per la stessa clip.
 *
 * Quattro confini, tutti dichiarati:
 * - la scelta esplicita vince sempre: un modello richiesto o impostato
 *   sull'ad (`video_model_id`) non si scavalca;
 * - una clip che PARLA resta sul motore che parla, anche se sarà doppiata:
 *   il lip-sync sostituisce voce e labbra su una recitazione che Kling fa
 *   bene, e nessuno l'ha ancora misurato su Wan;
 * - una clip che porta un'IDENTITÀ da tenere — un personaggio dichiarato,
 *   con un volto che deve restare lo stesso da una clip all'altra — resta
 *   sul motore caro. Misurato sull'ad 66: su 14 clip con un personaggio in
 *   campo il volto derivava verso un altro volto dentro la stessa clip, e
 *   una deriva si scopre in montaggio, cioè dopo aver pagato tutte le clip.
 *   Il quinto del prezzo vale su un prodotto, un inserto, un'anatomia: dove
 *   non c'è nessuno da riconoscere;
 * - il candidato lo dice il catalogo (`extra.ruolo = "silenzioso"`), non un
 *   id scritto qui: un motore che cambia nome cambia in una riga di tabella.
 */
export function motoreSilenzioso(opts: {
  /** la scena ha una battuta E non è muta */
  parla: boolean;
  /** è una scena figlia (inserto b-roll) */
  inserto: boolean;
  /** un modello richiesto o impostato sull'ad */
  scelto: boolean;
  /** in campo c'è un personaggio dichiarato: un volto che deve restare uguale */
  identita?: boolean;
  candidati: CandidatoSilenzioso[];
}): { usa: false; motivo: string } | { usa: true; modello: CandidatoSilenzioso; motivo: string } {
  if (opts.scelto) return { usa: false, motivo: "modello scelto sull'ad" };
  if (opts.parla && !opts.inserto) return { usa: false, motivo: "la clip parla" };
  // Un inserto è per definizione senza volto (la regola dei b-roll: in un
  // inserto il volto non si eredita), quindi l'identità non lo riguarda.
  if (opts.identita && !opts.inserto) return { usa: false, motivo: "in campo c'è un personaggio da tenere uguale" };
  const c = opts.candidati.find((m) => m.enabled && m.extra?.ruolo === "silenzioso");
  if (!c) return { usa: false, motivo: "nessun motore silenzioso nel catalogo" };
  const perche = opts.inserto ? "inserto b-roll" : "scena senza parlato";
  return { usa: true, modello: c, motivo: `${perche}: l'audio del motore si butterebbe, ${c.label} costa un quinto` };
}

// ── La presa parlata: un'immagine che parla su una voce già incisa ─────────

/**
 * Il motore della presa parlata quando nessuno ne chiede un altro: InfiniTalk,
 * audio-driven, labiale vero sulla voce del brand.
 */
export const MODELLO_PARLANTE = "infinitalk/from-audio";

/** La parte della riga di catalogo che serve alla presa parlata. */
export type ModelloParlante = {
  model_id: string;
  ref_field: string | null;
  duration_min: number | null;
  duration_max: number | null;
  prompt_max: number | null;
  extra: Record<string, unknown> | null;
};

/**
 * Fa parlare un'immagine su un audio dato?
 *
 * Lo dice il catalogo (`extra.ruolo = "parlante"`), come per il motore
 * silenzioso: un motore nuovo entra con una riga, non con un if. InfiniTalk lo
 * è per nome perché è il motore di sempre e la sua riga non si tocca. Un motore
 * che non lo è, messo al posto della voce, partirebbe senza audio: il fornitore
 * lo rifiuta, ma dopo la prenotazione.
 */
export function eParlante(m: { model_id: string; extra: Record<string, unknown> | null }): boolean {
  return m.model_id === MODELLO_PARLANTE || m.extra?.ruolo === "parlante";
}

/**
 * Quanti caratteri di prompt arrivano al motore parlante.
 *
 * InfiniTalk ne prende 5000 da sempre: la sua riga dice 2500, ma la presa
 * lunga non l'ha mai letta, e leggerla adesso cambierebbe le prese che girano
 * oggi. Gli altri dicono il loro in `prompt_max` (OmniHuman 300: oltre, il
 * fornitore rifiuta tutto).
 */
export function tettoPromptParlante(m: Pick<ModelloParlante, "model_id" | "prompt_max">): number {
  if (m.model_id === MODELLO_PARLANTE) return 5000;
  return m.prompt_max && m.prompt_max > 0 ? m.prompt_max : 5000;
}

const secondi = (n: number) => String(Number(n.toFixed(2))).replace(".", ",");

/**
 * La voce dura quanto il motore accetta? `null` se sì, altrimenti il perché.
 *
 * Si chiede PRIMA di prenotare: un audio fuori misura il fornitore lo rifiuta
 * comunque, ma dopo aver bloccato il budget. I limiti sono della riga
 * (`duration_min`, `duration_max`): InfiniTalk non ne dichiara, e per lui non
 * cambia niente.
 */
export function durataFuoriLimiti(
  m: Pick<ModelloParlante, "duration_min" | "duration_max">,
  durata: number,
  nome = "Questo motore",
): string | null {
  if (m.duration_min != null && durata < m.duration_min) {
    return `${nome} vuole una voce di almeno ${secondi(m.duration_min)} s, questa ne dura ${secondi(durata)}.`;
  }
  if (m.duration_max != null && durata > m.duration_max) {
    return `${nome} accetta una voce fino a ${secondi(m.duration_max)} s, questa ne dura ${secondi(durata)}.`;
  }
  return null;
}

/**
 * Il corpo della richiesta di una presa parlata.
 *
 * InfiniTalk ha il corpo di sempre, byte per byte — `image_url`, `audio_url`,
 * `prompt`, `resolution` (720p se la riga non la dice) — perché è quello che
 * gira oggi e le prove lo tengono fermo. Gli altri motori lo costruiscono dalla
 * riga: il campo dell'immagine (`ref_field`, una lista se `extra.ref_lista`),
 * il prompt nel loro tetto, e i campi fissi di `extra` (OmniHuman
 * `enable_watermark: false`: di suo mette il marchio). Quello che in `extra` è
 * metadato nostro non parte mai: un campo sconosciuto fa rifiutare la
 * richiesta.
 */
export function inputParlante(m: ModelloParlante, opts: {
  immagine: string;
  audio: string;
  prompt: string;
  /** solo InfiniTalk: gli altri hanno la risoluzione nel nome del modello */
  risoluzione?: "480p" | "720p";
}): Record<string, unknown> {
  const extra = (m.extra ?? {}) as Record<string, unknown>;
  const prompt = opts.prompt.slice(0, tettoPromptParlante(m));
  if (m.model_id === MODELLO_PARLANTE) {
    return {
      image_url: opts.immagine,
      audio_url: opts.audio,
      prompt,
      resolution: opts.risoluzione ?? (typeof extra.resolution === "string" ? extra.resolution : "720p"),
    };
  }
  const {
    ruolo: _ruolo, ref_lista: _lista, seed_field: _seme, audio_field: _audio, duration_values: _durate,
    ...fissi
  } = extra;
  return {
    [m.ref_field || "image_url"]: extra.ref_lista === true ? [opts.immagine] : opts.immagine,
    audio_url: opts.audio,
    prompt,
    ...fissi,
  };
}
