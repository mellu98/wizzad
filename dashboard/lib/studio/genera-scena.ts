import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { fotoProdotto } from "@/lib/studio/prodotto-refs";
import { avviaImmagine, avviaVideo, avviaVideoParlante, avviaLipSync } from "@/lib/studio/jobs";
import { sintetizzaVoce, elevenConfig } from "@/lib/studio/elevenlabs";
import { stradaAudio } from "@/lib/studio/strada-audio";
import { deduciMani } from "@/lib/studio/mani";
import { regiaScena } from "@/lib/studio/coda-conti";
import { promptVestiario } from "@/lib/studio/vestiari";
import { linguaProgetto } from "@/lib/lingua-attiva";
import { stileEffettivo } from "@/lib/studio/stili-db";
import type { StileAd } from "@/lib/studio/styles";
import { risolviModello, slotRiferimenti, listaModelli, type Modello } from "@/lib/studio/models";
import { MODELLO_PARLANTE, eParlante, motoreSilenzioso, tettoPromptParlante } from "@/lib/studio/modelli-input";
import { allocaSlot, perderebbeIlVolto, contestoEffettivo, descriviAmbiente, cartaTesto, ancoraIdentita } from "@/lib/studio/coerenza";
import type { Riferimento, CartaIdentita, Ambiente } from "@/lib/studio/coerenza";
import { promptImmagine, promptVideoDettaglio, verificaSpeech, NESSUNO_IN_CAMPO } from "@/lib/studio/prompting";
import { descriviPersonaggio, etichettaRiferimenti, schedaVoce } from "@/lib/studio/formati";
import { brandAttivo } from "@/lib/brand";
import { promptEmozione } from "@/lib/studio/emozioni";

/**
 * Le generazioni di UNA scena: immagine, clip, voce, lip-sync.
 *
 * Fino a ieri questa logica viveva dentro `app/api/studio/genera/route.ts` —
 * 205 righe per l'immagine, 155 per la clip — e l'unico modo di generare era
 * una richiesta HTTP: chi doveva far avanzare una coda dal server non poteva
 * riusare niente senza ricopiare il montaggio del prompt, la catena di
 * coerenza e le guardie. Ricopiare quel blocco è come si ottengono due
 * versioni della stessa regola che divergono al primo ritocco.
 *
 * Ora la rotta è un adattatore sottile e la COSA vive qui, chiamabile da:
 *  - la rotta stessa (l'utente preme un bottone);
 *  - l'esecutore della coda (`lib/studio/coda.ts`), dentro `conBrand(brand)`.
 *
 * Il brand arriva SEMPRE da `brandAttivo()`: nella rotta è la sessione, nella
 * coda è il `conBrand` dell'esecutore. Nessuna di queste funzioni accetta un
 * brand come parametro — un brand passato a mano è un confine che qualcuno
 * prima o poi passa sbagliato.
 */

export type EsitoScena =
  | ({ ok: true } & Record<string, unknown>)
  | { ok: false; error: string; status: number };

type Scena = Record<string, unknown> & {
  studio_projects?: {
    aspect_ratio: string; avatar_id: number | null; ambiente_id?: number | null;
    voice_id: string | null; style: string | null; kie_voice_id: string | null;
    set_url?: string | null; set_nota?: string | null;
    /** lo stile degli inserti: gli inserti hanno il loro mondo visivo */
    stile_broll?: string | null;
    /** il motore video scelto sull'ad: se c'è, non si scavalca */
    video_model_id?: number | null;
  };
};

type Contesto = {
  sc: Scena;
  stile: StileAd;
  BRAND: string;
  supabase: ReturnType<typeof getServerSupabase>;
  vociAvatar: () => Promise<{ voice_id: string | null; kie_voice_id: string | null }>;
};

/**
 * La scena, il suo stile e la catena delle voci: il contesto comune alle
 * quattro generazioni. Un solo punto di lettura = un solo punto in cui il
 * confine di tenant si controlla.
 */
async function contestoScena(sid: number): Promise<Contesto | { ok: false; error: string; status: number }> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  // `!project_id`: fra scene e progetti le relazioni sono due (anche
  // `studio_projects.spina_scene_id`), e un embed senza indicazione risponde
  // «ambiguo» invece dei dati. Senza il controllo dell'errore qui sotto quel
  // rifiuto diventava «Scena inesistente» — sei giorni senza una generazione.
  const { data, error } = await supabase.from("studio_scenes")
    .select("id, project_id, prompt, speech, duration_s, start_image_url, video_url, audio_url, voice_id, shot, avatar_id, luogo_id, ambiente_id, ref_urls, layout, mood, audio_mode, direttive, parent_scene_id, studio_projects!project_id(aspect_ratio, avatar_id, ambiente_id, voice_id, style, kie_voice_id, set_url, set_nota, stile_broll, video_model_id)")
    .eq("id", sid).eq("brand", BRAND).maybeSingle();
  if (error) return { ok: false, error: `Lettura della scena non riuscita: ${error.message}`, status: 500 };
  const sc = data as Scena | null;
  if (!sc) return { ok: false, error: "Scena inesistente", status: 404 };
  // Lo stile del progetto entra in OGNI generazione: è il pacchetto di regole
  // che tiene le sette scene nello stesso mondo visivo.
  //
  // Con una sola eccezione, ed è quella che rende usabili le ads
  // divulgative: un INSERTO ha il suo mondo. Il presentatore sta in clay e
  // l'anatomia in 3D — il contrasto è ciò che fa capire che quello è una
  // PROVA e non un'altra battuta della storia. Una sezione anatomica in
  // plastilina non dimostra niente.
  //
  // Un inserto è una scena FIGLIA, oppure una scena muta che non porta
  // nessun volto (il formato a voce fuori campo «broll», dove non c'è
  // nessuno in campo). La condizione «muta» da sola era troppo larga: nel
  // voiceover «racconto» il protagonista sta in scene mute, e con uno stile
  // inserto impostato sarebbe finito lui in plastilina — cioè l'ad avrebbe
  // cambiato mondo visivo proprio dove si vede la persona.
  const eInserto = !!sc.parent_scene_id
    || (sc.audio_mode === "muta" && !sc.avatar_id && !sc.studio_projects?.avatar_id);
  const stileBroll = sc.studio_projects?.stile_broll ?? null;
  const stile = eInserto && stileBroll
    ? await stileEffettivo(stileBroll, BRAND).catch(() => stileEffettivo(sc.studio_projects?.style, BRAND))
    : await stileEffettivo(sc.studio_projects?.style, BRAND);

  // La catena di coerenza della voce: scena (scelta esplicita) → AVATAR della
  // scena → progetto. La voce è identità del personaggio quanto il volto:
  // lo stesso avatar deve suonare uguale in ogni clip. La voce NARRANTE
  // fuoricampo resta invece del progetto (voce unica): non è un personaggio.
  async function vociAvatar(): Promise<{ voice_id: string | null; kie_voice_id: string | null }> {
    const avId = (sc!.avatar_id as number | null) ?? sc!.studio_projects?.avatar_id ?? null;
    if (!avId) return { voice_id: null, kie_voice_id: null };
    const r = await supabase.from("studio_avatars")
      .select("voice_id, kie_voice_id").eq("id", avId).eq("brand", BRAND).maybeSingle();
    return (r.data as { voice_id: string | null; kie_voice_id: string | null } | null)
      ?? { voice_id: null, kie_voice_id: null };
  }

  return { sc, stile, BRAND, supabase, vociAvatar };
}

