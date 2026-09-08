// Il completamento della direzione: riempire i buchi che rompono la coerenza.
//
// Il motore che allega i riferimenti è già preciso — volto, set, guardaroba,
// luogo, prodotto, ognuno etichettato per quello che è. Il problema misurato
// sui dati veri è un altro: i CAMPI RESTANO VUOTI. In un'ad podcast da 28
// scene solo 2 avevano il volto assegnato; le altre 26 sarebbero state
// generate con l'avatar del progetto — cioè con la faccia dell'ospite anche
// nelle domande di chi conduce. Nessun errore, nessun avviso: solo un'ad da
// rifare, scoperta dopo aver pagato ventotto clip.
//
// Qui si calcola cosa manca e come si riempie, senza toccare niente di
// deciso: un campo già valorizzato non si sovrascrive MAI. È la differenza
// fra «compilarsi da solo» e «decidere al posto tuo».
//
// Puro: nessuna query, nessun I/O. Le prove stanno in scripts/prova-direzione.ts.

export type ScenaDaCompletare = {
  id: number;
  idx: number;
  beat: string | null;
  speech: string | null;
  avatar_id: number | null;
  luogo_id: number | null;
  ambiente_id: number | null;
  shot: string | null;
  audio_mode: string | null;
  voice_id: string | null;
  start_image_url: string | null;
};

export type ContestoProgetto = {
  /** il protagonista: l'ospite, nelle interviste */
  avatarId: number | null;
  /** chi conduce, quando l'ad è a due voci */
  hostAvatarId: number | null;
  /** il luogo e l'ambiente della serie */
  luogoId: number | null;
  ambienteId: number | null;
  /** le voci dei due avatar, quando ce l'hanno */
  voci?: Record<number, string | null>;
  /** i fotogrammi di partenza per ruolo, quando esistono (podcast) */
  frameOspite?: string | null;
  frameConduce?: string | null;
  /** il set bloccato del progetto: la foto che tiene vestiti, luce e stanza */
  setUrl?: string | null;
};

export type Patch = {
  id: number;
  campi: Partial<Pick<ScenaDaCompletare, "avatar_id" | "luogo_id" | "ambiente_id" | "shot" | "voice_id" | "start_image_url">>;
  /** perché: si mostra in interfaccia, riga per riga */
  perche: string[];
};

/** Le tre destinazioni dentro la Direzione che un bloccante può indicare:
 *  quale controllo apre, o su cosa scorre, quando lo risolvi da lì. */
export type BloccanteAzione = "avatar" | "luogo" | "set";

export type Diagnosi = {
  totale: number;
  senzaVolto: number;
  senzaLuogo: number;
  senzaMani: number;
  senzaVoce: number;
  senzaFrame: number;
  /** true quando il progetto è un dialogo: due volti dichiarati */
  dueVoci: boolean;
  patch: Patch[];
  /** quello che il completamento NON può risolvere da solo */
  bloccanti: string[];
  /** Stessi indici di `bloccanti`: dove porta il gesto che lo risolve.
   *  `null` quando il bloccante non ha un controllo diretto da raggiungere
   *  (si dichiara e basta, come prima). Un array parallelo e non un campo
   *  su ogni bloccante per non toccare la forma di `bloccanti`, che
   *  `scripts/prova-direzione.ts` legge come string[] puro con `.includes`
   *  e `.join` — cambiarla avrebbe rotto quelle prove senza poterle
   *  aggiornare (non sono fra i file di questo lavoro). */
  bloccantiAzioni: (BloccanteAzione | null)[];
};

/** Il beat dice chi parla in un'intervista: è il campo che scrive il flow. */
function ruoloDaBeat(beat: string | null): "conduce" | "ospite" | null {
  const b = (beat ?? "").toLowerCase();
  if (!b) return null;
  if (b.startsWith("domanda")) return "conduce";
  if (b.startsWith("risposta")) return "ospite";
  return null;
}

