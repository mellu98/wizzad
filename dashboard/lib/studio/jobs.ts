import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { consolida, prenota, rilascia } from "./budget";
import { capienzaFornitore, segnaFornitoreASecco, SENZA_CREDITI } from "./saldo";
import { urlCallback } from "./callback";
import { MODELLO_ESTENSIONE_OMNI, generaImmagine, generaVideo, generaParlante, generaLipSync, generaEstensione, statoTask, stimaCosto, type Generazione } from "./providers";
import { risolviModello } from "./models";
import { MODELLO_LIPSYNC, MODELLO_PARLANTE, durataFuoriLimiti, eParlante } from "./modelli-input";
import { brandAttivo, conBrand } from "@/lib/brand";
import { costoReale, prezzoUnitario } from "@/lib/costi-listino";
import { EURO_PER_CREDITO, stimaRipresa } from "@/lib/wizzad/ripresa";
import { travasa } from "./travaso";
import { dopoAvvio, dopoFallimento, dopoConsegna, type Lavoro, type Materiale } from "./stato-scena";

// La coda. Ogni generazione è un job: si prenota il budget, si crea il task
// dal provider, e l'attesa avviene fuori dalla richiesta HTTP.
//
// Nessuna generazione parte senza prenotazione andata a buon fine, e nessun
// fallimento consuma il tetto.


export type JobRow = {
  id: number;
  project_id: number | null;
  scene_id: number | null;
  provider: string;
  kind: string;
  model: string | null;
  external_id: string | null;
  status: string;
  progress: number;
  output: { urls?: string[] } | null;
  error: string | null;
  cost_estimate: number;
  cost_actual: number | null;
  spend_id: number | null;
  created_at: string;
};

export type AvvioJob =
  | { ok: true; job_id: number; external_id: string; stima: number; residuo: number; modello: string; provider: string }
  | { ok: false; error: string };

// ─────────────────────────────────────────────────────────────
// La scena, prima e dopo: le regole stanno in stato-scena.ts (pure)
// ─────────────────────────────────────────────────────────────

type ScenaStato = Materiale & { id: number };

async function leggiScena(sceneId: number | null | undefined, brand: string): Promise<ScenaStato | null> {
  if (!sceneId) return null;
  const { data } = await getServerSupabase().from("studio_scenes")
    .select("id, status, start_image_url, video_url").eq("id", sceneId).eq("brand", brand).maybeSingle();
  return (data as ScenaStato | null) ?? null;
}

/**
 * Una generazione per (scena, tipo) alla volta, decisa dal SERVER.
 *
 * La coda ha la sua presa atomica; il bottone singolo aveva solo `busy` nel
 * browser — che due schede aperte sullo stesso progetto non condividono. Il
 * risultato era una seconda clip pagata per la stessa scena, e vinceva
 * l'ultimo job a scrivere l'URL. Vale per OGNI strada che scrive sulla scena
 * — clip, frame, ridoppio, presa parlata — non solo per la principale: il
 * ridoppio non aveva nessuna guardia, e due clic erano due lip-sync pagati.
 */
async function giaInVolo(sceneId: number | null | undefined, kind: "image" | "video", brand: string): Promise<string | null> {
  if (!sceneId) return null;
  const { data: inVolo } = await getServerSupabase().from("studio_jobs")
    .select("id, created_at, input").eq("brand", brand).eq("scene_id", sceneId).eq("kind", kind)
    .in("status", ["queued", "running"]).order("id", { ascending: false }).limit(1).maybeSingle();
  const j = inVolo as { id: number; created_at: string; input: { op?: string } | null } | null;
  if (!j) return null;
  const min = Math.round((Date.now() - new Date(j.created_at).getTime()) / 60_000);
  const cosa = kind === "image" ? "un frame" : j.input?.op === "lipsync" ? "un ridoppio" : "una clip";
  return `Questa scena ha già ${cosa} in generazione da ${min} min (job ${j.id}): aspetta che arrivi invece di pagarne un secondo.`;
}

/**
 * Scrive sulla scena l'esito di un fallimento, con la regola di
 * `dopoFallimento`: un fallimento non toglie materiale, quindi non spegne una
 * scena che ha ancora quello che aveva, e non cancella un «da ridoppiare».
 */
async function scenaFallita(sceneId: number | null | undefined, brand: string, lavoro: Lavoro, errore: string, prima?: string | null): Promise<void> {
  if (lavoro.op === "candidato") return;
  const sc = await leggiScena(sceneId, brand);
  if (!sc) return;
  await getServerSupabase().from("studio_scenes")
    .update({ ...dopoFallimento(sc, lavoro, errore, prima), updated_at: new Date().toISOString() })
    .eq("id", sc.id).eq("brand", brand);
}

/** La scena all'avvio di un lavoro: `dopoAvvio` (in generazione, errore vecchio via). */
async function scenaAvviata(sc: ScenaStato | null, brand: string, lavoro: Lavoro): Promise<void> {
  if (!sc || lavoro.op === "candidato") return;
  const patch = dopoAvvio(sc, lavoro);
  await getServerSupabase().from("studio_scenes")
    .update({ ...patch, updated_at: new Date().toISOString() }).eq("id", sc.id).eq("brand", brand);
}

/** Il lavoro di un job già scritto, come lo leggono le regole della scena. */
function lavoroDelJob(kind: string, input: Record<string, unknown> | { op?: string } | null): Lavoro {
  const i = (input ?? {}) as Record<string, unknown>;
  return { kind: kind === "video" ? "video" : "image", op: (i.op as string | null) ?? null, slot: (i.slot as string | null) ?? null };
}

const MODELLO_OMNI_ID = "google/gemini-omni-flash-1-2";