// ─────────────────────────────────────────────────────────────
// La voce della scena (ElevenLabs, abbonamento flat)
// ─────────────────────────────────────────────────────────────

export async function generaVoceScena(
  sid: number,
  /** `tempi`: le parole coi loro tempi sulla riga della libreria, per i sottotitoli di questa voce */
  opts: { tempi?: boolean } = {},
): Promise<EsitoScena> {
  const ctx = await contestoScena(sid);
  if ("ok" in ctx) return ctx;
  const { sc, BRAND, vociAvatar } = ctx;
  // Stessa risposta di /api/studio/voce/parla: su una scena muta il motivo
  // vero è la scena, non la voce che manca.
  if (sc.audio_mode === "muta") {
    return { ok: false, status: 400, error: "Questa scena è muta: cambia il modo audio se vuoi il parlato." };
  }

  const vAv = await vociAvatar();
  const r = await sintetizzaVoce({
    testo: String(sc.speech ?? ""),
    voiceId: (sc.voice_id as string | null) ?? vAv.voice_id ?? sc.studio_projects?.voice_id ?? null,
    sceneId: sid,
    lingua: await linguaProgetto(Number(sc.project_id), BRAND),
    emozione: sc.mood as string | null,
    tempi: opts.tempi === true,
  });
  if (!r.ok) return { ok: false, error: r.error, status: 400 };
  return { ok: true, audio_url: r.url, caratteri: r.caratteri };
}

// ─────────────────────────────────────────────────────────────
// Il ridoppio lip-sync (Kling via KIE)
// ─────────────────────────────────────────────────────────────

// La clip esistente si ridoppia: le labbra si rifanno sull'audio nuovo e la
// voce si sostituisce. La voce preferita è quella KIE tracciata sul progetto
// (più naturale di una TTS piatta); in mancanza, la traccia ElevenLabs.
export async function generaLipSyncScena(sid: number): Promise<EsitoScena> {
  const ctx = await contestoScena(sid);
  if ("ok" in ctx) return ctx;
  const { sc, stile, BRAND, vociAvatar } = ctx;

  // L'oggetto parlante non si ridoppia: Kling aggancia le labbra di un
  // VOLTO UMANO, e sulla bocca di un oggetto fallisce o inventa una faccia.
  if (stile.prodottoComeVolto) {
    return { ok: false, status: 400, error: "Con l'oggetto parlante il lip-sync Kling non funziona: lavora su volti umani. La bocca dell'oggetto la anima il dialogo nativo del modello video — audio «parlata»." };
  }
  const videoUrl = String(sc.video_url ?? "").trim();
  if (!videoUrl) return { ok: false, status: 400, error: "La scena non ha ancora una clip: il lip-sync ridoppia una clip esistente." };
  const speechL = String(sc.speech ?? "").trim();
  // La voce KIE del personaggio vince su quella del progetto: coerenza
  // prima di tutto — lo stesso avatar, la stessa voce, in ogni clip.
  const vAvL = await vociAvatar();
  let audioScena = String(sc.audio_url ?? "").trim();
  const lingId = await linguaProgetto(Number(sc.project_id), BRAND);
  if (!audioScena) {
    // Il ridoppio si fa l'audio da solo: ElevenLabs legge la battuta con la
    // voce della scena (o dell'avatar, o del progetto) e le labbra si rifanno
    // su quella. Il vecchio modo «testo + voce KIE» non esiste più: il
    // lip-sync del market è solo audio-driven, e l'audio di qualità è questo.
    if (!speechL) {
      return { ok: false, status: 400, error: "La scena non ha né una battuta né una traccia audio: non c'è niente da doppiare." };
    }
    const svL = await sintetizzaVoce({
      testo: speechL,
      voiceId: (sc.voice_id as string | null) ?? vAvL.voice_id ?? sc.studio_projects?.voice_id ?? null,
      sceneId: sid,
      lingua: lingId,
      emozione: sc.mood as string | null,
    });
    if (!svL.ok) {
      return { ok: false, status: 400, error: `Il ridoppio parte dall'audio, e l'audio lo fa ElevenLabs: ${svL.error}` };
    }
    audioScena = svL.url;
  }
  const rl = await avviaLipSync({
    videoUrl, audioUrl: audioScena,
    projectId: Number(sc.project_id), sceneId: sid,
    avatarId: (sc.avatar_id as number | null) ?? sc.studio_projects?.avatar_id ?? null,
    stile: stile.id,
  });
  // Lo stato della scena lo scrive `avviaLipSync` con le regole di
  // stato-scena.ts: una scena in `ritocco` resta tale finché il ridoppio non
  // torna, o sembrerebbe pronta a metà lavoro.
  if (!rl.ok) return { ok: false, error: rl.error, status: 400 };
  return {
    ok: true, job_id: rl.job_id, stima: rl.stima, residuo: rl.residuo,
    modello: rl.modello, modo: "audio_scena",
  };
}

