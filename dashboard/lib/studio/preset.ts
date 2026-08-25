// «Come si gira qui»: le impostazioni di partenza di un brand.
//
// Il numero che ha fatto nascere questa tabella: su 31 ads reali il formato
// era SEMPRE lo stesso, il set mancava in 29, l'ambiente in tutte e 31, il
// motore immagini in 30. Ogni impostazione era o sempre uguale — e allora
// chiederla ogni volta è rumore — o sempre vuota, e allora è il buco della
// coerenza che si scopre in montaggio.
//
// Due regole:
//
// 1. il preset RIEMPIE, non impone: ogni campo che l'ad dichiara vince. Un
//    default che non si può cambiare non è un default, è una gabbia;
// 2. quello che il preset non sa resta vuoto. Inventare un avatar o un luogo
//    «probabile» produrrebbe ads che nessuno ha deciso.

import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export type Preset = {
  style: string | null;
  aspect_ratio: string | null;
  lingua: string | null;
  mercato: string | null;
  avatar_id: number | null;
  host_avatar_id: number | null;
  voice_id: string | null;
  kie_voice_id: string | null;
  luogo_id: number | null;
  ambiente_id: number | null;
  set_url: string | null;
  set_nota: string | null;
  audio_modo: string | null;
  voce_preset: string | null;
  image_model_id: number | null;
  video_model_id: number | null;
  flow: string | null;
  stile_broll: string | null;
  durata_clip: number | null;
  broll: boolean;
  broll_max: number;
  regole: string | null;
};

export const PRESET_VUOTO: Preset = {
  style: null, aspect_ratio: null, lingua: null, mercato: null,
  avatar_id: null, host_avatar_id: null, voice_id: null, kie_voice_id: null,
  luogo_id: null, ambiente_id: null, set_url: null, set_nota: null,
  audio_modo: null, voce_preset: null, image_model_id: null, video_model_id: null,
  flow: null, stile_broll: null, durata_clip: null, broll: false, broll_max: 4, regole: null,
};

export async function leggiPreset(brand?: string): Promise<Preset> {
  const b = brand ?? (await brandAttivo());
  const supabase = getServerSupabase();
  const { data } = await supabase.from("studio_preset").select("*").eq("brand", b).maybeSingle();
  return data ? { ...PRESET_VUOTO, ...(data as Partial<Preset>) } : { ...PRESET_VUOTO };
}

export async function salvaPreset(patch: Partial<Preset>, brand?: string): Promise<{ ok: boolean; error?: string }> {
  const b = brand ?? (await brandAttivo());
  const supabase = getServerSupabase();
  const { error } = await supabase.from("studio_preset")
    .upsert({ brand: b, ...patch, updated_at: new Date().toISOString() }, { onConflict: "brand" });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/**
 * Quante impostazioni il preset porta davvero.
 *
 * Serve a dire in interfaccia «questa ad parte già con nove cose decise»
 * invece di far scoprire dopo cosa è stato ereditato — e a segnalare quando
 * il preset è vuoto, che è il caso in cui ogni ad riparte da zero.
 */
export function contaPreset(p: Preset): { compilati: number; totali: number; mancanti: string[] } {
  const campi: [keyof Preset, string][] = [
    ["style", "stile"], ["aspect_ratio", "formato"], ["lingua", "lingua"],
    ["avatar_id", "chi recita"], ["voice_id", "voce"],
    ["luogo_id", "luogo"], ["set_url", "set bloccato"],
    ["audio_modo", "come parla"], ["video_model_id", "motore clip"],
    ["flow", "struttura"], ["durata_clip", "durata delle clip"],
  ];
  const mancanti = campi.filter(([k]) => p[k] === null || p[k] === "").map(([, eti]) => eti);
  return { compilati: campi.length - mancanti.length, totali: campi.length, mancanti };
}

/**
 * Applica il preset ai campi di una nuova ad: riempie SOLO i vuoti.
 *
 * `scelte` è quello che il wizard ha dichiarato. Torna l'oggetto da scrivere
 * e l'elenco di cosa è arrivato dal preset — perché ereditare in silenzio è
 * lo stesso problema di non ereditare: non sai cosa hai in mano.
 */
export function applicaPreset<T extends Record<string, unknown>>(
  scelte: T, p: Preset,
): { valori: T & Record<string, unknown>; ereditati: string[] } {
  const ereditati: string[] = [];
  const valori: Record<string, unknown> = { ...scelte };
  const metti = (chiave: string, valore: unknown, eti: string) => {
    const gia = valori[chiave];
    if (gia === undefined || gia === null || gia === "") {
      if (valore !== null && valore !== undefined && valore !== "") {
        valori[chiave] = valore;
        ereditati.push(eti);
      }
    }
  };
  metti("stile", p.style, "stile");
  metti("formato", p.aspect_ratio, "formato");
  metti("lingua", p.lingua, "lingua");
  metti("mercato", p.mercato, "mercato");
  metti("avatar_id", p.avatar_id, "chi recita");
  metti("host_avatar_id", p.host_avatar_id, "chi conduce");
  metti("voce", p.voice_id, "voce");
  metti("flow", p.flow, "struttura");
  return { valori: valori as T & Record<string, unknown>, ereditati };
}
