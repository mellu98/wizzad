import "server-only";
import { resa, MODELLO_TTS_DEFAULT } from "@/lib/voce/espressione";
import { lingua } from "@/lib/lingue";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { paroleDaCaratteri, type Allineamento, type ParolaTempo } from "./voce-unica";
import { brandAttivo } from "@/lib/brand";
import { carica, percorsoPrivato } from "@/lib/archivio";

// La voce dello Studio: ElevenLabs.
//
// È l'abbonamento del CEO, un costo flat: NON passa dal budget AI a consumo,
// che prenota euro per le generazioni pagate a chiamata (KIE). Qui il limite
// vero sono i caratteri del piano, e li mostra la pagina Integrazioni.
//
// Tre capacità, le stesse dell'InstaClone di MaxFusion:
//  - catalogo voci (le tue + quelle di libreria);
//  - sintesi: il parlato di una scena diventa un file audio riascoltabile;
//  - trascrizione (Scribe): servirà a CopyLab per leggere le ads di riferimento.

const BASE = "https://api.elevenlabs.io";

export async function elevenConfig() {
  const { secrets, config } = await resolveCreds("elevenlabs");
  const key = String(secrets.api_key ?? "").trim();
  if (!key) return null;
  return {
    key,
    voiceDefault: String(config.voice_id ?? "").trim() || null,
    // v3 è il default: capisce i tag di emozione e legge invece di
    // recitare piatto. Chi vuole un altro modello lo scrive in Integrazioni.
    modelTts: String(config.model_tts ?? "").trim() || MODELLO_TTS_DEFAULT,
    // Il formato del file. 128 kbps è il default del piano base; 192 richiede
    // Creator in su. Configurabile perché chiedere un formato che il piano non
    // copre fa fallire la chiamata con un 401 che non dice il vero motivo.
    formato: String(config.output_format ?? "").trim() || "mp3_44100_128",
    // Le impostazioni della voce. Per una pubblicità conviene una stabilità
    // più bassa del default: più espressione, meno lettura da telegiornale.
    // Restano configurabili — la voce giusta la sente il CEO, non il codice.
    stabilita: numeroFra(config.stability, 0, 1) ?? 0.4,
    somiglianza: numeroFra(config.similarity_boost, 0, 1) ?? 0.8,
    stile: numeroFra(config.style, 0, 1) ?? 0,
    velocita: numeroFra(config.speed, 0.5, 1.2) ?? 1,
  };
}