// ─────────────────────────────────────────────────────────────
// L'immagine della scena (il frame che tiene la coerenza)
// ─────────────────────────────────────────────────────────────

export async function generaImmagineScena(
  sid: number,
  opts: { prompt?: string | null; slot?: "start" | "end"; modello?: string | number | null; candidato?: boolean } = {},
): Promise<EsitoScena> {
  const ctx = await contestoScena(sid);
  if ("ok" in ctx) return ctx;
  const { sc, stile, BRAND, supabase } = ctx;

  // La regia dell'inserto può stare in `direttive`: è il riquadro B-ROLL
  // dello Storyboard, l'unico testo che un inserto ha. Chiedergli un
  // «prompt» che nessuna schermata gli fa scrivere era un vicolo cieco.
  const prompt = (opts.prompt ?? regiaScena({
    prompt: (sc.prompt as string | null) ?? null,
    direttive: (sc.direttive as string | null) ?? null,
    parent_scene_id: (sc.parent_scene_id as number | null) ?? null,
  })).trim();
  if (!prompt) {
    return {
      ok: false, status: 400,
      error: sc.parent_scene_id
        ? "L'inserto non dice cosa si vede: scrivilo nel riquadro B-ROLL e riprova."
        : "La scena non ha una regia: scrivi il prompt prima di generare",
    };
  }

  let riferimenti: string[] = [];
  let chiE = "";
  let seedAvatar: string | null = null;
  let etichetteVolti: { url: string; cosa: string }[] = [];
  // La composizione split porta DUE personaggi: le foto di entrambi entrano,
  // etichettate per lato — senza dire quale volto è di chi, il modello li fonde.
  const layout = sc.layout as { tipo?: string; sinistra?: { avatar_id?: number | null }; destra?: { avatar_id?: number | null } } | null;
  // Il LUOGO della scena: le sue immagini ancorano il dove (il ristorante 1
  // resta il ristorante 1), e il suo avatar «di casa» entra nella catena
  // del volto. Catena: scena → luogo → progetto.
  let luogoRefs: string[] = [];
  let luogoNome = "";
  let luogoAvatarId: number | null = null;
  if (sc.luogo_id) {
    const luR = await supabase.from("studio_luoghi").select("name, reference_urls, avatar_id")
      .eq("id", Number(sc.luogo_id)).eq("brand", BRAND).maybeSingle();
    const lu = luR.data as { name: string; reference_urls: string[]; avatar_id: number | null } | null;
    // Niente taglio qui: quanti ne entrano lo decide l'allocatore in fondo,
    // guardando la capienza vera del modello. Tagliare due volte, in due
    // punti diversi, è come si perdevano gli slot del contesto.
    luogoRefs = lu?.reference_urls ?? [];
    luogoNome = lu?.name ?? "";
    luogoAvatarId = lu?.avatar_id ?? null;
  }

  // L'AMBIENTE: vestiti + luogo + luce + inquadratura salvati insieme.
  // È la cosa che tiene coerenti venti clip: cambiarne uno solo fra due
  // riprese si vede, e sono i quattro che si dimenticano.
  // Catena: scena → progetto, come per l'avatar.
  let ambiente: Ambiente | null = null;
  let ambienteRefs: string[] = [];
  const ambienteId = (sc.ambiente_id as number | null)
    ?? (sc.studio_projects?.ambiente_id ?? null);
  if (ambienteId) {
    const amR = await supabase.from("studio_ambienti")
      .select("name, outfit, luce, inquadratura, reference_urls, studio_luoghi(name, reference_urls)")
      .eq("id", Number(ambienteId)).eq("brand", BRAND).maybeSingle();
    const am = amR.data as {
      name: string; outfit: string | null; luce: string | null; inquadratura: string | null;
      reference_urls: string[]; studio_luoghi?: { name: string; reference_urls: string[] } | null;
    } | null;
    if (am) {
      ambiente = {
        nome: am.name, outfit: am.outfit, luce: am.luce, inquadratura: am.inquadratura,
        luogo: am.studio_luoghi?.name ?? luogoNome ?? null,
      };
      ambienteRefs = am.reference_urls ?? [];
      // Il luogo dell'ambiente vale come quello della scena quando la scena
      // non ne dichiara uno suo: così una serie non deve ripeterlo ogni volta.
      if (!luogoRefs.length && am.studio_luoghi?.reference_urls?.length) {
        luogoRefs = am.studio_luoghi.reference_urls;
        luogoNome = am.studio_luoghi.name;
      }
    }
  }
  // L'avatar della scena vince su quello del progetto: un'ad con due
  // personaggi (Marco e Luca) non può avere un volto solo.
  //
  // Su un INSERTO il volto non si eredita. Un b-roll esiste per mostrare la
  // cosa, e con l'ereditarietà si portava dentro le foto del presentatore:
  // la faccia di chi parla ricompariva nell'inserto che avrebbe dovuto
  // sostituirla. Qui vale solo la scelta esplicita — vuoto = nessuno, e
  // quando le mani o la persona servono davvero l'avatar si sceglie sulla
  // riga dell'inserto.
  const avatarId = sc.parent_scene_id
    ? (sc.avatar_id as number | null) ?? null
    : (sc.avatar_id as number | null) ?? luogoAvatarId ?? sc.studio_projects?.avatar_id ?? null;
  const eComposta = layout?.tipo === "split" || layout?.tipo === "profondita";
  if (eComposta && (layout?.sinistra?.avatar_id || layout?.destra?.avatar_id)) {
    const nomiLati: [string, number | null | undefined][] = layout!.tipo === "profondita"
      ? [["FOREGROUND", layout!.sinistra?.avatar_id], ["BACKGROUND", layout!.destra?.avatar_id]]
      : [["LEFT half", layout!.sinistra?.avatar_id], ["RIGHT half", layout!.destra?.avatar_id]];
    for (const [latoNome, latoAv] of nomiLati) {
      if (!latoAv) continue;
      const av = await supabase.from("studio_avatars").select("reference_urls, name, description").eq("id", latoAv).eq("brand", BRAND).maybeSingle();
      const a = av.data as { reference_urls: string[]; name: string; description: string | null } | null;
      const foto = (a?.reference_urls ?? []).slice(0, 2);
      riferimenti = [...riferimenti, ...foto];
      etichetteVolti = [...etichetteVolti, ...foto.map(() => ({
        url: "", cosa: `a reference photo of ${a?.name ?? "the character"} — the character in the ${latoNome}: same face, same age, same build`,
      }))];
    }
  } else if (avatarId && !stile.prodottoComeVolto) {
    const av = await supabase.from("studio_avatars").select("reference_urls, name, description, carta, seed, vestiario").eq("id", avatarId).eq("brand", BRAND).maybeSingle();
    const a = av.data as { reference_urls: string[]; name: string; description: string | null; carta: CartaIdentita | null; seed: string | null; vestiario: string | null } | null;
    seedAvatar = a?.seed ?? null;
    riferimenti = a?.reference_urls ?? [];
    // Allegare le foto non basta: il modello non sa quale parte deve tenere.
    // La descrizione va RIPETUTA a ogni generazione (formati.ts, fondamentale 1).
    //
    // La CARTA D'IDENTITÀ vince sulla descrizione libera quando c'è: è
    // scritta sempre con le stesse parole nello stesso ordine, e due
    // parafrasi dello stesso personaggio sono due personaggi.
    const carta = cartaTesto(a?.name ?? "the character", a?.carta ?? null);
    // Il vestiario entra anche con la carta d'identità: la carta tiene il
    // volto, i vestiti li tiene questa riga.
    chiE = carta
      ? [carta, ancoraIdentita(riferimenti.length ? "foto" : "testo"), promptVestiario(a?.vestiario)].filter(Boolean).join(" ")
      : (riferimenti.length ? descriviPersonaggio(a?.name ?? "the character", a?.description ?? null, "foto", a?.vestiario) : "");
  }
  // L'oggetto parlante: il personaggio È il prodotto. I volti umani non
  // entrano mai (mescolarli produce ibridi), e le foto del prodotto sono
  // l'identità — obbligatorie come le foto dell'avatar altrove.
  if (stile.prodottoComeVolto) {
    chiE = "The character of this ad is the PRODUCT itself, anthropomorphized with a mouth and nothing else — no eyes, no arms, no human anywhere in the scene.";
  }
  // Il prodotto vero, dalla Bibbia: quando la scena lo tiene in mano — o
  // quando il prodotto È il personaggio — le foto reali entrano come
  // riferimenti etichettati. Senza, il modello inventa un prodotto non tuo.
  let refProdotto: string[] = [];
  if ((sc.shot ?? "") === "prodotto" || stile.prodottoComeVolto) {
    refProdotto = await fotoProdotto(2);
    if (stile.prodottoComeVolto && refProdotto.length === 0) {
      return { ok: false, status: 400, error: "L'oggetto parlante vive sulle foto REALI del prodotto e la Bibbia non ne ha: caricale in Prodotto, o l'oggetto in scena non sarà il tuo." };
    }
  }
  // Il set standard del progetto, se impostato.
  const setUrl = sc.studio_projects?.set_url ?? null;
  const setNota = (sc.studio_projects?.set_nota ?? "").trim().slice(0, 200);

  // I riferimenti della SCENA (un logo, un pack, una grafica): elementi che
  // il modello non può inventare e che devono comparire come sono.
  const refScena = (Array.isArray(sc.ref_urls) ? (sc.ref_urls as string[]) : []).slice(0, 4);
  // Set e ambiente dichiarano le stesse quattro cose. Quando ci sono
  // entrambi vince il fotogramma — una foto è prova, una descrizione è
  // un'intenzione — e l'ambiente tace, foto dell'outfit comprese.
  const contesto = contestoEffettivo(setUrl, ambiente);
  if (setUrl) ambienteRefs = [];
  // Un'unica mappa dei riferimenti: prima il volto, poi il prodotto, poi gli
  // elementi di scena. Due etichettature separate si contraddicono e il
  // modello fonde le immagini.
  // Coppie url+etichetta costruite INSIEME e tagliate insieme: tagliare le
  // immagini senza tagliare le etichette farebbe mentire la mappa al modello.
  const disponibili: Riferimento[] = [
    ...riferimenti.map((u, i) => ({
      url: u, ruolo: "volto" as const,
      etichetta: etichetteVolti[i]?.cosa ?? "a reference photo of the character",
    })),
    // Il SET STANDARD del progetto: il fotogramma che fissa vestiti, capelli,
    // ambiente e luce per tutte le clip. Sta subito dopo il volto perché è la
    // seconda cosa che il modello deve copiare invece di reinventare — ogni
    // generazione è a sé, e «come nella clip di prima» non vuol dire niente.
    ...(setUrl ? [{
      url: setUrl, ruolo: "set" as const,
      etichetta: `the SET of this ad — every shot happens in this exact setup: same wardrobe and clothing colours, same hair, same location and furniture, same lighting and camera position${setNota ? ` (${setNota})` : ""}. Keep it identical across shots; only the framing and the action change`,
    }] : []),
    // I VESTITI dell'ambiente: la seconda cosa che si vede cambiare fra due
    // clip della stessa serie, e la prima che il modello reinventa se non
    // gliela si mostra.
    ...ambienteRefs.map((u) => ({
      url: u, ruolo: "outfit" as const,
      etichetta: `the WARDROBE for this series${contesto?.nome ? ` («${contesto.nome}»)` : ""} — the character wears exactly these garments: same items, same colours, same fit, in every shot`,
    })),
    ...luogoRefs.map((u) => ({
      url: u, ruolo: "luogo" as const,
      etichetta: `the recurring LOCATION of this ad${luogoNome ? ` («${luogoNome}»)` : ""} — the scene takes place in this exact place: same room, same layout, same materials, same light`,
    })),
    ...refProdotto.map((u) => ({
      url: u, ruolo: "prodotto" as const,
      etichetta: stile.prodottoComeVolto
        ? "the REAL product that plays the talking character — keep its exact shape, colour and proportions; only a mouth is added, cut into its surface, made of the same material"
        : "a reference photo of the REAL product — the product in the scene must match it exactly: same shape, same colour, same proportions",
    })),
    ...refScena.map((u) => ({ url: u, ruolo: "scena" as const, etichetta: "a graphic element (logo or asset) that MUST appear in the scene exactly as shown — same shape, same colours, never redrawn" })),
  ];
  // Quanti ne entrano lo dice il MODELLO, non un numero scritto a mano.
  // Prima qui c'era `.slice(0, 8)` mentre Nano Banana 2 ne accetta 14: sei
  // slot buttati, cioè esattamente lo spazio di vestiti, luogo e luce.
  // L'allocatore è deterministico — stessi ingressi, stessa lista, stesso
  // ordine — ed è quella proprietà a far somigliare venti clip fra loro.
  // Il modello è quello che verrà USATO: se la chiamata ne chiede uno, è il
  // suo; contare gli slot del predefinito del progetto allegava 14 immagini a
  // un motore che ne accetta 8, e le ultime — il prodotto, il logo — cadevano.
  const cap = await slotRiferimenti({ kind: "image", richiesto: opts.modello ?? null, progettoId: Number(sc.project_id) });
  // Un modello che non accetta riferimenti fa uscire una lista vuota anche
  // con sei foto dell'avatar in mano: senza questo controllo la generazione
  // partirebbe con un'altra faccia, e lo scopriresti a clip pagate.
  if (!cap.accetta && perderebbeIlVolto(disponibili, cap.max)) {
    return { ok: false, status: 400, error: `"${cap.label}" non accetta immagini di riferimento: il volto dell'avatar non verrebbe rispettato. Scegli un modello con riferimenti (Integrazioni → Modelli) o togli l'avatar dalla scena.` };
  }
  const coppie = allocaSlot(disponibili, cap.max);
  const etichette = etichettaRiferimenti(coppie.map(({ etichetta }) => ({ url: "", cosa: etichetta })));
  const emozione = promptEmozione(sc.mood as string | null);
  // Un inserto senza volto scelto non ha nessuno in campo, e va detto: lo
  // stile porta con sé l'inquadratura di una persona (il selfie dell'UGC), e
  // il modello ci metteva una faccia accanto al prodotto.
  const nessuno = !!sc.parent_scene_id && !avatarId && !eComposta;
  const r = await avviaImmagine({
    modello: opts.modello ?? null,
    prompt: promptImmagine({
      stile: stile.immagine,
      // La regia è scritta per la CLIP e porta indicazioni di movimento
      // («slow push-in», «talking to camera»): al modello immagine vanno
      // dichiarate come il primo istante di quell'azione, non come rumore.
      scena: [
        prompt, emozione, nessuno ? NESSUNO_IN_CAMPO : null,
        // L'ambiente subito dopo la regia: luogo, vestiti, luce e
        // inquadratura sono le quattro cose che cambiano fra due clip
        // della stessa serie se nessuno le ridichiara ogni volta.
        descriviAmbiente(contesto),
        "This image is the START FRAME of a video shot: render the very first moment of the described action as one strong still composition. Any camera movement mentioned describes the shot, not this frame.",
      ].filter(Boolean).join("\n"),
      camera: nessuno ? null : stile.camera, personaggio: [etichette, chiE].filter(Boolean).join(" ") || null,
      // La grana e la luce del telefono restano (tengono l'inserto nello
      // stesso mondo dell'ad); «girato da chi è in camera» no.
      fisicita: nessuno ? (stile.fisicita ?? "").replace(/ by the person themselves/i, "") || null : stile.fisicita,
      testoDiegetico: !!stile.testoInScena,
    }),
    aspectRatio: sc.studio_projects?.aspect_ratio ?? "9:16",
    riferimenti: coppie.map((c) => c.url), projectId: Number(sc.project_id), sceneId: sid,
    // Il seme dell'avatar e la mappa di cosa è stato allegato: senza questo
    // registro, «perché in questa scena la faccia è diversa» non ha risposta.
    seed: seedAvatar,
    riferimentiEtichettati: coppie.map((c) => ({ url: c.url, ruolo: c.ruolo, etichetta: c.etichetta })),
    // L'avatar va segnato anche sull'asset: la sua libreria è «tutto quello
    // che ho fatto con lui», e senza questo restava vuota per sempre perché
    // dentro un progetto si lavora sempre. Non tocca l'identità: solo i
    // ritratti (`ancora: true`) diventano foto di riferimento.
    avatarId: riferimenti.length ? avatarId : null,
    slot: opts.slot === "end" ? "end" : "start",
    op: opts.candidato ? "candidato" : null,
  });
  if (!r.ok) return { ok: false, error: r.error, status: 400 };
  return { ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, avatar: riferimenti.length > 0 };
}

