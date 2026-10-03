import "server-only";
import { createHash } from "node:crypto";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { voiceProvider } from "./provider";
import { parametriDi, preset } from "./preset";
import { lingua } from "@/lib/lingue";
import { carica, percorsoPrivato } from "@/lib/archivio";

// Il parlato di una scena, pagato una volta sola.
//
// La regola che rende usabile tutto il resto: la chiave di un audio è
// hash(testo + voce + parametri). Se il testo non è cambiato e la voce
// nemmeno, il file c'è già — si riusa, e la generazione non costa niente.
//
// Non è un'ottimizzazione: è ciò che permette di ITERARE. Un'ad si sistema
// riascoltando dieci volte lo stesso pezzo, e se ogni ascolto costasse
// crediti il modo giusto di lavorare diventerebbe quello che non ci si può
// permettere. Con la cache si paga il parlato nuovo e nient'altro — che è
// anche il motivo per cui l'anteprima audio si può offrire prima del video.

export type EsitoAudio =
  | { ok: true; url: string; durataMs: number | null; riusato: boolean; voiceId: string }
  | { ok: false; error: string };

/** La chiave del riuso: stesso testo, stessa voce, stessi parametri. */
export function chiaveAudio(opts: {
  testo: string; voiceId: string; presetId: string; linguaId?: string | null; emozione?: string | null;
}): string {
  const norm = opts.testo.trim().replace(/\s+/g, " ").toLowerCase();
  const p = parametriDi(opts.presetId);
  // L'emozione fa parte della chiave: la stessa frase detta stanca o detta
  // entusiasta sono due audio, e riusare l'uno per l'altro è una clip che
  // recita una cosa e ne dice un'altra.
  return createHash("sha256")
    .update(JSON.stringify([norm, opts.voiceId, p, opts.linguaId ?? "", opts.emozione ?? ""]))
    .digest("hex");
}

/**
 * Sintetizza (o riusa) il parlato di una scena.
 *
 * `scenaId` e `progettoId` servono solo ad agganciare la riga: la cache è
 * per BRAND e per contenuto, quindi la stessa frase in due scene diverse non
 * si paga due volte.
 */
export async function parlato(opts: {
  testo: string;
  voiceId: string;
  presetId?: string | null;
  linguaId?: string | null;
  progettoId?: number | null;
  scenaId?: number | null;
  cloneId?: number | null;
  /** true per l'anteprima: non tocca la scena, serve solo a farsi un'idea */
  anteprima?: boolean;
  /** l'emozione della scena (`studio_scenes.mood`) */
  emozione?: string | null;
}): Promise<EsitoAudio> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const testo = opts.testo.trim();
  if (!testo) return { ok: false, error: "Testo vuoto: la scena non ha ancora una battuta" };
  if (!opts.voiceId) return { ok: false, error: "Nessuna voce scelta: clona la tua o scegline una in Integrazioni" };

  const presetId = preset(opts.presetId).id;
  const hash = chiaveAudio({ testo, voiceId: opts.voiceId, presetId, linguaId: opts.linguaId, emozione: opts.emozione });

  // 1. C'è già? Allora è gratis.
  const gia = await supabase.from("audio_assets")
    .select("id, storage_url, duration_ms").eq("brand", BRAND).eq("text_hash", hash).maybeSingle();
  const vecchio = gia.data as { id: number; storage_url: string; duration_ms: number | null } | null;
  if (vecchio) {
    if (opts.scenaId && !opts.anteprima) await agganciaAllaScena(opts.scenaId, vecchio.storage_url, opts.voiceId);
    return { ok: true, url: vecchio.storage_url, durataMs: vecchio.duration_ms, riusato: true, voiceId: opts.voiceId };
  }

  // 2. Non c'è: si paga adesso.
  const prov = voiceProvider();
  const codiceLingua = opts.linguaId ? lingua(opts.linguaId).voce : null;
  const s = await prov.synthesize({
    testo, voiceId: opts.voiceId,
    parametri: parametriDi(presetId),
    lingua: codiceLingua,
    emozione: opts.emozione,
  });
  if (!s.ok) return { ok: false, error: s.error };

  // Il riuso passa dal database (`text_hash`), non dal nome del file: il
  // nome può essere casuale, e deve — chi conosce la battuta non deve poter
  // ricostruire l'indirizzo della voce di un altro brand.
  const path = percorsoPrivato("voce", BRAND, "mp3");
  const up = await carica(path, s.audio, { contentType: s.formato, sovrascrivi: true });
  if (!up.ok) return { ok: false, error: `Archivio: ${up.error}` };
  const url = up.url;

  // La durata stimata dai byte: 128 kbps costanti, ~16 KB al secondo. È
  // un'approssimazione dichiarata — serve a impaginare, non a montare.
  const durataMs = Math.round((s.audio.length / 16_000) * 1000);

  const ins = await supabase.from("audio_assets").insert({
    brand: BRAND, project_id: opts.progettoId ?? null, scene_id: opts.scenaId ?? null,
    mode: "clone", voice_clone_id: opts.cloneId ?? null, voice_id: opts.voiceId,
    text_hash: hash, params_json: { preset: presetId, emozione: opts.emozione ?? null, ...parametriDi(presetId) },
    storage_url: url, duration_ms: durataMs,
  });
  // Una collisione sulla chiave unica non è un errore: vuol dire che qualcuno
  // ha generato la stessa frase nello stesso istante, e il file è lo stesso.
  if (ins.error && !/duplicate|unique/i.test(ins.error.message)) {
    return { ok: false, error: ins.error.message };
  }

  if (opts.scenaId && !opts.anteprima) await agganciaAllaScena(opts.scenaId, url, opts.voiceId);
  return { ok: true, url, durataMs, riusato: false, voiceId: opts.voiceId };
}

async function agganciaAllaScena(scenaId: number, url: string, voiceId: string) {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  await supabase.from("studio_scenes").update({
    audio_url: url, voice_id: voiceId, updated_at: new Date().toISOString(),
  }).eq("id", scenaId).eq("brand", BRAND);
}