async function avvia(
  kind: "image" | "video",
  input: Record<string, unknown>,
  ctx: {
    projectId?: number | null; sceneId?: number | null; avatarId?: number | null;
    modello?: string | number | null;
    /** il registro della coerenza: seme, prompt finale, immagini allegate con etichetta */
    seed?: string | null;
    riferimenti?: { url: string; ruolo: string; etichetta: string }[] | null;
    prompt?: string | null;
  },
  lancia: () => Promise<Generazione>
): Promise<AvvioJob> {
  const supabase = getServerSupabase();

  const brand = await brandAttivo();
  // I fotogrammi candidati di una scena (`op: candidato`) nascono in più copie
  // insieme: è il loro scopo. Non toccano lo stato della scena e non scrivono
  // il suo fotogramma finché una persona non ne sceglie uno («tieni questo»).
  const candidato = input.op === "candidato";
  const inVolo = candidato ? null : await giaInVolo(ctx.sceneId, kind, brand);
  if (inVolo) return { ok: false, error: inVolo };
  // Lo stato della scena PRIMA del lavoro, scritto sul job: una clip mette la
  // scena «in generazione», e senza questo ricordo un fallimento non saprebbe
  // più se era una scena pronta o una da ridoppiare.
  const scena = await leggiScena(ctx.sceneId, brand);
  const lavoro: Lavoro = { kind, op: (input.op as string | null) ?? null };
  input = { ...input, stato_prima: scena?.status ?? null };

  // Il modello si risolve PRIMA di toccare il budget: la stima da prenotare è
  // la sua, e un modello caro deve dichiararsi caro prima di partire.
  const scelta = await risolviModello({ kind, richiesto: ctx.modello, progettoId: ctx.projectId });
  if (!scelta.ok) return { ok: false, error: scelta.error };
  const m = scelta.modello;
  // La ripresa unica prenota la stessa cifra che il preventivo ha mostrato.
  let stima = await stimaCosto(kind, m.id, ctx.projectId);
  if (kind === "video" && (m.model_id === MODELLO_OMNI_ID || m.model_id === MODELLO_ESTENSIONE_OMNI)) {
    const giorno = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
    const perCredito = (await prezzoUnitario("kie", "credito", giorno).catch(() => null)) ?? EURO_PER_CREDITO;
    stima = stimaRipresa(m.model_id, perCredito) ?? stima;
  }

  // 0) Il portafoglio del FORNITORE, che è un terzo numero.
  //
  // Il tetto giornaliero limita la velocità, il saldo comprato limita il totale,
  // e nessuno dei due sa se dal fornitore uscirà qualcosa. Si blocca solo sulla
  // certezza — conto a zero, o saldo che non copre nemmeno una generazione —
  // perché fermarsi su una stima ferma anche i batch che passerebbero. La
  // lettura è in cache 45 secondi: un batch da ventotto fa una chiamata sola.
  if (m.provider === "kie") {
    const cap = await capienzaFornitore({ kind, model: m.model_id, chieste: 1 });
    if (!cap.parte) return { ok: false, error: cap.avviso ?? "Il conto del fornitore non copre questa generazione." };
  }

  // 1) Poi i soldi nostri. Se non c'è capienza il provider non viene chiamato.
  const p = await prenota(stima, {
    provider: m.provider, kind, note: `studio ${kind} ${m.model_id}`,
    modelRef: m.id, projectId: ctx.projectId ?? null,
  });
  if (!p.ok) return { ok: false, error: p.error };

  // 2) Poi il provider.
  const task = await lancia();
  if (!task.ok) {
    await rilascia(p.spendId, task.error);
    // Se il rifiuto è «crediti insufficienti», la parola del fornitore vale più
    // del saldo che abbiamo letto un minuto fa: si azzera la cache e la
    // generazione successiva del batch si ferma da sola, dal server. È così che
    // un problema solo non diventa più ventotto righe di errore identiche.
    if (SENZA_CREDITI.test(task.error)) segnaFornitoreASecco(await brandAttivo());
    // Il fallimento va SCRITTO, non solo restituito.
    //
    // Prima qui non restava niente: la prenotazione si rilasciava e la riga in
    // `studio_jobs` non nasceva mai, perché nasceva solo dopo il provider.
    // Risultato: la pagina non mostrava nessun errore, la scena restava in
    // bozza, e da fuori sembrava che il sistema si fosse bloccato. L'unica
    // traccia era la nota su `ai_spend` in stato `released`, che nessuno
    // guarda.
    //
    // È lo stesso principio dell'audit dei tenant: un errore che tace sembra
    // un errore che non c'è. Ora la riga esiste con `status = 'error'` e
    // l'errore vero del provider dentro — così compare nel pannello del
    // progetto, negli avvisi dello Studio e nella diagnosi.
    await supabase.from("studio_jobs").insert({
      brand: (await brandAttivo()),
      project_id: ctx.projectId ?? null,
      scene_id: ctx.sceneId ?? null,
      avatar_id: ctx.avatarId ?? null,
      provider: m.provider, model_ref: m.id, kind, model: m.model_id,
      input, status: "error", error: task.error,
      seed_usato: ctx.seed ?? null, prompt_finale: ctx.prompt ?? null,
      riferimenti: ctx.riferimenti ?? null,
      // Costo reale zero: il provider ha rifiutato prima di lavorare, e la
      // prenotazione è stata restituita.
      cost_estimate: stima, cost_actual: 0, spend_id: p.spendId,
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
    });
    // E sulla SCENA, non solo sul job: dalla coda («Genera tutto», il cron)
    // nessuno legge la risposta di questa funzione, e un rifiuto del provider
    // — «flagged», «credits insufficient» — spariva al primo reload. La scena
    // è l'unico posto che la pagina rilegge sempre.
    await scenaFallita(ctx.sceneId, brand, lavoro, task.error, scena?.status);
    return { ok: false, error: task.error };
  }

  const { data, error } = await supabase.from("studio_jobs").insert({
    brand: (await brandAttivo()),
    project_id: ctx.projectId ?? null,
    scene_id: ctx.sceneId ?? null,
    avatar_id: ctx.avatarId ?? null,
    provider: m.provider,
    model_ref: m.id,
    kind,
    seed_usato: ctx.seed ?? null,
    prompt_finale: ctx.prompt ?? null,
    riferimenti: ctx.riferimenti ?? null,
    model: task.model,
    input,
    external_id: task.externalId,
    status: "running",
    cost_estimate: stima,
    spend_id: p.spendId,
    started_at: new Date().toISOString(),
  }).select("id").single();

  if (error) {
    await rilascia(p.spendId, error.message);
    return { ok: false, error: error.message };
  }

  await supabase.from("ai_spend").update({ ref: String(task.externalId) }).eq("id", p.spendId);
  await scenaAvviata(scena, brand, lavoro);

  return {
    ok: true, job_id: (data as { id: number }).id, external_id: task.externalId,
    stima, residuo: p.residuoDopo, modello: m.label, provider: m.provider,
  };
}