// ─────────────────────────────────────────────────────────────
// La clip della scena (image-to-video)
// ─────────────────────────────────────────────────────────────

export async function generaVideoScena(
  sid: number,
  opts: {
    prompt?: string | null; modello?: string | number | null;
    /**
     * Personaggi registrati presso il fornitore (Gemini Omni): volto e voce
     * fissati una volta e richiamati in ogni clip. Vale per la strada nativa;
     * il motore deve dichiararli nel catalogo o la generazione si rifiuta.
     */
    personaggi?: string[];
    /**
     * Il blocco «almeno due di tre si muovono» di prompting.ts. Acceso di
     * suo; si spegne per la ripresa unica a camera ferma, dove la regia dice
     * il contrario e il modello eseguirebbe una delle due.
     */
    movimento?: boolean;
  } = {},
): Promise<EsitoScena> {
  const ctx = await contestoScena(sid);
  if ("ok" in ctx) return ctx;
  const { sc, stile, BRAND, supabase, vociAvatar } = ctx;

  const prompt = (opts.prompt ?? regiaScena({
    prompt: (sc.prompt as string | null) ?? null,
    direttive: (sc.direttive as string | null) ?? null,
    parent_scene_id: (sc.parent_scene_id as number | null) ?? null,
  })).trim();
  if (!prompt) {
    return {
      ok: false, status: 400,
      error: sc.parent_scene_id
        ? "L'inserto non dice cosa si vede: scrivilo nel riquadro B-ROLL e riprova."
        : "La scena non ha una regia: scrivi il prompt prima di generare",
    };
  }

  if (!sc.start_image_url) {
    return { ok: false, status: 400, error: "Manca l'immagine iniziale: è il frame che tiene la coerenza del personaggio. Genera prima quella." };
  }
  // Il prompt segue la struttura che i modelli eseguono meglio: cosa si vede,
  // come e' ripreso, cosa fanno le mani, cosa dice parola per parola, stile.
  const speech = String(sc.speech ?? "").trim();
  const durata = Number(sc.duration_s) || 8;

  // Le mani si DEDUCONO, non si chiedono (lib/studio/mani.ts): dalla battuta,
  // dalla regia e dal tipo di attività — un infobusiness non ha un prodotto
  // da tenere in mano. Prima la clip si fermava finché qualcuno non sceglieva
  // fra due opzioni, su ogni scena; ora la scelta si scrive sulla scena, così
  // resta dichiarata e correggibile, e il motivo arriva nell'avviso.
  const accM = await supabase.from("accounts").select("tipo_attivita").eq("brand", BRAND).maybeSingle();
  const maniD = deduciMani({
    scelta: sc.shot as string | null, speech, regia: prompt,
    tipoAttivita: (accM.data as { tipo_attivita: string | null } | null)?.tipo_attivita,
    prodottoComeVolto: stile.prodottoComeVolto, inserto: !!sc.parent_scene_id,
  });
  if (maniD.dedotta && !stile.prodottoComeVolto) {
    await supabase.from("studio_scenes").update({ shot: maniD.mani, updated_at: new Date().toISOString() })
      .eq("id", sid).eq("brand", BRAND);
  }
  const maniScena: "prodotto" | "libere" = maniD.mani;
  // Chi è il personaggio va ridetto anche qui: la clip parte dal frame, ma
  // il modello video puo' comunque farlo derivare se non glielo ripeti.
  let chiE: string | null = null;
  let voceE: string | null = null;
  // Come per il frame: un inserto porta solo il volto che gli è stato
  // scelto. Ereditare quello del progetto rimetteva il presentatore dentro
  // la clip che serviva a farne a meno.
  const avId = sc.parent_scene_id
    ? (sc.avatar_id as number | null) ?? null
    : (sc.avatar_id as number | null) ?? sc.studio_projects?.avatar_id ?? null;
  if (avId) {
    const av = await supabase.from("studio_avatars").select("name, description, voce_descrizione, vestiario").eq("id", avId).eq("brand", BRAND).maybeSingle();
    const a = av.data as { name: string; description: string | null; voce_descrizione: string | null; vestiario: string | null } | null;
    // «frame» e non «foto»: in image-to-video l'unica immagine allegata è il
    // fotogramma di partenza. Chiedere continuità con foto che non sono
    // allegate insegna al modello a immaginarsele.
    if (a) {
      chiE = descriviPersonaggio(a.name, a.description, "frame", a.vestiario);
      // La scheda VOCE, gemella di quella del volto: ricopiata verbatim in
      // ogni clip in cui questo personaggio parla — è l'unico modo di
      // avvicinare la STESSA voce fra generazioni che non si ricordano.
      voceE = schedaVoce(a.name, a.voce_descrizione);
    }
  }

  const emozioneV = promptEmozione(sc.mood as string | null);
  // Parla o è muta: due protocolli diversi. Muta significa che la battuta
  // NON entra nel prompt (niente lip-sync) e va detto esplicitamente, o il
  // modello ci mette comunque una bocca che si muove.
  const modoAudio = String(sc.audio_mode ?? "auto");
  const muta = modoAudio === "muta";

  // Il motore silenzioso dove l'audio del motore si butta comunque (muta,
  // inserto, voce fuori campo): la regola è pura (`motoreSilenzioso`), il
  // candidato lo dice il catalogo (`extra.ruolo`), e la scelta si dichiara
  // nell'avviso — un motore scelto in silenzio è un motore che non si può
  // correggere. Un modello impostato sull'ad vince sempre.
  const silenzioso = motoreSilenzioso({
    parla: !muta && !!speech, inserto: !!sc.parent_scene_id,
    scelto: !!opts.modello || !!sc.studio_projects?.video_model_id,
    // Un personaggio dichiarato è un volto che deve restare lo stesso: il
    // motore da un quinto non lo tiene, e la deriva si vede in montaggio.
    identita: !!chiE,
    candidati: await listaModelli("video"),
  });
  // Un motore chiesto esplicitamente vince sulla scelta automatica: il
  // silenzioso è un default, non un'imposizione.
  const modelloUsato = opts.modello ?? (silenzioso.usa ? silenzioso.modello.id : null);

  // Il limite del prompt è del modello CHE VERRÀ USATO, e va conosciuto prima
  // di montarlo. Si leggeva quello del predefinito del progetto (Kling, 2500)
  // anche quando la clip andava sul motore silenzioso (Wan, 1500): il prompt
  // si comprimeva a 2500 e il fornitore lo tagliava in CODA a 1500 — cioè
  // proprio dove stanno la bocca chiusa e l'anti-deriva, che il compressore
  // tiene per ultimi apposta. Misurato: su 49 clip Wan, 34 tagliate, la bocca
  // chiusa persa in 9 su 10 e l'anti-deriva in 28.
  const mVid = await risolviModello({ kind: "video", richiesto: modelloUsato, progettoId: Number(sc.project_id) });
  const maxPrompt = mVid.ok ? mVid.modello.prompt_max : null;
  // Da dove viene la voce: la regola sta in `strada-audio.ts` (pura). In
  // italiano la clip nasce nativa e viene ridoppiata con la voce del brand —
  // la lingua è forzata dall'audio, non dal prompt.
  const linguaClip = await linguaProgetto(Number(sc.project_id), BRAND);
  const strada = stradaAudio({
    lingua: linguaClip, modo: modoAudio, parla: !!speech,
    voltoUmano: !stile.prodottoComeVolto,
    elevenPronto: !!(await elevenConfig().catch(() => null)),
    inserto: !!sc.parent_scene_id,
  });
  const regiaMuta = muta
    ? "Silent clip: nobody speaks, the mouth stays closed and still — the voice-over is laid over in the edit."
    : null;
  // Su una clip muta la battuta NON entra come dialogo (niente lip-sync) —
  // ma deve entrare come SENSO, o il modello sa solo come muovere la camera
  // e non cosa quella inquadratura deve far capire. È la differenza fra una
  // pila di monete che significa «il preventivo del dentista» e una pila di
  // monete che, allungata di quattro secondi, diventa una pila di biscotti.
  // …ma SOLO dove non c'è un volto in campo.
  //
  // Provato e misurato sulla scena 1 di questa stessa ad: dare la battuta fra
  // virgolette a un primo piano significa darla a un modello che quella frase
  // la fa recitare — il volto restava coerente e la bocca parlava, che in
  // un'ad a voce fuori campo è comunque una clip da buttare. Dove non c'è una
  // bocca (prodotto, anatomia, oggetti) il rischio non esiste e il senso è
  // esattamente ciò che mancava.
  const sensoMuto = muta && speech && !chiE
    ? `Voice-over laid over this shot (nobody says it on camera): "${speech}". The shot must make that line land visually — no text, no captions.`
    : null;
  // Le direttive extra della scena: come sviluppare la clip, oltre la regia.
  // Entrano DOPO la regia — sono un'aggiunta, non una sostituzione.
  const nessunoV = !!sc.parent_scene_id && !avId;
  const direttiveV = String(sc.direttive ?? "").trim()
    ? `Additional development directives for this clip: ${String(sc.direttive).trim()}`
    : null;
  const montato = promptVideoDettaglio({
    max: maxPrompt,
    regia: [prompt, emozioneV, direttiveV, regiaMuta, sensoMuto, nessunoV ? NESSUNO_IN_CAMPO : null].filter(Boolean).join("\n"),
    speech: muta ? null : speech,
    mani: maniScena,
    stileVideo: stile.video,
    // Il selfie è una persona che si riprende: in un inserto senza nessuno
    // in campo la riga la faceva entrare lei.
    selfie: !nessunoV && ["ugc", "unboxing", "singing"].includes(stile.id),
    personaggio: chiE,
    riferimenti: etichettaRiferimenti([{ url: "", cosa: "the start frame of this shot" }]),
    movimento: opts.movimento !== false,
    // La lingua del parlato: quella del progetto, non un «ITALIAN» fisso —
    // detta sbagliata, il modello storpia la pronuncia della battuta.
    lingua: linguaClip,
    voce: voceE,
    muta,
  });
  const testo = montato.testo;

  // ── Voce standard + lip-sync (audio-driven) ─────────────────────────────
  // I modelli video parlano con una voce loro, diversa a ogni clip: qui la
  // clip nasce invece DALLA voce — ElevenLabs legge lo speech con la voce
  // del progetto, e un motore parlante (InfiniTalk se non se ne chiede un
  // altro) anima il frame sincronizzando le labbra sull'audio vero. Stessa
  // voce in tutte le scene, lip-sync incluso.
  if (modoAudio === "voce") {
    // La presa parlata anima volti umani: su un oggetto con la bocca fallisce
    // o gli disegna una faccia. La strada giusta è il dialogo nativo.
    if (stile.prodottoComeVolto) {
      return { ok: false, status: 400, error: "Con l'oggetto parlante l'audio «voce standard» non funziona: la presa parlata anima volti umani. Usa audio «parlata» — la bocca la anima il dialogo nativo del modello video (Veo)." };
    }
    if (!speech) {
      return { ok: false, status: 400, error: "Con l'audio «voce standard» la clip nasce dallo speech: scrivilo prima." };
    }
    // Il motore della presa. Uno chiesto vale solo se il catalogo lo dichiara
    // parlante: un motore da clip qui farebbe una clip senza voce, o un
    // rifiuto del fornitore dopo la prenotazione. Uno che non esiste si
    // rifiuta, perché il nome sbagliato è un errore da vedere. Il motore del
    // progetto non entra: è quello delle clip, non della presa parlata.
    let parlante: Modello | null = null;
    let avvisoMotore: string | null = null;
    if (opts.modello != null && String(opts.modello).trim() !== "") {
      const chiesto = await risolviModello({ kind: "video", richiesto: opts.modello });
      if (!chiesto.ok) return { ok: false, status: 400, error: chiesto.error };
      if (eParlante(chiesto.modello)) parlante = chiesto.modello;
      else avvisoMotore = `«${chiesto.modello.label}» non fa parlare un'immagine su una voce: la presa parte con InfiniTalk.`;
    }
    if (!parlante) {
      const base = await risolviModello({ kind: "video", richiesto: MODELLO_PARLANTE });
      if (!base.ok) return { ok: false, status: 400, error: base.error };
      parlante = base.modello;
    }
    // L'audio della scena: quello già generato, altrimenti si fa adesso con
    // la voce della scena (o del progetto). Se ElevenLabs non c'è, l'errore
    // dice cosa manca invece di ripiegare in silenzio sulla voce del modello.
    let audioUrl = String(sc.audio_url ?? "").trim();
    if (!audioUrl) {
      const vAvV = await vociAvatar();
      const sv = await sintetizzaVoce({
        testo: speech,
        voiceId: (sc.voice_id as string | null) ?? vAvV.voice_id ?? sc.studio_projects?.voice_id ?? null,
        sceneId: sid,
        lingua: linguaClip,
        emozione: sc.mood as string | null,
      });
      if (!sv.ok) return { ok: false, error: sv.error, status: 400 };
      audioUrl = sv.url;
    }
    // Il tetto del prompt è quello del motore che parte: OmniHuman ne vuole
    // 300, e un prompt tagliato in coda dal fornitore perde proprio le righe
    // che il compressore tiene per ultime.
    const maxVoce = tettoPromptParlante(parlante);
    const montatoVoce = promptVideoDettaglio({
      max: maxVoce,
      regia: [prompt, emozioneV, direttiveV].filter(Boolean).join("\n"),
      speech: null, // il labiale lo guida l'audio, non il testo nel prompt
      // …ma la clip parla: senza, «nessuna battuta» diventava «muta» e il
      // prompt chiedeva labbra sigillate al motore che fa il labiale.
      parlaDallAudio: true,
      mani: maniScena,
      stileVideo: stile.video,
      selfie: ["ugc", "unboxing", "singing"].includes(stile.id),
      personaggio: chiE,
      riferimenti: etichettaRiferimenti([{ url: "", cosa: "the start frame of this shot" }]),
      movimento: true,
    });
    const rv = await avviaVideoParlante({
      imageUrl: String(sc.start_image_url), audioUrl, prompt: montatoVoce.testo,
      durataSecondi: durata,
      projectId: Number(sc.project_id), sceneId: sid, avatarId: avId,
      stile: stile.id, op: "clip_voce",
      modello: parlante.id,
    });
    if (!rv.ok) return { ok: false, error: rv.error, status: 400 };
    return {
      ok: true, job_id: rv.job_id, stima: rv.stima, residuo: rv.residuo, modello: rv.modello, voce: true,
      avviso: [
        avvisoMotore,
        montatoVoce.sfora
          ? `Il prompt resta oltre i ${maxVoce} caratteri di ${parlante.label} anche dopo aver accorciato tutto: il fornitore ne legge solo l'inizio.`
          : montatoVoce.troncato
          ? `La regia superava i ${maxVoce} caratteri di ${parlante.label}: è stata accorciata all'ultima frase intera.`
          : montatoVoce.tolti.length
            ? `Prompt oltre i ${maxVoce} caratteri di ${parlante.label}: ho compattato ${montatoVoce.tolti.join(", ")}.`
            : null,
      ].filter(Boolean).join(" ") || null,
    };
  }

  // Il budget di parole e' un vincolo tecnico: oltre, il modello accelera il
  // parlato o taglia la frase. Meglio saperlo prima di pagare la clip.
  const parole = verificaSpeech(speech, durata);

  const r = await avviaVideo({
    prompt: testo, immagineIniziale: String(sc.start_image_url),
    aspectRatio: sc.studio_projects?.aspect_ratio ?? "9:16",
    durata: Number(sc.duration_s) || 8,
    modello: modelloUsato ?? undefined,
    // `parla` serve a due cose diverse: dire al prompt che la bocca si
    // muove, e scegliere fra le durate ammesse dal motore.
    parla: !muta && !!speech,
    // L'audio nativo si paga solo dove si sente: la clip parla E resta con la
    // sua voce (strada «nativa»). Muta, inserto e doppiata lo buttano — e
    // sulle ads italiane la doppiata è OGNI clip: due terzi del prezzo di
    // Kling per un audio che il lip-sync sostituisce.
    audioNativo: !muta && !!speech && strada.strada === "nativa",
    projectId: Number(sc.project_id), sceneId: sid, avatarId: avId,
    // «clip_doppiata» è il segno che il completamento legge: la clip arriva
    // in `ritocco`, non in `done`, e il ridoppio si accoda da solo.
    op: strada.strada === "doppiata" ? "clip_doppiata" : undefined,
    personaggi: opts.personaggi,
  });
  if (!r.ok) return { ok: false, error: r.error, status: 400 };
  return {
    ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo,
    modello: r.modello, parole: parole.parole, max_parole: parole.max,
    strada: strada.strada, doppiata: strada.strada === "doppiata",
    mani: maniScena, mani_motivo: maniD.motivo,
    motore_silenzioso: silenzioso.usa,
    avviso: [
      strada.avviso,
      silenzioso.usa ? `Motore: ${silenzioso.modello.label} (${silenzioso.motivo}). Per usare il predefinito, imposta il motore video sull'ad.` : null,
      maniD.dedotta && !stile.prodottoComeVolto ? `Mani: ${maniD.mani === "prodotto" ? "prodotto in mano" : "libere"} (${maniD.motivo}). Cambialo sulla scena se non è così.` : null,
      parole.stato === "lungo" ? parole.messaggio : null,
      // Se il prompt è stato compresso va detto: una clip generata con la
      // regia accorciata non è la clip che hai scritto, e tacerlo fa cercare
      // per mezz'ora un errore che non c'è.
      // Anche dopo i sacrifici può non starci: il provider rifiuterà, e va
      // detto PRIMA invece di lasciarlo scoprire da un errore che sembra un
      // blocco del sistema.
      montato.sfora
        ? `Il prompt resta oltre il limite di ${maxPrompt} caratteri anche dopo aver accorciato tutto: battuta e stile da soli lo riempiono. Accorcia la battuta, o scegli un modello che accetta prompt più lunghi.`
        : montato.troncato
        ? `La regia superava il limite di ${maxPrompt} caratteri del modello: è stata accorciata all'ultima frase intera. Accorciala tu per decidere cosa tenere.`
        : montato.tolti.length
          ? `Prompt oltre il limite di ${maxPrompt} caratteri: ho compattato ${montato.tolti.join(", ")}. La battuta e la regia sono intere.`
          : null,
    ].filter(Boolean).join(" ") || null,
  };
}
