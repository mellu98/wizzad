import { regiaPersona } from "@/lib/wizzad/regia";
import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { urlPubblico } from "@/lib/archivio";
import { preparaAd } from "@/lib/wizzad/crea";

export const dynamic = "force-dynamic";

// Crea l'ad dal percorso guidato: il progetto e una scena per battuta.
// Non spende niente: frame, voci e clip partono dopo, una alla volta, ognuna
// col suo preventivo in euro.
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const BRAND = await brandAttivo();
  const r = preparaAd(body, BRAND);
  if (!r.ok) return NextResponse.json({ ok: false, error: r.errore }, { status: 400 });
  const ad = r.ad;
  const sb = getServerSupabase();

  if (ad.avatarId) {
    const suo = await sb.from("studio_avatars").select("id").eq("id", ad.avatarId).eq("brand", BRAND).maybeSingle();
    if (!suo.data) return NextResponse.json({ ok: false, error: "Questo volto non è del progetto." }, { status: 400 });
  }
  // La ripresa unica vuole Omni nel catalogo del progetto: senza, le clip
  // partirebbero col motore predefinito, che non è la ricetta approvata.
  let motoreVideo: number | null = null;
  if (ad.ripresa) {
    const m = await sb.from("ai_models").select("id").eq("brand", BRAND).eq("provider", "kie").eq("kind", "video")
      .eq("model_id", ad.ripresa.modello).eq("enabled", true).maybeSingle();
    if (!m.data) return NextResponse.json({ ok: false, error: "Il progetto non ha Gemini Omni 1.2 Flash fra i motori: va applicata la migrazione 0167 (catalogo Omni)." }, { status: 400 });
    motoreVideo = (m.data as { id: number }).id;
  }

  const { data, error } = await sb.from("studio_projects").insert({
    brand: BRAND, name: ad.nome, tipo: "ad", angle: ad.angolo, aspect_ratio: "9:16",
    avatar_id: ad.avatarId, status: "draft", video_model_id: motoreVideo,
    reference_video_url: ad.videoPath ? urlPubblico(ad.videoPath) : null,
    wizzad: ad.wizzad,
  }).select("id").single();
  if (error) {
    const manca = /wizzad/.test(error.message);
    return NextResponse.json({
      ok: false,
      error: manca ? "Il database non ha ancora la colonna «wizzad»: va applicata la migrazione 0164." : error.message,
    }, { status: 500 });
  }
  const id = (data as { id: number }).id;

  const righe = ad.scene.map((s) => ({
    brand: BRAND, project_id: id, idx: s.idx, beat: s.beat, speech: s.speech,
    duration_s: s.duration_s, direttive: s.direttive, prompt: ad.ripresa ? regiaPersona(ad.wizzad.scelte) : null, audio_mode: s.audio_mode, shot: "libere", status: "draft", start_image_url: null as string | null,
  }));
  // L'immagine di prova scelta (passo 4) è il fotogramma di partenza della prima
  // scena: solo se è una immagine di QUESTO brand.
  if (ad.guidaAsset && righe[0]) {
    const g = await sb.from("studio_assets").select("url").eq("id", ad.guidaAsset).eq("brand", BRAND).eq("kind", "image").maybeSingle();
    const url = (g.data as { url: string } | null)?.url;
    if (!url) {
      await sb.from("studio_projects").delete().eq("id", id).eq("brand", BRAND);
      return NextResponse.json({ ok: false, error: "L'immagine di prova scelta non è di questo progetto." }, { status: 400 });
    }
    righe[0].start_image_url = url;
  }
  const sc = await sb.from("studio_scenes").insert(righe).select("id");
  if (sc.error) {
    // Un'ad senza scene è un'ad rotta: si toglie, e si dice cosa è successo.
    await sb.from("studio_projects").delete().eq("id", id).eq("brand", BRAND);
    return NextResponse.json({ ok: false, error: `Le scene non si sono salvate: ${sc.error.message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true, id, scene: (sc.data ?? []).length });
}