/**
 * Cosa manca, e come si riempie.
 *
 * Le regole, in ordine di quanto costa sbagliarle:
 *
 * 1. **Il volto.** In un dialogo lo dice il beat (Domanda → conduce,
 *    Risposta → ospite); senza beat, si alterna a partire da chi apre —
 *    un'intervista è fatta di turni, e l'alternanza è l'ipotesi giusta quando
 *    non c'è altro. Con un volto solo, tutte le scene sono sue.
 * 2. **Il luogo e l'ambiente** scendono dal progetto: è già la scelta fatta
 *    in Direzione, e una scena che non la eredita gira in un'altra stanza.
 * 3. **Le mani** diventano «libere» quando non sono dichiarate: è il default
 *    documentato, e senza il modello ci mette un oggetto a caso — quasi
 *    sempre un prodotto che non è il nostro.
 * 4. **La voce** segue il volto: due personaggi con la stessa voce sono una
 *    persona sola.
 * 5. **Il frame di partenza** vale solo dove esiste una camera per ruolo
 *    (i podcast guidati): altrove il frame si genera, non si eredita.
 *
 * Un campo già valorizzato non viene mai toccato.
 */
export function completaDirezione(scene: ScenaDaCompletare[], ctx: ContestoProgetto): Diagnosi {
  // Un dialogo si riconosce in due modi, e il secondo è quello che serviva
  // davvero: il progetto dichiara i due volti, OPPURE le scene ne usano già
  // due diversi. Su un'ad reale — 28 scene, due avatar assegnati alle prime
  // due e poi il nulla — il progetto non diceva niente, ma il lavoro fatto
  // sì. Le decisioni già prese sono la verità più affidabile che c'è.
  const daScene: number[] = [];
  for (const s of scene) {
    if (s.avatar_id && !daScene.includes(s.avatar_id)) daScene.push(s.avatar_id);
  }
  const coppia: [number, number] | null =
    (ctx.hostAvatarId && ctx.avatarId && ctx.hostAvatarId !== ctx.avatarId)
      ? [ctx.hostAvatarId, ctx.avatarId]
      : daScene.length >= 2 ? [daScene[0], daScene[1]] : null;
  const dueVoci = !!coppia;
  const altro = (id: number): number => (coppia ? (id === coppia[0] ? coppia[1] : coppia[0]) : id);
  const bloccanti: string[] = [];
  const bloccantiAzioni: (BloccanteAzione | null)[] = [];
  // Tiene i due array allineati indice per indice: un bloccante e la sua
  // destinazione nascono insieme, non si rischia di disallinearli aggiungendo
  // un push senza l'altro.
  const aggiungiBloccante = (messaggio: string, azione: BloccanteAzione | null = null) => {
    bloccanti.push(messaggio);
    bloccantiAzioni.push(azione);
  };
  const patch: Patch[] = [];

  // L'alternanza si calcola sulle sole scene parlate: un b-roll in mezzo non
  // deve invertire i turni di chi parla.
  const parlate = scene.filter((s) => (s.speech ?? "").trim() && s.audio_mode !== "muta");
  // Chi parla in ogni scena parlata, come ID dell'avatar. Tre fonti, in
  // ordine di affidabilità: il volto già assegnato (una decisione presa), il
  // beat che lo dice, l'alternanza dei turni. Un b-roll in mezzo non conta:
  // non deve invertire chi parla.
  const chiParla = new Map<number, number | null>();
  if (dueVoci && coppia) {
    let ultimo: number | null = null;
    for (const s of parlate) {
      if (s.avatar_id) { chiParla.set(s.id, s.avatar_id); ultimo = s.avatar_id; continue; }
      const ruolo = ruoloDaBeat(s.beat);
      const daRuolo = ruolo ? (ruolo === "conduce" ? ctx.hostAvatarId : ctx.avatarId) : null;
      // L'alternanza riparte dall'ULTIMO volto visto, non da zero: così le
      // scene già assegnate a mano fanno da àncora invece di essere ignorate.
      const scelto: number = daRuolo ?? (ultimo !== null ? altro(ultimo) : coppia[0]);
      chiParla.set(s.id, scelto);
      ultimo = scelto;
    }
  }

  for (const s of scene) {
    const campi: Patch["campi"] = {};
    const perche: string[] = [];
    const muta = s.audio_mode === "muta" || !(s.speech ?? "").trim();

    // 1. il volto
    if (!s.avatar_id) {
      if (muta) {
        // Un inserto non ha volto per costruzione: metterne uno significa
        // rimettere in campo qualcuno che sta parlando fuori campo.
      } else if (dueVoci) {
        const volto = chiParla.get(s.id) ?? null;
        if (volto) {
          campi.avatar_id = volto;
          perche.push(volto === ctx.hostAvatarId ? "volto di chi conduce"
            : volto === ctx.avatarId ? "volto dell'ospite" : "volto dell'altro parlante (dal turno)");
        }
      } else if (ctx.avatarId) {
        campi.avatar_id = ctx.avatarId;
        perche.push("volto del progetto");
      }
    }

    // 2. luogo e ambiente dal progetto
    if (!s.luogo_id && ctx.luogoId) { campi.luogo_id = ctx.luogoId; perche.push("luogo della serie"); }
    if (!s.ambiente_id && ctx.ambienteId) { campi.ambiente_id = ctx.ambienteId; perche.push("ambiente della serie"); }

    // 3. le mani
    if (!s.shot || s.shot === "non_specificato") { campi.shot = "libere"; perche.push("mani libere (default)"); }

    // 4. la voce segue il volto
    const volto = campi.avatar_id ?? s.avatar_id ?? null;
    if (!s.voice_id && volto && ctx.voci?.[volto]) {
      campi.voice_id = ctx.voci[volto]!;
      perche.push("voce del suo avatar");
    }

    // 5. il frame della sua camera, dove esiste
    if (!s.start_image_url && !muta) {
      const volto = campi.avatar_id ?? s.avatar_id ?? null;
      const frame = dueVoci
        ? (volto && volto === ctx.hostAvatarId ? ctx.frameConduce : ctx.frameOspite)
        : ctx.frameOspite;
      if (frame) { campi.start_image_url = frame; perche.push("fotogramma della sua camera"); }
    }

    if (Object.keys(campi).length > 0) patch.push({ id: s.id, campi, perche });
  }

  // Quello che il completamento non può inventare, e che va deciso a mano.
  if (dueVoci) {
    const senzaVoce = [ctx.hostAvatarId, ctx.avatarId].filter((id) => id && !ctx.voci?.[id]).length;
    // Si assegna sulla pagina Avatar (voice_id dell'avatar), non nella
    // tendina della Direzione: nessuna destinazione in-tab da indicare qui.
    if (senzaVoce > 0) aggiungiBloccante("Uno dei due protagonisti non ha una voce assegnata: parleranno con la stessa voce.");
    if (ctx.voci && ctx.hostAvatarId && ctx.avatarId
      && ctx.voci[ctx.hostAvatarId] && ctx.voci[ctx.hostAvatarId] === ctx.voci[ctx.avatarId]) {
      aggiungiBloccante("I due protagonisti hanno la STESSA voce: l'intervista suonerà come una persona sola.");
    }
  }
  if (coppia && !ctx.hostAvatarId) {
    aggiungiBloccante("Il dialogo è dedotto dalle scene: dichiara chi conduce in Direzione, così vale anche per le scene nuove.", "avatar");
  }
  if (!ctx.avatarId && scene.some((s) => !s.avatar_id && (s.speech ?? "").trim())) {
    aggiungiBloccante("Nessun personaggio sul progetto: le scene senza volto genereranno una faccia diversa ognuna.", "avatar");
  }
  if (!ctx.luogoId && !ctx.ambienteId) {
    aggiungiBloccante("Nessun luogo né ambiente sulla serie: ogni scena inventerà la sua stanza.", "luogo");
  }
  // Il SET è l'unica cosa che tiene i vestiti fra due generazioni che non si
  // ricordano fra loro: senza, il maglione cambia colore fra la clip 2 e la 3
  // e l'ad si scopre da rifare in montaggio.
  if (!ctx.setUrl && scene.some((s) => (s.speech ?? "").trim())) {
    aggiungiBloccante("Nessun set bloccato: vestiti, luce e posizione della camera cambieranno da una clip all'altra.", "set");
  }

  return {
    totale: scene.length,
    senzaVolto: scene.filter((s) => !s.avatar_id && (s.speech ?? "").trim() && s.audio_mode !== "muta").length,
    senzaLuogo: scene.filter((s) => !s.luogo_id && !s.ambiente_id).length,
    senzaMani: scene.filter((s) => !s.shot || s.shot === "non_specificato").length,
    senzaVoce: scene.filter((s) => !s.voice_id && (s.speech ?? "").trim()).length,
    senzaFrame: scene.filter((s) => !s.start_image_url).length,
    dueVoci,
    patch,
    bloccanti,
    bloccantiAzioni,
  };
}
