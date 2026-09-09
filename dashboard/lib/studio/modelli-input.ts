// Come si costruisce l'input di UNA generazione da una riga del catalogo.
//
// Puro: nessuna query, nessun I/O. Sta separato da `models.ts` (che importa
// `server-only`) perché è la funzione che decide cosa arriva al fornitore —
// riferimenti tagliati, durata ammessa, audio nativo acceso o spento — e una
// decisione che costa crediti si verifica con le prove
// (`scripts/prova-modelli-input.ts`), non guardando i job falliti.

/** La parte della riga di catalogo che serve a costruire l'input. */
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
}): { input: Record<string, unknown>; riferimentiUsati: number; riferimentiIgnorati: number } {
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
    // 6, 10): `extra.duration_values` le dichiara, e si prende la prima
    // ammessa che copre la scena — una clip più corta della battuta taglia
    // la frase, una più lunga lascia silenzio, e fra le due il silenzio si
    // monta.
    const ammesse = Array.isArray(m.extra?.duration_values)
      ? (m.extra.duration_values as unknown[]).map(Number).filter((n) => Number.isFinite(n)).sort((a, b) => a - b)
      : [];
    if (ammesse.length) d = ammesse.find((v) => v >= d) ?? ammesse[ammesse.length - 1];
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

  return { input, riferimentiUsati: usati, riferimentiIgnorati: rif.length - usati };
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
 * Tre confini, tutti dichiarati:
 * - la scelta esplicita vince sempre: un modello richiesto o impostato
 *   sull'ad (`video_model_id`) non si scavalca;
 * - una clip che PARLA resta sul motore che parla, anche se sarà doppiata:
 *   il lip-sync sostituisce voce e labbra su una recitazione che Kling fa
 *   bene, e nessuno l'ha ancora misurato su Wan;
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
  candidati: CandidatoSilenzioso[];
}): { usa: false; motivo: string } | { usa: true; modello: CandidatoSilenzioso; motivo: string } {
  if (opts.scelto) return { usa: false, motivo: "modello scelto sull'ad" };
  if (opts.parla && !opts.inserto) return { usa: false, motivo: "la clip parla" };
  const c = opts.candidati.find((m) => m.enabled && m.extra?.ruolo === "silenzioso");
  if (!c) return { usa: false, motivo: "nessun motore silenzioso nel catalogo" };
  const perche = opts.inserto ? "inserto b-roll" : "scena senza parlato";
  return { usa: true, modello: c, motivo: `${perche}: l'audio del motore si butterebbe, ${c.label} costa un quinto` };
}
