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

  const { data, error } = await sb.from("studio_projects").insert({
    brand: BRAND, name: ad.nome, tipo: "ad", angle: ad.angolo, aspect_ratio: "9:16",
    avatar_id: ad.avatarId, status: "draft",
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
    duration_s: s.duration_s, direttive: s.direttive, audio_mode: "auto", shot: "libere", status: "draft",
  }));
  const sc = await sb.from("studio_scenes").insert(righe).select("id");
  if (sc.error) {
    // Un'ad senza scene è un'ad rotta: si toglie, e si dice cosa è successo.
    await sb.from("studio_projects").delete().eq("id", id).eq("brand", BRAND);
    return NextResponse.json({ ok: false, error: `Le scene non si sono salvate: ${sc.error.message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true, id, scene: (sc.data ?? []).length });
}
