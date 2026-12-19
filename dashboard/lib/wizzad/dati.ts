import "server-only";
// Le letture delle schermate di wizzad.ai. Ogni query filtra il brand della
// sessione: ogni progetto vede solo i suoi dati, dal primo giorno.

import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { leggiBudget } from "@/lib/studio/budget";
import { statoRenderProgetto, type RenderJob } from "@/lib/studio/render";
import type { RigaJob } from "./conto";
import type { ScenaUI } from "./scene";
import { ricettaDi, type Ricetta } from "./libreria";

export type Testata = { brand: string; nome: string; tipo: string | null; speso: number | null; tetto: number | null };

export async function testata(): Promise<Testata> {
  const brand = await brandAttivo();
  const sb = getServerSupabase();
  const { data } = await sb.from("accounts").select("name, tipo_attivita").eq("brand", brand).maybeSingle();
  const a = data as { name: string | null; tipo_attivita: string | null } | null;
  let speso: number | null = null, tetto: number | null = null;
  try {
    const b = await leggiBudget();
    speso = b.speso; tetto = b.weekly_cap;
  } catch {
    // Senza budget la barra non mostra la cifra: meglio niente che un numero inventato.
  }
  return { brand, nome: a?.name ?? brand, tipo: a?.tipo_attivita ?? null, speso, tetto };
}

export type AdInElenco = {
  id: number; name: string; status: string; updated_at: string;
  formato: string | null; scene: number; pronte: number; ricetta: Ricetta | null;
};

export async function elencoAd(limite = 24): Promise<AdInElenco[]> {
  const brand = await brandAttivo();
  const sb = getServerSupabase();
  const { data } = await sb.from("studio_projects")
    .select("id, name, status, updated_at, wizzad")
    .eq("brand", brand).eq("tipo", "ad")
    .order("updated_at", { ascending: false }).limit(limite);
  const ads = (data as { id: number; name: string; status: string; updated_at: string; wizzad: { formato?: string; modello?: { nome?: unknown; salvata_il?: unknown } | null } | null }[] | null) ?? [];
  if (!ads.length) return [];
  const { data: sc } = await sb.from("studio_scenes")
    .select("project_id, video_url, parent_scene_id")
    .eq("brand", brand).in("project_id", ads.map((a) => a.id));
  const scene = (sc as { project_id: number; video_url: string | null; parent_scene_id: number | null }[] | null) ?? [];
  return ads.map((a) => {
    const mie = scene.filter((s) => s.project_id === a.id && !s.parent_scene_id);
    return {
      id: a.id, name: a.name, status: a.status, updated_at: a.updated_at, formato: a.wizzad?.formato ?? null,
      scene: mie.length, pronte: mie.filter((s) => !!s.video_url).length,
      ricetta: ricettaDi(a.wizzad),
    };
  });
}

export type Ad = {
  id: number; name: string; status: string; angle: string | null;
  reference_video_url: string | null; reference_transcript: string | null;
  wizzad: { formato?: string; variante?: string | null; partenza?: string; scelte?: Record<string, string> } | null;
  avatar: string | null;
  avatarId: number | null;
  /** La voce Omni con cui il volto è pronto per la ripresa unica; null se non è pronto. */
  avatarOmni: string | null;
  scene: ScenaUI[];
  jobs: RigaJob[];
  render: RenderJob | null;
  /** i fotogrammi candidati di ogni scena (pacchetto Scene avanzate), dal più nuovo */
  candidati: Record<number, { id: number; url: string }[]>;
};

