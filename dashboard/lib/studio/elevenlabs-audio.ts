import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { elevenConfig } from "./elevenlabs";

// Gli altri strumenti audio di ElevenLabs, quelli che servono a chi fa ads:
//
//  - **isola la voce** (`/v1/audio-isolation`): un parlato registrato in
//    cucina diventa un parlato da studio. È il primo gesto su un video girato
//    col telefono, e sulle ads di riferimento che si vogliono ridoppiare;
//  - **effetti sonori** (`/v1/sound-generation`): lo «swoosh» di un inserto,
//    la sveglia che suona, il pacco che si apre — da una descrizione;
//  - **cambia voce** (`/v1/speech-to-speech/{voce}`): la stessa recitazione,
//    le stesse pause, con la voce del brand. Diverso dal leggere un testo: il
//    ritmo e l'intenzione restano quelli di chi ha registrato.
//
// Sono dell'abbonamento ElevenLabs (flat), come la sintesi: non passano dal
// budget AI a consumo, che prenota euro per le generazioni pagate a chiamata.
//
// Due regole per tutti e tre:
//  1. il file di partenza si legge **solo dal nostro storage**. Una funzione
//     server che scarica un indirizzo qualunque è una porta verso la rete
//     interna di chi la ospita; la pagina carica il file prima, e passa l'URL;
//  2. il risultato si scrive **nel nostro storage** e in libreria: un audio
//     che esiste solo nella risposta si perde alla prima ricarica della pagina.

const BASE = "https://api.elevenlabs.io";
/** Oltre, la funzione rischia la memoria: il file si taglia prima di caricarlo. */
const MAX_BYTE = 60 * 1024 * 1024;

export type EsitoAudio = { ok: true; url: string; assetId: number | null } | { ok: false; error: string };

export type TipoStrumentoAudio = "isola" | "effetto" | "cambia_voce";

/** È un file del nostro storage? Solo quelli si scaricano dal server. */
export function eNostroStorage(url: string): boolean {
  const base = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  if (!base) return false;
  return url.startsWith(`${base}/storage/v1/object/public/`);
}

async function scaricaNostro(url: string): Promise<{ ok: true; blob: Blob; nome: string } | { ok: false; error: string }> {
  if (!eNostroStorage(url)) {
    return { ok: false, error: "Il file va caricato dalla pagina: da qui si leggono solo i file del tuo storage." };
  }
  const r = await fetch(url);
  if (!r.ok) return { ok: false, error: `Non riesco a leggere il file caricato (HTTP ${r.status}).` };
  const dim = Number(r.headers.get("content-length") ?? 0);
  if (dim > MAX_BYTE) return { ok: false, error: `Il file pesa ${Math.round(dim / 1048576)} MB: oltre 60 MB taglialo prima di caricarlo.` };
  const buf = await r.arrayBuffer();
  if (buf.byteLength > MAX_BYTE) return { ok: false, error: "Il file supera i 60 MB: taglialo prima di caricarlo." };
  const nome = decodeURIComponent(url.split("/").pop() ?? "audio").slice(0, 80) || "audio";
  return { ok: true, blob: new Blob([buf], { type: r.headers.get("content-type") ?? "application/octet-stream" }), nome };
}

/**
 * Salva l'audio e lo registra in libreria. Se la riga di libreria non si
 * scrive, l'audio resta comunque: si restituisce l'URL e `assetId: null`, e
 * la pagina lo dice — il file è quello che conta, la riga è un indice.
 */
async function salva(
  audio: ArrayBuffer, tipo: TipoStrumentoAudio, descrizione: string, meta: Record<string, unknown>,
): Promise<EsitoAudio> {
  const supabase = getServerSupabase();
  const brand = await brandAttivo();
  const path = `strumenti/${brand}/${tipo}-${Date.now()}.mp3`;
  const up = await supabase.storage.from("studio").upload(path, Buffer.from(audio), { contentType: "audio/mpeg", upsert: false });
  if (up.error) return { ok: false, error: `Storage: ${up.error.message}` };
  const { data } = supabase.storage.from("studio").getPublicUrl(path);
  if (!data?.publicUrl) return { ok: false, error: "Storage: URL pubblico non disponibile" };
  const ins = await supabase.from("studio_assets").insert({
    brand, kind: "audio", url: data.publicUrl, source: "generated",
    op: `strumento:${tipo}`, prompt: descrizione.slice(0, 2000), model: "elevenlabs", meta,
  }).select("id").maybeSingle();
  return { ok: true, url: data.publicUrl, assetId: (ins.data as { id: number } | null)?.id ?? null };
}