export async function avviaImmagine(opts: {
  prompt: string; aspectRatio?: string; riferimenti?: string[];
  projectId?: number | null; sceneId?: number | null; avatarId?: number | null; slot?: "start" | "end";
  /** true solo per i ritratti: il risultato diventa un riferimento bloccato dell'avatar */
  ancora?: boolean;
  stile?: string | null;
  /** da quale asset nasce, e con che operazione: serve a tornare indietro */
  parentId?: number | null;
  op?: string | null;
  /** id numerico del catalogo o model_id testuale; vuoto = progetto → predefinito */
  modello?: string | number | null;
  /** il seme dell'avatar, se ne ha uno: stesso seme, meno varianza fra due scene */
  seed?: string | null;
  /**
   * Cosa è stato allegato e con che etichetta, nell'ordine in cui è andato al
   * modello. Serve a debuggare la deriva senza indovinare: senza questo log,
   * «perché in questa scena la faccia è diversa» non ha risposta.
   */
  riferimentiEtichettati?: { url: string; ruolo: string; etichetta: string }[];
}): Promise<AvvioJob> {
  return avvia(
    "image",
    {
      prompt: opts.prompt, aspect_ratio: opts.aspectRatio, riferimenti: opts.riferimenti ?? [],
      slot: opts.slot ?? "start", ancora: opts.ancora === true, style: opts.stile ?? null,
      parent_id: opts.parentId ?? null, op: opts.op ?? null,
    },
    { projectId: opts.projectId, sceneId: opts.sceneId, avatarId: opts.avatarId, modello: opts.modello,
      seed: opts.seed ?? null, riferimenti: opts.riferimentiEtichettati ?? null, prompt: opts.prompt },
    async () => generaImmagine({
      prompt: opts.prompt, aspectRatio: opts.aspectRatio, riferimenti: opts.riferimenti,
      modello: opts.modello, progettoId: opts.projectId, seed: opts.seed,
      // L'indirizzo a cui farsi richiamare a lavoro finito: senza, l'unico modo
      // di sapere com'è andata è che qualcuno tenga la pagina aperta.
      callbackUrl: (await urlCallback()) ?? undefined,
    })
  );
}

export async function avviaVideo(opts: {
  prompt: string; immagineIniziale?: string; aspectRatio?: string; durata?: number;
  projectId?: number | null; sceneId?: number | null; avatarId?: number | null; stile?: string | null;
  parentId?: number | null; op?: string | null;
  modello?: string | number | null;
  parla?: boolean;
  /** immagini allegate oltre al frame di partenza: il pack, un logo */
  riferimenti?: string[];
  /**
   * La clip tiene l'audio che il motore inventa. `false` per muta, inserti e
   * clip doppiate (la voce arriva da ElevenLabs e il lip-sync la sostituisce):
   * su Kling 3.0 l'audio nativo è quasi due terzi del prezzo, e su quelle
   * clip si buttava. `undefined` lascia il default del catalogo.
   */
  audioNativo?: boolean;
  /** personaggi registrati presso il fornitore (Gemini Omni): volto e voce fissi */
  personaggi?: string[];
}): Promise<AvvioJob> {
  // Una clip parlata si chiede al fornitore un secondo più lunga della durata
  // creativa: il TTS riempie tutta la clip e senza coda l'ultima frase viene
  // tagliata — e una battuta mozzata rende la clip inutilizzabile. Il budget
  // di parole resta calcolato sulla durata nominale, così il secondo in più è
  // respiro e non spazio per altro testo.
  const durata = opts.durata != null ? opts.durata + (opts.parla ? 1 : 0) : undefined;
  return avvia(
    "video",
    {
      prompt: opts.prompt, immagine_iniziale: opts.immagineIniziale,
      aspect_ratio: opts.aspectRatio, durata, style: opts.stile ?? null,
      parent_id: opts.parentId ?? null, op: opts.op ?? null,
      riferimenti: opts.riferimenti ?? [],
      audio_nativo: opts.audioNativo ?? null,
      personaggi: opts.personaggi ?? [],
    },
    // Il prompt montato si persiste anche qui: sui job video restava NULL e
    // l'audit del costo perdeva proprio il testo che ha prodotto la clip.
    { projectId: opts.projectId, sceneId: opts.sceneId, avatarId: opts.avatarId, modello: opts.modello, prompt: opts.prompt },
    async () => generaVideo({
      prompt: opts.prompt, immagineIniziale: opts.immagineIniziale,
      aspectRatio: opts.aspectRatio, durata,
      riferimenti: opts.riferimenti,
      audioNativo: opts.audioNativo,
      // `parla` arriva fin qui perché decide anche quale durata ammessa si
      // prende sui motori che ne accettano solo alcune: una battuta non si
      // taglia, una clip muta non si allunga.
      parla: opts.parla,
      personaggi: opts.personaggi,
      modello: opts.modello, progettoId: opts.projectId,
      callbackUrl: (await urlCallback()) ?? undefined,
    })
  );
}

/**
 * Il presentatore in una presa sola: audio-driven, la durata la decide la
 * voce. La stima del catalogo è per ~10s di parlato e qui viene scalata sulla
 * durata reale PRIMA di prenotare: un video da 100 secondi deve dichiararsi
 * dieci volte più caro di una clip, non scoprirlo a consuntivo.
 *
 * Il motore è InfiniTalk se non se ne chiede un altro. Uno chiesto deve essere
 * parlante nel catalogo e accettare quella durata di voce: i due controlli
 * stanno PRIMA della prenotazione, perché un rifiuto del fornitore arriva dopo
 * che il budget è già stato fermato.
 */