export async function leggiAd(id: number): Promise<Ad | null> {
  const brand = await brandAttivo();
  const sb = getServerSupabase();
  const { data } = await sb.from("studio_projects")
    .select("id, name, status, angle, reference_video_url, reference_transcript, wizzad, avatar_id")
    .eq("id", id).eq("brand", brand).maybeSingle();
  if (!data) return null;
  const p = data as Omit<Ad, "scene" | "jobs" | "render" | "avatar" | "candidati"> & { avatar_id: number | null };
  const [sc, jb, av, ca] = await Promise.all([
    sb.from("studio_scenes")
      .select("id, idx, speech, prompt, direttive, duration_s, start_image_url, video_url, audio_url, status, error, parent_scene_id, mood, ref_urls, avatar_id")
      .eq("brand", brand).eq("project_id", id).is("parent_scene_id", null).order("idx"),
    sb.from("studio_jobs")
      .select("id, scene_id, kind, model, status, cost_estimate, cost_actual, created_at")
      .eq("brand", brand).eq("project_id", id).order("id"),
    p.avatar_id
      ? sb.from("studio_avatars").select("name, omni").eq("id", p.avatar_id).eq("brand", brand).maybeSingle()
      : Promise.resolve({ data: null }),
    sb.from("studio_assets").select("id, url, scene_id")
      .eq("brand", brand).eq("project_id", id).eq("op", "candidato").eq("kind", "image").order("id", { ascending: false }).limit(200),
  ]);
  const candidati: Ad["candidati"] = {};
  for (const r of ((ca.data as { id: number; url: string; scene_id: number | null }[] | null) ?? [])) {
    if (r.scene_id != null) (candidati[r.scene_id] ??= []).push({ id: r.id, url: r.url });
  }
  let render: RenderJob | null = null;
  try { render = await statoRenderProgetto(id); } catch { render = null; }
  return {
    id: p.id, name: p.name, status: p.status, angle: p.angle,
    reference_video_url: p.reference_video_url, reference_transcript: p.reference_transcript,
    wizzad: p.wizzad ?? null,
    avatar: (av.data as { name: string } | null)?.name ?? null,
    avatarId: p.avatar_id,
    avatarOmni: (av.data as { omni?: { personaggio?: string; preset?: string } | null } | null)?.omni?.personaggio
      ? ((av.data as { omni: { preset?: string } }).omni.preset ?? "") : null,
    scene: (sc.data as ScenaUI[] | null) ?? [],
    jobs: (jb.data as RigaJob[] | null) ?? [],
    render,
    candidati,
  };
}

export type VoceLibreria = {
  id: number; url: string; kind: string; titolo: string | null; tipologia: string | null;
  durata_s: number | null; parlato: boolean | null; source: string | null;
  project_id: number | null; created_at: string; copione: string | null; luogo: string | null;
  soggetto: string | null; tag: string[] | null; diritti: string | null;
};

export async function libreria(limite = 300): Promise<VoceLibreria[]> {
  const brand = await brandAttivo();
  const sb = getServerSupabase();
  const { data } = await sb.from("studio_assets")
    .select("id, url, kind, titolo, tipologia, durata_s, parlato, source, project_id, created_at, copione, luogo, soggetto, tag, diritti")
    .eq("brand", brand).eq("archiviata", false)
    .in("kind", ["video", "image", "audio"])
    .order("created_at", { ascending: false }).limit(limite);
  return (data as VoceLibreria[] | null) ?? [];
}

export async function avatar(): Promise<{ id: number; name: string }[]> {
  const brand = await brandAttivo();
  const sb = getServerSupabase();
  const { data } = await sb.from("studio_avatars").select("id, name").eq("brand", brand).order("name");
  return (data as { id: number; name: string }[] | null) ?? [];
}

export type ChiaveMancante = { id: "claude" | "kie" | "elevenlabs"; nome: string; serve: string };

/** Le chiavi senza cui un pezzo del lavoro non parte. Solo la presenza: il valore non esce mai dal server. */
export async function chiaviMancanti(): Promise<ChiaveMancante[]> {
  const voci: ChiaveMancante[] = [
    { id: "claude", nome: "Claude", serve: "scrivere e cambiare il copy" },
    { id: "kie", nome: "Kie", serve: "generare immagini e clip" },
    { id: "elevenlabs", nome: "ElevenLabs", serve: "dare la voce all'ad" },
  ];
  const manca: ChiaveMancante[] = [];
  for (const v of voci) {
    try {
      const { secrets } = await resolveCreds(v.id);
      if (!(secrets.api_key ?? "").trim()) manca.push(v);
    } catch {
      // Se non so leggerla non la dichiaro mancante: un falso allarme si smette di guardarlo.
    }
  }
  return manca;
}
