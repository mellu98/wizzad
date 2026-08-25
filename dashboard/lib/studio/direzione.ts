// La Direzione lato server: leggere cosa manca, e chiuderlo.
//
// Stava dentro la rotta, e finché la si premeva a mano andava bene. Ma il
// completamento serve soprattutto dove nessuno lo preme: subito dopo un
// import o dopo che l'AI ha scritto il copy — cioè nei due momenti in cui
// nascono decine di scene tutte vuote. Un'ad che nasce con tredici scene
// senza volto, senza luogo e senza mani è un'ad che si scopre incoerente
// dopo aver pagato tredici clip.
//
// Qui la logica è chiamabile da chiunque; il calcolo resta nella funzione
// pura (completa-direzione.ts) con le sue prove.

import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { completaDirezione, type ScenaDaCompletare, type Diagnosi } from "@/lib/studio/completa-direzione";

export type LetturaDirezione = {
  diagnosi: Diagnosi;
  prog: { avatar_id: number | null; host_avatar_id: number | null; ambiente_id: number | null; set_url: string | null };
  /** i due volti quando il dialogo è dedotto dalle scene e il progetto non lo sa */
  coppiaDedotta: [number, number] | null;
};

export async function leggiDirezione(pid: number): Promise<LetturaDirezione | null> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const pr = await supabase.from("studio_projects")
    .select("id, avatar_id, host_avatar_id, ambiente_id, set_url")
    .eq("id", pid).eq("brand", BRAND).maybeSingle();
  if (!pr.data) return null;
  const prog = pr.data as LetturaDirezione["prog"];

  const scRes = await supabase.from("studio_scenes")
    .select("id, idx, beat, speech, avatar_id, luogo_id, ambiente_id, shot, audio_mode, voice_id, start_image_url")
    .eq("project_id", pid).eq("brand", BRAND).order("idx");
  const scene = (scRes.data as ScenaDaCompletare[]) ?? [];

  const ids = [prog.avatar_id, prog.host_avatar_id].filter((x): x is number => !!x);
  const voci: Record<number, string | null> = {};
  if (ids.length) {
    const { data } = await supabase.from("studio_avatars").select("id, voice_id").in("id", ids).eq("brand", BRAND);
    for (const a of (data as { id: number; voice_id: string | null }[]) ?? []) voci[a.id] = a.voice_id;
  }

  // Il luogo della serie: se dodici scene su quattordici stanno nello stesso
  // posto, quello È il luogo — chiederlo di nuovo sarebbe far ridigitare una
  // decisione già presa.
  const conteggio = new Map<number, number>();
  for (const s of scene) if (s.luogo_id) conteggio.set(s.luogo_id, (conteggio.get(s.luogo_id) ?? 0) + 1);
  const luogoDominante = [...conteggio.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const diagnosi = completaDirezione(scene, {
    avatarId: prog.avatar_id,
    hostAvatarId: prog.host_avatar_id,
    luogoId: luogoDominante,
    ambienteId: prog.ambiente_id,
    setUrl: prog.set_url,
    voci,
  });

  // I due volti dedotti dalle scene: servono per allineare il progetto.
  const daScene: number[] = [];
  for (const s of scene) if (s.avatar_id && !daScene.includes(s.avatar_id)) daScene.push(s.avatar_id);
  const coppiaDedotta: [number, number] | null =
    !prog.host_avatar_id && daScene.length >= 2 ? [daScene[0], daScene[1]] : null;

  return { diagnosi, prog, coppiaDedotta };
}

export type EsitoCompletamento = {
  ok: boolean;
  scritte: number;
  resta: number;
  bloccanti: string[];
  /** true quando il progetto ha imparato chi conduce dalle scene */
  hostAllineato?: boolean;
  error?: string | null;
};

/**
 * Riempie i vuoti, e allinea il progetto a quello che le scene già dicono.
 *
 * L'allineamento di `host_avatar_id` è la parte che toglie lavoro davvero:
 * quando un'ad usa due volti ma il progetto non dichiara chi conduce, ogni
 * scena nuova ripartirà da zero e ogni funzione che chiede «è un dialogo?»
 * risponderà di no. Scriverlo una volta lo rende vero per tutto il resto.
 */
export async function completaProgetto(pid: number): Promise<EsitoCompletamento> {
  const letto = await leggiDirezione(pid);
  if (!letto) return { ok: false, scritte: 0, resta: 0, bloccanti: [], error: "Progetto inesistente" };

  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let hostAllineato = false;

  // Chi conduce, scritto sul progetto: la coppia dedotta è [primo visto,
  // secondo visto], e in un'intervista apre chi conduce.
  if (letto.coppiaDedotta) {
    const [apre, altro] = letto.coppiaDedotta;
    const host = letto.prog.avatar_id === apre ? altro : apre;
    const ospite = host === apre ? altro : apre;
    const patch: Record<string, unknown> = { host_avatar_id: host, updated_at: new Date().toISOString() };
    if (!letto.prog.avatar_id) patch.avatar_id = ospite;
    const { error } = await supabase.from("studio_projects").update(patch).eq("id", pid).eq("brand", BRAND);
    hostAllineato = !error;
  }

  // Rilettura dopo l'allineamento: le patch delle scene devono tenerne conto.
  const ora = hostAllineato ? await leggiDirezione(pid) : letto;
  const patch = ora?.diagnosi.patch ?? [];
  let scritte = 0;
  const errori: string[] = [];
  for (const p of patch) {
    const { error } = await supabase.from("studio_scenes")
      .update({ ...p.campi, updated_at: new Date().toISOString() })
      .eq("id", p.id).eq("brand", BRAND);
    if (error) errori.push(`scena ${p.id}: ${error.message}`); else scritte++;
  }

  // Rilettura finale: quello che si dichiara scritto dev'essere scritto.
  const dopo = await leggiDirezione(pid);
  return {
    ok: errori.length === 0,
    scritte,
    resta: dopo?.diagnosi.patch.length ?? 0,
    bloccanti: dopo?.diagnosi.bloccanti ?? [],
    hostAllineato,
    error: errori.length ? errori.join(" · ") : null,
  };
}