export async function avviaVideoParlante(opts: {
  imageUrl: string; audioUrl: string; prompt: string; durataSecondi: number;
  projectId?: number | null; avatarId?: number | null; stile?: string | null;
  parentId?: number | null; op?: string | null;
  /** la scena a cui appartiene: al completamento la clip finisce lì */
  sceneId?: number | null;
  /** il motore della presa (id o model_id del catalogo); vuoto = InfiniTalk */
  modello?: string | number | null;
}): Promise<AvvioJob> {
  const supabase = getServerSupabase();
  const brand = await brandAttivo();
  const inVolo = await giaInVolo(opts.sceneId, "video", brand);
  if (inVolo) return { ok: false, error: inVolo };
  const scena = await leggiScena(opts.sceneId, brand);
  const lavoro: Lavoro = { kind: "video", op: opts.op ?? "presentatore_lungo" };
  const scelta = await risolviModello({ kind: "video", richiesto: opts.modello ?? MODELLO_PARLANTE });
  if (!scelta.ok) return { ok: false, error: scelta.error };
  const m = scelta.modello;
  if (!eParlante(m)) return { ok: false, error: `"${m.label}" non fa parlare un'immagine su una voce.` };
  const fuori = durataFuoriLimiti(m, opts.durataSecondi, `"${m.label}"`);
  if (fuori) return { ok: false, error: fuori };

  const capP = await capienzaFornitore({ kind: "video", model: m.model_id, chieste: 1 });
  if (!capP.parte) return { ok: false, error: capP.avviso ?? "Il conto del fornitore non copre questa generazione." };

  const blocchi = Math.max(1, Math.ceil(opts.durataSecondi / 10));
  const stima = Number((m.stima * blocchi).toFixed(2));
  const p = await prenota(stima, {
    provider: m.provider, kind: "video",
    note: `presa lunga ~${Math.round(opts.durataSecondi)}s (${blocchi} × ${m.stima}€ stimati; il reale arriva dai crediti)`,
    modelRef: m.id, projectId: opts.projectId ?? null,
  });
  if (!p.ok) return { ok: false, error: p.error };

  // Il motore passa per id: quello controllato qui è quello che parte.
  const task = await generaParlante({
    imageUrl: opts.imageUrl, audioUrl: opts.audioUrl, prompt: opts.prompt,
    modello: m.id,
    callbackUrl: (await urlCallback()) ?? undefined,
  });
  const inputP = {
    image_url: opts.imageUrl, audio_url: opts.audioUrl, prompt: opts.prompt,
    durata: Math.round(opts.durataSecondi), style: opts.stile ?? null,
    parent_id: opts.parentId ?? null, op: lavoro.op, stato_prima: scena?.status ?? null,
    modello: m.model_id,
  };
  if (!task.ok) {
    await rilascia(p.spendId, task.error);
    if (SENZA_CREDITI.test(task.error)) segnaFornitoreASecco(brand);
    // Come ogni altro avvio: il rifiuto lascia una riga e si legge sulla scena.
    await rigaRifiuto({ brand, opts, m, input: inputP, errore: task.error, stima, spendId: p.spendId });
    await scenaFallita(opts.sceneId, brand, lavoro, task.error, scena?.status);
    return { ok: false, error: task.error };
  }

  const { data, error } = await supabase.from("studio_jobs").insert({
    brand,
    project_id: opts.projectId ?? null,
    scene_id: opts.sceneId ?? null,
    avatar_id: opts.avatarId ?? null,
    provider: m.provider,
    model_ref: m.id,
    kind: "video",
    model: task.model,
    input: inputP,
    external_id: task.externalId,
    status: "running",
    cost_estimate: stima,
    spend_id: p.spendId,
    prompt_finale: opts.prompt || null,
    started_at: new Date().toISOString(),
  }).select("id").single();

  if (error) {
    await rilascia(p.spendId, error.message);
    return { ok: false, error: error.message };
  }
  await supabase.from("ai_spend").update({ ref: String(task.externalId) }).eq("id", p.spendId);
  await scenaAvviata(scena, brand, lavoro);
  return {
    ok: true, job_id: (data as { id: number }).id, external_id: task.externalId,
    stima, residuo: p.residuoDopo, modello: m.label, provider: m.provider,
  };
}

/**
 * La riga di un avvio rifiutato dal fornitore, per le strade che non passano
 * da `avvia()` (presa parlata, ridoppio). Senza, il rifiuto non lasciava
 * traccia in `studio_jobs`: niente nel pannello del progetto, niente nella
 * diagnosi — e da fuori sembrava un blocco del sistema.
 */
async function rigaRifiuto(a: {
  brand: string;
  opts: { projectId?: number | null; sceneId?: number | null; avatarId?: number | null };
  m: { provider: string; id: number; model_id: string };
  input: Record<string, unknown>; errore: string; stima: number; spendId: number;
}): Promise<void> {
  const ora = new Date().toISOString();
  await getServerSupabase().from("studio_jobs").insert({
    brand: a.brand,
    project_id: a.opts.projectId ?? null, scene_id: a.opts.sceneId ?? null, avatar_id: a.opts.avatarId ?? null,
    provider: a.m.provider, model_ref: a.m.id, kind: "video", model: a.m.model_id,
    input: a.input, status: "error", error: a.errore,
    cost_estimate: a.stima, cost_actual: 0, spend_id: a.spendId,
    started_at: ora, finished_at: ora,
  });
}

/**
 * Allunga una ripresa già fatta: il fornitore continua il video di `taskId` e
 * restituisce un file solo, che al completamento diventa la clip della scena
 * indicata. La clip di partenza resta dov'è.
 */
export async function avviaEstensione(opts: {
  taskId: string; prompt: string; secondi: number; projectId: number; sceneId: number;
}): Promise<AvvioJob> {
  // `durata` come nelle altre clip: è il campo che il conto legge per i secondi chiesti.
  return avvia("video", { task_id: opts.taskId, prompt: opts.prompt, duration: opts.secondi, durata: opts.secondi }, {
    projectId: opts.projectId, sceneId: opts.sceneId, modello: MODELLO_ESTENSIONE_OMNI, prompt: opts.prompt,
  }, async () => generaEstensione({
    taskId: opts.taskId, prompt: opts.prompt, secondi: opts.secondi, callbackUrl: (await urlCallback()) ?? undefined,
  }));
}

/**
 * L'adatta lip-sync: la clip esistente si ridoppia con Kling — labbra rifatte
 * sull'audio nuovo, voce sostituita. Il job porta la scena: al completamento
 * la clip ridoppiata prende il posto della vecchia (che resta in libreria).
 */