/** Un numero valido nell'intervallo, oppure null: un valore fuori scala fa fallire la chiamata. */
function numeroFra(v: unknown, min: number, max: number): number | null {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

export type Voce = { voice_id: string; name: string; category: string | null; labels: Record<string, string>; preview_url: string | null };

export async function listaVoci(): Promise<{ ok: boolean; voci: Voce[]; error?: string }> {
  const cfg = await elevenConfig();
  if (!cfg) return { ok: false, voci: [], error: "ElevenLabs non configurato: manca la API key in Integrazioni" };
  try {
    const res = await fetch(`${BASE}/v1/voices`, { headers: { "xi-api-key": cfg.key } });
    if (!res.ok) return { ok: false, voci: [], error: `ElevenLabs HTTP ${res.status}` };
    const j = await res.json() as { voices?: { voice_id: string; name: string; category?: string; labels?: Record<string, string>; preview_url?: string }[] };
    // Il preview_url è il provino ufficiale della voce: una voce si sceglie
    // con le orecchie, non dalla descrizione.
    const voci = (j.voices ?? []).map((v) => ({
      voice_id: v.voice_id, name: v.name, category: v.category ?? null, labels: v.labels ?? {},
      preview_url: v.preview_url ?? null,
    }));
    return { ok: true, voci };
  } catch (e) {
    return { ok: false, voci: [], error: e instanceof Error ? e.message : String(e) };
  }
}

/** Alias storico: i tempi arrivano dalla sintesi o dalla trascrizione, la forma è la stessa. */
export type ParolaScribe = ParolaTempo;

export type EsitoVoce =
  | {
      ok: true; url: string; voiceId: string; caratteri: number;
      /** i tempi parola per parola, quando la sintesi li ha restituiti */
      parole?: ParolaScribe[];
    }
  | { ok: false; error: string };

/**
 * Sintetizza il parlato di una scena e lo salva nel bucket `studio`.
 * Il file resta un asset con il suo testo: se la battuta cambia, si rigenera.
 */
/**
 * Il codice lingua da mandare a ElevenLabs, quando serve.
 *
 * Due avvertenze che non si vedono dalla documentazione veloce:
 *
 *   1. `eleven_multilingual_v2` riconosce la lingua dal testo e RIFIUTA
 *      `language_code`. Solo i modelli turbo/flash lo accettano — mandarlo
 *      sempre farebbe fallire la sintesi sul modello predefinito;
 *   2. il portoghese brasiliano non esiste come codice: ElevenLabs conosce
 *      «pt» e basta. La differenza fra Lisbona e São Paulo la fa la VOCE che
 *      scegli, non il parametro. Sceglierne una portoghese per un copy
 *      brasiliano produce un accento sbagliato che il codice non può correggere.
 */
function codiceLingua(modello: string, id: string | null | undefined): Record<string, string> {
  if (!id) return {};
  const accetta = /turbo|flash/i.test(modello);
  return accetta ? { language_code: lingua(id).voce } : {};
}

export async function sintetizzaVoce(opts: {
  testo: string;
  voiceId?: string | null;
  sceneId?: number | null;
  lingua?: string | null;
  /** l'emozione della scena (`studio_scenes.mood`): la voce la recita, non la legge */
  emozione?: string | null;
  /**
   * I tempi parola per parola della sintesi, dalla fonte (`with-timestamps`).
   * Servono dove i sottotitoli devono seguire QUESTA voce — il doppiaggio:
   * ri-trascriverla con Scribe sarebbe una seconda chiamata che rilegge a
   * orecchio quello che il sintetizzatore sa già. Le parole restano anche
   * sulla riga della libreria (`meta.parole`), dove editor e render le leggono.
   */
  tempi?: boolean;
}): Promise<EsitoVoce> {
  const cfg = await elevenConfig();
  if (!cfg) return { ok: false, error: "ElevenLabs non configurato: manca la API key in Integrazioni" };
  const voiceId = (opts.voiceId ?? "").trim() || cfg.voiceDefault;
  if (!voiceId) {
    return { ok: false, error: "Nessuna voce scelta: imposta la voce del progetto o una voce predefinita in Integrazioni → ElevenLabs" };
  }
  const testo = opts.testo.trim();
  if (!testo) return { ok: false, error: "Testo vuoto: la scena non ha speech" };

  // Come si dice QUESTA battuta: l'emozione della scena tradotta per il
  // modello (tag v3, o parametri mossi su v2) sopra la base del brand.
  const r = resa({
    testo, modello: cfg.modelTts, emozione: opts.emozione,
    base: { stability: cfg.stabilita, similarity_boost: cfg.somiglianza, style: cfg.stile, speed: cfg.velocita },
  });

  try {
    const res = await fetch(
      `${BASE}/v1/text-to-speech/${encodeURIComponent(voiceId)}${opts.tempi ? "/with-timestamps" : ""}?output_format=${encodeURIComponent(cfg.formato)}`,
      {
        method: "POST",
        headers: { "xi-api-key": cfg.key, "content-type": "application/json" },
        body: JSON.stringify({
          text: r.testo,
          model_id: cfg.modelTts,
          ...codiceLingua(cfg.modelTts, opts.lingua),
          voice_settings: r.settings,
        }),
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, error: `ElevenLabs HTTP ${res.status}: ${txt.slice(0, 160)}` };
    }
    let audio: Buffer;
    let parole: ReturnType<typeof paroleDaCaratteri> | undefined;
    if (opts.tempi) {
      const j = await res.json() as { audio_base64?: string; alignment?: Allineamento; normalized_alignment?: Allineamento };
      if (!j.audio_base64) return { ok: false, error: "ElevenLabs non ha restituito l'audio" };
      audio = Buffer.from(j.audio_base64, "base64");
      parole = paroleDaCaratteri(j.alignment ?? j.normalized_alignment);
    } else {
      audio = Buffer.from(await res.arrayBuffer());
    }

    const supabase = getServerSupabase();
    const path = percorsoPrivato("voce", await brandAttivo(), "mp3", `scena-${opts.sceneId ?? "x"}`);
    const up = await carica(path, audio, { contentType: "audio/mpeg", sovrascrivi: true });
    if (!up.ok) return { ok: false, error: `Archivio: ${up.error}` };
    const data = { publicUrl: up.url };

    if (opts.sceneId) {
      await supabase.from("studio_scenes").update({
        audio_url: data.publicUrl, voice_id: voiceId, updated_at: new Date().toISOString(),
      }).eq("id", opts.sceneId);
      const sc = await supabase.from("studio_scenes").select("project_id").eq("id", opts.sceneId).maybeSingle();
      await supabase.from("studio_assets").insert({
        brand: (await brandAttivo()),
        project_id: (sc.data as { project_id: number } | null)?.project_id ?? null,
        scene_id: opts.sceneId,
        kind: "audio", url: data.publicUrl, source: "generated",
        prompt: testo, model: cfg.modelTts,
        meta: { voice_id: voiceId, emozione: opts.emozione ?? null, tag: r.tag, ...(parole?.length ? { parole } : {}) },
      });
    }
    return { ok: true, url: data.publicUrl, voiceId, caratteri: testo.length, ...(parole ? { parole } : {}) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * La presa unica: tutto il copione in un file solo.
 *
 * Non è sintetizzaVoce con un testo più lungo: è il presupposto del montaggio.
 * Generando a pezzi il timbro cambia (il modello non è deterministico) e il
 * ritmo salta, e in montaggio si sentono i tagli.
 */
export async function vocePiena(opts: {
  copione: string; voiceId?: string | null; progettoId: number; lingua?: string | null;
  /** l'emozione dominante dell'ad, per la presa unica; le partiture per blocco scrivono i tag nel copione */
  emozione?: string | null;
}): Promise<EsitoVoce> {
  const cfg = await elevenConfig();
  if (!cfg) return { ok: false, error: "ElevenLabs non configurato: manca la API key in Integrazioni" };
  const voiceId = (opts.voiceId ?? "").trim() || cfg.voiceDefault;
  if (!voiceId) return { ok: false, error: "Nessuna voce scelta: impostala sul progetto o come predefinita in Integrazioni → ElevenLabs" };
  const testo = opts.copione.trim();
  if (!testo) return { ok: false, error: "Nessuna battuta scritta: la voce non ha cosa dire" };
  const rP = resa({
    testo, modello: cfg.modelTts, emozione: opts.emozione,
    base: { stability: cfg.stabilita, similarity_boost: cfg.somiglianza, style: cfg.stile, speed: cfg.velocita },
  });

  try {
    // `with-timestamps` invece della sintesi semplice: ElevenLabs restituisce
    // l'audio E i tempi carattere per carattere della SUA sintesi.
    //
    // Prima si generava la voce e poi la si ri-trascriveva con Scribe per
    // sapere quando cade ogni parola. Due chiamate, e un riconoscitore che
    // rileggeva a orecchio quello che il sintetizzatore già sapeva: dove
    // sbagliava una parola l'allineamento si sfasava e la scena veniva marcata
    // «incerta». Qui i tempi arrivano dalla fonte, sono esatti per costruzione,
    // e la trascrizione resta solo come ripiego.
    const res = await fetch(
      `${BASE}/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=${encodeURIComponent(cfg.formato)}`,
      {
        method: "POST",
        headers: { "xi-api-key": cfg.key, "content-type": "application/json" },
        body: JSON.stringify({
          text: rP.testo, model_id: cfg.modelTts,
          ...codiceLingua(cfg.modelTts, opts.lingua),
          voice_settings: rP.settings,
        }),
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, error: `ElevenLabs HTTP ${res.status}: ${txt.slice(0, 160)}` };
    }

    const j = await res.json() as {
      audio_base64?: string;
      alignment?: Allineamento;
      normalized_alignment?: Allineamento;
    };
    if (!j.audio_base64) return { ok: false, error: "ElevenLabs non ha restituito l'audio" };

    const audio = Buffer.from(j.audio_base64, "base64");
    const supabase = getServerSupabase();
    const path = percorsoPrivato("voce", await brandAttivo(), "mp3", `ad-${opts.progettoId}`);
    const up = await carica(path, audio, { contentType: "audio/mpeg", sovrascrivi: true });
    if (!up.ok) return { ok: false, error: `Archivio: ${up.error}` };
    const data = { publicUrl: up.url };

    // L'allineamento non normalizzato conserva il testo com'è stato scritto:
    // è quello che combacia con le battute delle scene.
    const parole = paroleDaCaratteri(j.alignment ?? j.normalized_alignment);

    return { ok: true, url: data.publicUrl, voiceId, caratteri: testo.length, parole };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}


/**
 * Trascrizione (Scribe): legge le ads di riferimento, e restituisce anche i
 * tempi PAROLA PER PAROLA — è quello che rende possibile allineare le scene
 * alla voce invece di stimarle.
 */
export async function trascrivi(fileUrl: string, opts: OpzioniTrascrizione = {}): Promise<{
  ok: boolean; testo?: string;
  /** solo le parole pronunciate: è quello che allineamento e montaggio si aspettano */
  parole?: (ParolaScribe & { parlante?: string | null })[];
  /** i suoni che non sono parole — «(risata)», «(musica)» — tenuti a parte */
  eventi?: { testo: string; da: number; a: number; parlante: string | null }[];
  lingua?: string | null; linguaProbabilita?: number | null; durata?: number | null;
  error?: string;
}> {
  const cfg = await elevenConfig();
  if (!cfg) return { ok: false, error: "ElevenLabs non configurato" };
  try {
    // Il file resta nello storage: a Scribe passa solo l'URL. Scaricare un
    // video dentro una funzione serverless è il modo classico di superare i
    // limiti di memoria proprio sui riferimenti più utili.
    const form = new FormData();
    form.append("model_id", "scribe_v1");
    // Un link esterno (YouTube, TikTok, una pagina) va in `source_url`, che
    // li accetta; i file nel nostro storage restano su `cloud_storage_url`,
    // la strada provata da mesi.
    form.append(opts.linkEsterno ? "source_url" : "cloud_storage_url", fileUrl);
    if (opts.lingua) form.append("language_code", opts.lingua);
    if (opts.parlanti) form.append("diarize", "true");
    if (opts.parlanti && opts.numParlanti && opts.numParlanti >= 1 && opts.numParlanti <= 32) {
      form.append("num_speakers", String(Math.round(opts.numParlanti)));
    }
    if (opts.eventi !== undefined) form.append("tag_audio_events", opts.eventi ? "true" : "false");
    const res = await fetch(`${BASE}/v1/speech-to-text`, {
      method: "POST", headers: { "xi-api-key": cfg.key }, body: form,
    });
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, error: `Scribe HTTP ${res.status}: ${txt.slice(0, 160)}` };
    }
    const j = await res.json() as {
      text?: string; language_code?: string; language_probability?: number; audio_duration_secs?: number;
      words?: { text?: string; word?: string; start?: number; end?: number; type?: string; speaker_id?: string }[];
    };
    // Scribe marca anche gli spazi: si tengono solo le parole vere.
    const parole = (j.words ?? [])
      .filter((w) => (w.type ?? "word") === "word")
      .map((w) => ({
        testo: String(w.text ?? w.word ?? "").trim(), da: Number(w.start ?? 0), a: Number(w.end ?? 0),
        parlante: w.speaker_id ?? null,
      }))
      .filter((w) => w.testo);
    const eventi = (j.words ?? [])
      .filter((w) => w.type === "audio_event")
      .map((w) => ({
        testo: String(w.text ?? "").trim(), da: Number(w.start ?? 0), a: Number(w.end ?? 0),
        parlante: w.speaker_id ?? null,
      }))
      .filter((w) => w.testo);
    return {
      ok: true, testo: j.text ?? "", parole, eventi,
      lingua: j.language_code ?? null, linguaProbabilita: j.language_probability ?? null,
      durata: j.audio_duration_secs ?? null,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Le opzioni che la pagina Trascrivi espone, con i nomi dell'API a fianco.
 * Tutte facoltative: chi chiama `trascrivi(url)` come prima ottiene quello
 * che otteneva prima.
 */
export type OpzioniTrascrizione = {
  /** codice ISO della lingua (`it`, `en`…); vuoto = la riconosce da sola — `language_code` */
  lingua?: string | null;
  /** separa chi parla — `diarize` */
  parlanti?: boolean;
  /** quanti parlanti ci sono, se lo sai (1–32) — `num_speakers` */
  numParlanti?: number | null;
  /** marca risate, applausi, musica — `tag_audio_events` */
  eventi?: boolean;
  /** l'URL è un link esterno (YouTube, TikTok…), non un file nel nostro storage — `source_url` */
  linkEsterno?: boolean;
};