/** La risposta di ElevenLabs: audio se è andata, testo leggibile se no. */
async function leggiAudio(res: Response, chi: string): Promise<{ ok: true; audio: ArrayBuffer } | { ok: false; error: string }> {
  const tipo = res.headers.get("content-type") ?? "";
  if (!res.ok || !tipo.startsWith("audio/")) {
    const txt = await res.text().catch(() => "");
    return { ok: false, error: `${chi} HTTP ${res.status}: ${txt.slice(0, 200) || "risposta senza audio"}` };
  }
  const audio = await res.arrayBuffer();
  if (audio.byteLength < 200) return { ok: false, error: `${chi}: l'audio restituito è vuoto` };
  return { ok: true, audio };
}

/** Toglie rumore, stanza e musica: resta la voce. */
export async function isolaVoce(fileUrl: string): Promise<EsitoAudio> {
  const cfg = await elevenConfig();
  if (!cfg) return { ok: false, error: "ElevenLabs non configurato: manca la API key in Integrazioni" };
  const f = await scaricaNostro(fileUrl);
  if (!f.ok) return f;
  try {
    const form = new FormData();
    form.append("audio", f.blob, f.nome);
    const res = await fetch(`${BASE}/v1/audio-isolation`, { method: "POST", headers: { "xi-api-key": cfg.key }, body: form });
    const a = await leggiAudio(res, "Isolamento voce");
    if (!a.ok) return a;
    return salva(a.audio, "isola", `Voce isolata da ${f.nome}`, { sorgente: fileUrl });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Un effetto sonoro da una descrizione. La durata va da 0,5 a 30 secondi
 * (limite dell'API); vuota, la sceglie il modello. L'aderenza (0–1) dice
 * quanto seguire la descrizione alla lettera.
 */
export async function effettoSonoro(opts: {
  testo: string; durata?: number | null; loop?: boolean; aderenza?: number | null;
}): Promise<EsitoAudio> {
  const cfg = await elevenConfig();
  if (!cfg) return { ok: false, error: "ElevenLabs non configurato: manca la API key in Integrazioni" };
  const testo = opts.testo.trim();
  if (!testo) return { ok: false, error: "Descrivi il suono: «pacco che si apre», «sveglia che suona»…" };
  const corpo: Record<string, unknown> = { text: testo.slice(0, 1000), model_id: "eleven_text_to_sound_v2" };
  if (opts.durata != null && Number.isFinite(opts.durata)) corpo.duration_seconds = Math.min(30, Math.max(0.5, opts.durata));
  if (opts.loop) corpo.loop = true;
  if (opts.aderenza != null && Number.isFinite(opts.aderenza)) corpo.prompt_influence = Math.min(1, Math.max(0, opts.aderenza));
  try {
    const res = await fetch(`${BASE}/v1/sound-generation?output_format=mp3_44100_128`, {
      method: "POST", headers: { "xi-api-key": cfg.key, "content-type": "application/json" }, body: JSON.stringify(corpo),
    });
    const a = await leggiAudio(res, "Effetti sonori");
    if (!a.ok) return a;
    return salva(a.audio, "effetto", testo, { durata: corpo.duration_seconds ?? null, loop: !!opts.loop });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * La stessa recitazione con un'altra voce. Il modello è il multilingue di
 * ElevenLabs per la conversione voce→voce: tiene l'italiano.
 */
export async function cambiaVoce(opts: { fileUrl: string; voiceId?: string | null; togliRumore?: boolean }): Promise<EsitoAudio> {
  const cfg = await elevenConfig();
  if (!cfg) return { ok: false, error: "ElevenLabs non configurato: manca la API key in Integrazioni" };
  const voiceId = (opts.voiceId ?? "").trim() || cfg.voiceDefault;
  if (!voiceId) return { ok: false, error: "Scegli la voce di arrivo, o imposta una voce predefinita in Integrazioni → ElevenLabs." };
  const f = await scaricaNostro(opts.fileUrl);
  if (!f.ok) return f;
  try {
    const form = new FormData();
    form.append("audio", f.blob, f.nome);
    form.append("model_id", "eleven_multilingual_sts_v2");
    if (opts.togliRumore) form.append("remove_background_noise", "true");
    const res = await fetch(`${BASE}/v1/speech-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      method: "POST", headers: { "xi-api-key": cfg.key }, body: form,
    });
    const a = await leggiAudio(res, "Cambia voce");
    if (!a.ok) return a;
    return salva(a.audio, "cambia_voce", `Voce cambiata da ${f.nome}`, { sorgente: opts.fileUrl, voice_id: voiceId });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