export async function avviaLipSync(opts: {
  videoUrl: string; testo?: string | null; voiceId?: string | null;
  linguaVoce?: string | null; audioUrl?: string | null;
  projectId?: number | null; sceneId?: number | null; avatarId?: number | null;
  stile?: string | null;
}): Promise<AvvioJob> {
  const supabase = getServerSupabase();
  const brand = await brandAttivo();
  const inVolo = await giaInVolo(opts.sceneId, "video", brand);
  if (inVolo) return { ok: false, error: inVolo };
  const scena = await leggiScena(opts.sceneId, brand);
  const lavoro: Lavoro = { kind: "video", op: "lipsync" };
  const scelta = await risolviModello({ kind: "video", richiesto: MODELLO_LIPSYNC });
  if (!scelta.ok) return { ok: false, error: scelta.error };
  const m = scelta.modello;
  const stima = m.stima;

  const capL = await capienzaFornitore({ kind: "video", model: m.model_id, chieste: 1 });
  if (!capL.parte) return { ok: false, error: capL.avviso ?? "Il conto del fornitore non copre questa generazione." };

  const p = await prenota(stima, {
    provider: m.provider, kind: "video", note: "adatta lip-sync (volcengine)",
    modelRef: m.id, projectId: opts.projectId ?? null,
  });
  if (!p.ok) return { ok: false, error: p.error };

  const task = await generaLipSync({
    videoUrl: opts.videoUrl, testo: opts.testo, voiceId: opts.voiceId,
    linguaVoce: opts.linguaVoce, audioUrl: opts.audioUrl,
    callbackUrl: (await urlCallback()) ?? undefined,
  });
  const inputL = {
    video_url: opts.videoUrl, prompt: (opts.testo ?? "").slice(0, 500),
    voice_id: opts.voiceId ?? null, audio_url: opts.audioUrl ?? null,
    style: opts.stile ?? null, op: "lipsync", stato_prima: scena?.status ?? null,
  };
  if (!task.ok) {
    await rilascia(p.spendId, task.error);
    if (SENZA_CREDITI.test(task.error)) segnaFornitoreASecco(brand);
    await rigaRifiuto({ brand, opts, m, input: inputL, errore: task.error, stima, spendId: p.spendId });
    await scenaFallita(opts.sceneId, brand, lavoro, task.error, scena?.status);
    return { ok: false, error: task.error };
  }

  const { data, error } = await supabase.from("studio_jobs").insert({
    brand,
    project_id: opts.projectId ?? null,
    scene_id: opts.sceneId ?? null,
    avatar_id: opts.avatarId ?? null,
    provider: m.provider,
    model_ref: m.id,
    kind: "video",
    model: task.model,
    input: inputL,
    external_id: task.externalId,
    status: "running",
    cost_estimate: stima,
    spend_id: p.spendId,
    started_at: new Date().toISOString(),
  }).select("id").single();
  if (error) {
    await rilascia(p.spendId, error.message);
    return { ok: false, error: error.message };
  }
  await supabase.from("ai_spend").update({ ref: String(task.externalId) }).eq("id", p.spendId);
  await scenaAvviata(scena, brand, lavoro);
  return {
    ok: true, job_id: (data as { id: number }).id, external_id: task.externalId,
    stima, residuo: p.residuoDopo, modello: m.label, provider: m.provider,
  };
}

/**
 * Oltre questo, un job in coda è considerato perso.
 *
 * L'avanzamento dipende da qualcuno che guarda: il polling parte dalla pagina
 * del progetto. Chiudi la scheda mentre una clip è in coda e quel job resta
 * `running` per sempre, con la sua prenotazione che mangia il tetto di quel
 * giorno senza che nessuna generazione sia mai arrivata.
 *
 * Venti minuti sono larghi per una clip: i modelli video stanno sotto i cinque.
 */
const SCADENZA_MIN = 20;

/**
 * La presa lunga rende di più ma rende tardi: un video audio-driven da due
 * minuti può impiegare molto più delle clip. Chiuderlo a 20 minuti sarebbe
 * ammazzare un job vivo e rimborsare una spesa che il provider farà comunque.
 */
const SCADENZA_LUNGA_MIN = 90;

/**
 * Chiude i job dimenticati e restituisce il loro budget.
 *
 * **Chiede al provider prima di dichiarare morto un job.** Prima li uccideva a
 * orologio: passati venti minuti, errore, budget rilasciato e scena in errore —
 * anche se il task stava girando e sarebbe arrivato. Uccidere un job vivo non
 * annulla la spesa (il fornitore lavora comunque) e butta il risultato: la clip
 * la paghi e non la vedi. Una lettura di stato costa una chiamata, una clip
 * buttata costa sessanta centesimi e mezz'ora.
 *
 * Se il provider dice «sta girando», si lascia stare e si guarda al giro dopo.
 * Se non risponde affatto, la si chiude: da qualche parte bisogna smettere.
 */
export async function chiudiJobScaduti(brand?: string): Promise<number> {
  const supabase = getServerSupabase();
  const limite = new Date(Date.now() - SCADENZA_MIN * 60_000).toISOString();
  const limiteLungo = new Date(Date.now() - SCADENZA_LUNGA_MIN * 60_000).toISOString();
  let q = supabase.from("studio_jobs")
    .select("id, brand, scene_id, spend_id, created_at, input, external_id, provider, kind")
    .in("status", ["queued", "running"])
    .lt("created_at", limite).limit(50);
  if (brand) q = q.eq("brand", brand);
  const { data } = await q;

  type Scaduto = {
    id: number; brand: string; scene_id: number | null; spend_id: number | null; kind: string;
    created_at: string; input: { op?: string; stato_prima?: string | null } | null; external_id: string | null; provider: string | null;
  };
  const candidati = (data as Scaduto[] | null) ?? [];
  const scaduti = candidati.filter((j) =>
    j.input?.op === "presentatore_lungo" ? j.created_at < limiteLungo : true);
  let chiusi = 0;
  for (const j of scaduti) {
    // L'ultima parola è del provider, non dell'orologio.
    if (j.external_id) {
      const st = await conBrand(j.brand, () => statoTask(j.provider ?? "kie", j.external_id!));
      if (st.stato === "in_corso") continue;
      if (st.stato === "completato" || st.stato === "fallito") {
        // È finito davvero: lo si conclude come si concluderebbe normalmente,
        // risultato compreso. Un job in ritardo non è un job perso.
        await concludiJob(j.id);
        chiusi += st.stato === "fallito" ? 1 : 0;
        continue;
      }
    }
    const minuti = j.input?.op === "presentatore_lungo" ? SCADENZA_LUNGA_MIN : SCADENZA_MIN;
    const motivo = `nessuna risposta dal provider dopo ${minuti} minuti`;
    if (j.spend_id) await rilascia(j.spend_id, motivo);
    await supabase.from("studio_jobs").update({
      status: "error", error: motivo, cost_actual: 0, finished_at: new Date().toISOString(),
    }).eq("id", j.id);
    await scenaFallita(j.scene_id, j.brand, lavoroDelJob(j.kind, j.input), motivo, j.input?.stato_prima);
    chiusi += 1;
  }
  return chiusi;
}

export type EsitoConclusione = "in_corso" | "completato" | "fallito" | "ignoto" | "già_chiuso";

/**
 * Conclude UN job: interroga il provider, consolida o rilascia il budget,
 * deposita il risultato in libreria e sulla scena.
 *
 * Vive da sola e non da dentro un ciclo, perché ha tre chiamanti diversi e uno
 * di loro non ha una sessione: il polling della pagina, la riconciliazione
 * notturna di tutti i brand, e la rotta che il fornitore chiama a lavoro finito.
 *
 * **Il brand arriva dalla RIGA, non da `brandAttivo()`.** Un webhook non porta
 * cookie, e leggere il brand dal cookie avrebbe scritto l'asset nel tenant di
 * chiunque stesse guardando lo schermo in quel momento — o in nessuno.
 *
 * Idempotente: si aggancia solo ai job ancora in coda, quindi chiamarla due
 * volte sullo stesso job non riconsolida il budget e non duplica l'asset.
 */
export async function concludiJob(jobId: number): Promise<EsitoConclusione> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("studio_jobs")
    .select("id, brand, external_id, kind, model, scene_id, project_id, avatar_id, spend_id, input, status, provider, cost_estimate, created_at")
    .eq("id", jobId).maybeSingle();
  const job = data as (JobRow & {
    brand: string; input: Record<string, unknown>; avatar_id: number | null; created_at?: string;
  }) | null;
  if (!job) return "ignoto";
  if (job.status !== "queued" && job.status !== "running") return "già_chiuso";
  if (!job.external_id) return "ignoto";

  // Ogni job sa da quale app viene: si interroga quella, non «il provider».
  //
  // E si interroga con le credenziali DEL SUO BRAND. Il brand della riga
  // valeva già per le scritture, ma non per la lettura: `statoTask` risolve
  // la chiave in fondo alla catena con `brandAttivo()`, che senza cookie
  // (riconciliazione, callback del fornitore, polling da un altro workspace)
  // cade sul default. Risultato: il task creato con la chiave di un cliente
  // veniva chiesto con la chiave di un altro, KIE rispondeva «recordInfo is
  // null» e il job veniva dichiarato FALLITO — con la generazione riuscita e
  // pagata dall'altra parte. Ogni brand con una chiave diversa da quella di
  // default falliva tutto.
  const st = await conBrand(job.brand, () => statoTask(job.provider ?? "kie", job.external_id!));

  if (st.stato === "in_corso") {
    await supabase.from("studio_jobs").update({ progress: st.progresso ?? 0 }).eq("id", job.id);
    return "in_corso";
  }

  // «recordInfo is null» non è una generazione fallita: è il fornitore che non
  // trova QUEL task. Su un job appena creato può essere indicizzazione lenta —
  // e si riprova al giro dopo invece di buttare via una clip che sta girando.
  // Se insiste, il messaggio dice cosa controllare davvero: la chiave.
  if (st.stato === "fallito" && /recordinfo is null/i.test(st.error ?? "")) {
    const eta = Date.now() - new Date(job.created_at ?? Date.now()).getTime();
    if (eta < 3 * 60_000) {
      await supabase.from("studio_jobs").update({ progress: 5 }).eq("id", job.id);
      return "in_corso";
    }
    st.error = "il fornitore non riconosce questa generazione: la chiave KIE di questo brand non è quella con cui è partita. Controlla Integrazioni → KIE AI.";
  }

  if (st.stato === "fallito") {
    if (job.spend_id) await rilascia(job.spend_id, st.error);
    await supabase.from("studio_jobs").update({
      status: "error", error: st.error ?? "fallito", finished_at: new Date().toISOString(), cost_actual: 0,
    }).eq("id", job.id);
    await scenaFallita(job.scene_id, job.brand, lavoroDelJob(job.kind, job.input), st.error ?? "fallito", job.input?.stato_prima as string | null);
    if (st.error && SENZA_CREDITI.test(st.error)) segnaFornitoreASecco(job.brand);
    return "fallito";
  }

  const urls = st.urls ?? [];
  // «Completato» senza un file non è una consegna. Chiuderlo come fatto
  // lasciava la scena «in generazione» per sempre — nessuno scrive più
  // niente su di lei — e il job diceva `done` su un risultato che non esiste.
  if (!urls[0]) {
    const motivo = "il fornitore ha chiuso la generazione senza consegnare un file";
    if (job.spend_id) await rilascia(job.spend_id, motivo);
    const { data: chiuso } = await supabase.from("studio_jobs").update({
      status: "error", error: motivo, finished_at: new Date().toISOString(), cost_actual: 0,
    }).eq("id", job.id).in("status", ["queued", "running"]).select("id");
    if (chiuso?.length) {
      await scenaFallita(job.scene_id, job.brand, lavoroDelJob(job.kind, job.input), motivo, job.input?.stato_prima as string | null);
    }
    return "fallito";
  }

  // Il TRAVASO alla consegna: il file appena arrivato passa subito nel nostro
  // storage, così libreria, scena e riferimenti nascono già con un URL che
  // non scade. Best-effort con timeout corto — il collettore ha 30 secondi in
  // tutto — e se non ce la fa si scrive l'URL del fornitore come prima: lo
  // sweep di `/api/cron/travaso` è la rete sotto.
  if (urls[0]) {
    const nostro = await travasa(urls[0], job.brand, { timeoutMs: 15_000 }).catch(() => null);
    if (nostro) urls[0] = nostro;
  }

  // Il costo reale passa dal LISTINO VERSIONATO (`listino_fornitori`), non da
  // uno scalare in configurazione: il prezzo di un credito ha una data di
  // inizio, e il costo di marzo non deve cambiare perché il fornitore ha
  // ritoccato il listino ad agosto.
  //
  // Quando non è ricostruibile, `actual` resta VUOTO. Ricopiarci dentro la
  // stima è quello che si faceva prima, e rendeva un'ipotesi indistinguibile
  // da una conferma per chiunque sommi quella colonna.
  const giorno = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Rome" });
  const reale = await costoReale({
    provider: job.provider ?? "kie",
    giorno,
    euroDalProvider: st.costo ?? null,
    crediti: st.crediti ?? null,
  });
  const costoEuro = reale.eur ?? job.cost_estimate;
  const stimato = reale.eur == null;
  // LA PRESA, atomica: il polling della pagina e il callback del collettore
  // arrivano insieme, e il check sullo status letto in testa non basta — due
  // chiamate concorrenti lo passavano entrambe e l'asset entrava in libreria
  // DUE volte (job 386 → due righe a 130ms). Chi vince questo UPDATE
  // condizionato scrive gli asset; chi perde esce qui.
  // `cost_actual` prende SOLO il costo confermato dal fornitore. Ricopiarci
  // la stima è quello che rendeva ogni card della libreria «reale» — e la
  // regola scritta per `ai_spend.actual` valeva anche qui, solo che nessuno
  // l'aveva applicata. Chi legge ripiega su `cost_estimate` e lo dice.
  const { data: presa } = await supabase.from("studio_jobs").update({
    status: "done", progress: 100,
    output: { urls, crediti: st.crediti ?? null, costo_stimato: stimato },
    cost_actual: stimato ? null : costoEuro, finished_at: new Date().toISOString(),
  }).eq("id", job.id).in("status", ["queued", "running"]).select("id");
  if (!presa || presa.length === 0) return "già_chiuso";

  if (job.spend_id) {
    // `actual` prende solo il costo confermato; l'addebito al cliente ripiega
    // sulla stima, perché una clip consegnata va pagata anche quando il
    // fornitore non ha ancora detto quanto è costata a noi.
    await consolida(job.spend_id, reale.eur, reale.nota, costoEuro);
  }

  const input = (job.input as Record<string, unknown>) ?? {};

  // Solo i RITRATTI diventano riferimenti bloccati: sono le foto che tengono
  // il volto. Una scena generata con lo stesso avatar entra invece nella sua
  // libreria — altrimenti ogni clip inquinerebbe l'identità del personaggio.
  if (urls[0] && job.avatar_id && input.ancora === true) {
    const av = await supabase.from("studio_avatars").select("reference_urls")
      .eq("id", job.avatar_id).eq("brand", job.brand).maybeSingle();
    const refs = [...(((av.data as { reference_urls: string[] } | null)?.reference_urls) ?? []), urls[0]].slice(0, 6);
    await supabase.from("studio_avatars").update({ reference_urls: refs, updated_at: new Date().toISOString() })
      .eq("id", job.avatar_id).eq("brand", job.brand);
  }

  // L'asset entra in libreria con prompt e modello: senza, una cosa venuta
  // bene non si può rifare.
  if (urls[0]) {
    await supabase.from("studio_assets").insert({
      brand: job.brand, project_id: job.project_id, scene_id: job.scene_id,
      avatar_id: job.avatar_id, style: (input.style as string) ?? null,
      parent_id: (input.parent_id as number) ?? null, op: (input.op as string) ?? null,
      kind: job.kind === "video" ? "video" : "image",
      url: urls[0], source: "generated",
      prompt: String(input.prompt ?? ""),
      // Il modello che l'ha prodotta, non `null`: il commento sopra lo
      // prometteva e la colonna restava vuota su tutte e 409 le generazioni.
      // Col catalogo a otto motori che vogliono l'input a modo loro, il prompt
      // da solo non rifà niente — «venuta bene» senza sapere con cosa è una
      // cosa che non si ripete.
      model: job.model ?? null, meta: { job_id: job.id, urls },
    });

    const sc = input.op === "candidato" ? null : await leggiScena(job.scene_id, job.brand);
    if (sc) {
      const slot = String(input.slot ?? "start");
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      // Una clip nata per essere doppiata (`op: clip_doppiata`, vedi
      // strada-audio.ts) non è finita: ha la voce del modello video, e la
      // scena resta «da ridoppiare» finché il lip-sync con la voce del brand
      // non arriva. Il ridoppio si accoda qui, e il giro di coda che segue
      // ogni callback lo avvia. Il lip-sync stesso (`op: lipsync`) chiude.
      // Lo stato e l'errore li decide `dopoConsegna`: il successo pulisce
      // l'errore del tentativo prima, che restava scritto su scene pronte.
      const lavoro = lavoroDelJob(job.kind, input);
      const daDoppiare = job.kind === "video" && input.op === "clip_doppiata";
      if (job.kind === "video") patch.video_url = urls[0];
      else if (slot === "end") patch.end_image_url = urls[0];
      else patch.start_image_url = urls[0];
      Object.assign(patch, dopoConsegna({ ...sc, ...patch } as Materiale, lavoro));
      await supabase.from("studio_scenes").update(patch).eq("id", sc.id).eq("brand", job.brand);
      if (daDoppiare) await accodaRidoppio(job.brand, job.project_id, sc.id);
    }
  }
  return "completato";
}

/**
 * Mette in coda il ridoppio di una scena appena girata. L'indice unico
 * sulle voci aperte (scena, tipo) fa sì che un «Genera tutto» concorrente non
 * ne produca due: il conflitto è la risposta giusta, non un errore.
 */
async function accodaRidoppio(brand: string, projectId: number | null, sceneId: number): Promise<void> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("studio_scenes").select("idx").eq("id", sceneId).eq("brand", brand).maybeSingle();
  const idx = Number((data as { idx: number } | null)?.idx ?? 0);
  const { error } = await supabase.from("studio_coda").insert({
    brand, project_id: projectId, scene_id: sceneId, tipo: "lipsync", ordine: 2000 + idx,
  });
  if (error && !/duplicate|unique|23505/i.test(error.message)) {
    console.error("[jobs] ridoppio non accodato:", error.message);
  }
}

/**
 * Conclude il job che porta questo id del fornitore.
 *
 * È la porta del collettore: il webhook conosce il suo `taskId`, non il nostro.
 * Non filtra per brand di proposito — è il job a dire di chi è.
 */
export async function concludiPerExternalId(externalId: string): Promise<{ esito: EsitoConclusione; jobId: number | null }> {
  const supabase = getServerSupabase();
  // audit-tenant: ok — il collettore cerca per id del FORNITORE e non ha un brand
  // da cui filtrare: un webhook non porta cookie, ed è il job a dire di chi è.
  const { data } = await supabase.from("studio_jobs")
    .select("id").eq("external_id", externalId)
    .order("id", { ascending: false }).limit(1).maybeSingle();
  const id = (data as { id: number } | null)?.id ?? null;
  if (!id) return { esito: "ignoto", jobId: null };
  return { esito: await concludiJob(id), jobId: id };
}

/**
 * Aggiorna i job in corso interrogando il provider. Idempotente: chiamarla due
 * volte non riconsolida due volte il budget, perché lo stato cambia solo la
 * prima. La chiama sia l'interfaccia sia l'MCP quando si chiede lo stato.
 */
export async function aggiornaJobInCorso(limite = 20): Promise<{ aggiornati: number; completati: number; falliti: number }> {
  return riconcilia(limite, await brandAttivo());
}

/**
 * La stessa riconciliazione, su TUTTI i brand.
 *
 * `aggiornaJobInCorso` filtra per il brand attivo, che è giusto quando la chiama
 * una pagina: sei dentro un cliente e guardi il suo lavoro. Ma allora i job di
 * un altro cliente restano `running` finché qualcuno non apre *quel* brand — e
 * se quel cliente ha chiuso la scheda, per sempre. Questa è la versione che
 * chiama la Routine notturna, dove non esiste un brand attivo perché non esiste
 * nessuno che guarda.
 */
export async function riconciliaTuttiIBrand(limite = 60): Promise<{ aggiornati: number; completati: number; falliti: number }> {
  return riconcilia(limite, null);
}

async function riconcilia(limite: number, brand: string | null): Promise<{ aggiornati: number; completati: number; falliti: number }> {
  const supabase = getServerSupabase();
  const scaduti = await chiudiJobScaduti(brand ?? undefined);
  let q = supabase.from("studio_jobs")
    .select("id, brand").in("status", ["queued", "running"])
    .not("external_id", "is", null)
    .order("created_at", { ascending: true }).limit(limite);
  if (brand) q = q.eq("brand", brand);
  const { data } = await q;

  const jobs = (data as { id: number; brand: string }[] | null) ?? [];
  let completati = 0, aggiornati = 0;
  // I job scaduti contano come falliti: lo sono, e il budget è già stato reso.
  let falliti = scaduti;

  // A GRUPPI, non uno alla volta.
  //
  // Ogni `concludiJob` è una chiamata HTTP al fornitore. In fila, con il picco
  // misurato di 22 job in volo, sono 22 andate e ritorni dentro UNA richiesta:
  // a 300 ms l'una fanno sette secondi buoni, e quando il fornitore rallenta
  // la richiesta va in timeout — cioè proprio quando la riconciliazione
  // servirebbe di più, smette di funzionare.
  //
  // Cinque per volta e non tutti insieme: `concludiJob` scrive, e la presa
  // atomica che protegge dalla doppia chiusura è un UPDATE condizionato — con
  // ventidue scritture simultanee funziona lo stesso, ma si mette sotto
  // pressione il database per guadagnare mezzo secondo.
  for (let i = 0; i < jobs.length; i += 5) {
    const gruppo = jobs.slice(i, i + 5);
    const esiti = await Promise.all(gruppo.map((j) => concludiJob(j.id).catch(() => "ignoto" as const)));
    for (const esito of esiti) {
      aggiornati += 1;
      if (esito === "completato") completati += 1;
      if (esito === "fallito") falliti += 1;
    }
  }

  return { aggiornati, completati, falliti };
}

/**
 * La spina di un long form: un avatar HeyGen che legge un copione intero.
 *
 * Non passa da `avvia()` — che risolve il modello dal catalogo e prende la
 * stima dalla sua riga — perché qui la stima **dipende dalla durata**: una
 * spina da quattro minuti costa otto volte una da trenta secondi, e una
 * stima piatta o ferma la generazione per niente o non ferma niente.
 *
 * Tutto il resto è identico agli altri job, di proposito: stessa
 * prenotazione, stessa riga in `studio_jobs`, stesso `concludiJob` che
 * scrive la clip sulla scena e la mette in libreria. Il fornitore cambia,
 * la macchina no.
 */
export async function avviaSpina(opts: {
  testo: string;
  avatarId: string;
  avatarGenere?: "avatar" | "foto";
  voiceId: string;
  audioUrl?: string | null;
  formato?: "9:16" | "1:1" | "16:9";
  /** quanto durerà, dal piano: è il numero su cui si prenota il budget */
  secondiStimati: number;
  projectId?: number | null;
  sceneId?: number | null;
}): Promise<AvvioJob> {
  const supabase = getServerSupabase();
  const { creaSpina, heygenConfig, stimaSpina } = await import("./heygen");

  const cfg = await heygenConfig();
  if (!cfg) return { ok: false, error: "HeyGen non è collegato: incolla la chiave in Integrazioni → HeyGen." };

  const secondi = Math.max(1, opts.secondiStimati);
  if (secondi > cfg.limiteS) {
    return {
      ok: false,
      error: `Questa spina durerebbe ${Math.round(secondi)}s e il tetto per render è ${cfg.limiteS}s: spezza il copione, non troncarlo.`,
    };
  }
  // La stima viene dal MOTORE che si sta usando, non da un numero piatto:
  // HeyGen fattura al secondo e la tariffa al secondo dipende dall'avatar —
  // fra uno studio avatar e un talking photo ci sono 2,6 volte, e prenotare
  // meno del vero significa un tetto che non ferma niente.
  const st = await stimaSpina(secondi, opts.avatarGenere);
  if (st.euro == null) {
    return {
      ok: false,
      error: "Il prezzo del credito HeyGen non è nel listino, quindi non so quanto costerebbe questa spina e non posso prenotarla sul tetto. Aggiungi la riga `heygen/credito` in `listino_fornitori`, oppure scrivi il tuo € al minuto in Integrazioni → HeyGen.",
    };
  }
  const stima = st.euro;

  const p = await prenota(stima, {
    provider: "heygen", kind: "video", note: `spina heygen ${Math.round(secondi)}s · ${st.motore} · ${st.fonte}`,
    projectId: opts.projectId ?? null,
  });
  if (!p.ok) return { ok: false, error: p.error };

  const task = await creaSpina({
    testo: opts.testo, avatarId: opts.avatarId, avatarGenere: opts.avatarGenere,
    voiceId: opts.voiceId, audioUrl: opts.audioUrl, formato: opts.formato,
    callbackUrl: (await urlCallback()) ?? undefined,
  });
  if (!task.ok) {
    await rilascia(p.spendId, task.error);
    // Stessa regola degli altri job: un fallimento all'avvio lascia una riga,
    // o da fuori sembra che il sistema si sia bloccato.
    await supabase.from("studio_jobs").insert({
      brand: (await brandAttivo()),
      project_id: opts.projectId ?? null, scene_id: opts.sceneId ?? null,
      provider: "heygen", kind: "video", model: "heygen/avatar-video",
      input: { prompt: opts.testo.slice(0, 500), op: "spina", secondi },
      status: "error", error: task.error,
      cost_estimate: stima, cost_actual: 0, spend_id: p.spendId,
      started_at: new Date().toISOString(), finished_at: new Date().toISOString(),
    });
    if (opts.sceneId) {
      await supabase.from("studio_scenes")
        .update({ status: "error", error: task.error.slice(0, 1000) })
        .eq("id", opts.sceneId).eq("brand", (await brandAttivo()));
    }
    return { ok: false, error: task.error };
  }

  const { data, error } = await supabase.from("studio_jobs").insert({
    brand: (await brandAttivo()),
    project_id: opts.projectId ?? null, scene_id: opts.sceneId ?? null,
    provider: "heygen", kind: "video", model: task.model,
    prompt_finale: opts.testo.slice(0, 4000),
    input: {
      prompt: opts.testo.slice(0, 500), op: "spina", secondi,
      avatar_id: opts.avatarId, voice_id: opts.voiceId, formato: opts.formato ?? "9:16",
    },
    external_id: task.externalId, status: "running",
    cost_estimate: stima, spend_id: p.spendId,
    started_at: new Date().toISOString(),
  }).select("id").single();

  if (error) { await rilascia(p.spendId, error.message); return { ok: false, error: error.message }; }
  await supabase.from("ai_spend").update({ ref: String(task.externalId) }).eq("id", p.spendId);

  return {
    ok: true, job_id: (data as { id: number }).id, external_id: task.externalId,
    stima, residuo: p.residuoDopo, modello: "HeyGen · avatar", provider: "heygen",
  };
}
