import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { getServerSupabase } from "@/lib/supabase";
import { controllaUso } from "@/lib/wizzad/libreria";

export const dynamic = "force-dynamic";

// «Usala in un'ad»: una clip già girata o già pagata entra in una scena a 0 €.
// Non nasce nessun job e non parte nessuna generazione: la scena punta al file.

/** Le scene di un'ad, per scegliere dove mettere la clip. */
export async function GET(req: Request) {
  const ad = Number(new URL(req.url).searchParams.get("ad"));
  if (!Number.isInteger(ad)) return NextResponse.json({ ok: false, error: "ad mancante" }, { status: 400 });
  const brand = await brandAttivo();
  const { data, error } = await getServerSupabase().from("studio_scenes")
    .select("id, idx, speech, video_url").eq("brand", brand).eq("project_id", ad).is("parent_scene_id", null).order("idx");
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, scene: data ?? [] });
}

export async function POST(req: Request) {
  let body: { asset_id?: number; scene_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!Number.isInteger(body.asset_id) || !Number.isInteger(body.scene_id)) return NextResponse.json({ ok: false, error: "clip o scena mancante" }, { status: 400 });
  const brand = await brandAttivo();
  const sb = getServerSupabase();

  const { data: a, error: ea } = await sb.from("studio_assets")
    .select("id, url, kind, source, diritti, stato, durata_s").eq("id", body.asset_id).eq("brand", brand).maybeSingle();
  if (ea) return NextResponse.json({ ok: false, error: ea.message }, { status: 500 });
  if (!a) return NextResponse.json({ ok: false, error: "Clip inesistente." }, { status: 404 });
  const no = controllaUso(a as { kind: string; source: string | null; diritti: string | null });
  if (no) return NextResponse.json({ ok: false, error: no }, { status: 400 });

  const { data: s, error: es } = await sb.from("studio_scenes")
    .select("id, project_id").eq("id", body.scene_id).eq("brand", brand).maybeSingle();
  if (es) return NextResponse.json({ ok: false, error: es.message }, { status: 500 });
  if (!s) return NextResponse.json({ ok: false, error: "Scena inesistente." }, { status: 404 });

  const patch: Record<string, unknown> = { video_url: (a as { url: string }).url, status: "done", error: null };
  const { error: eu } = await sb.from("studio_scenes").update(patch).eq("id", body.scene_id).eq("brand", brand);
  if (eu) return NextResponse.json({ ok: false, error: eu.message }, { status: 500 });
  // Si rilegge: la risposta dice cosa c'è nel database.
  const { data: r } = await sb.from("studio_scenes").select("id, video_url, status").eq("id", body.scene_id).eq("brand", brand).maybeSingle();
  if (!r || (r as { video_url: string | null }).video_url !== (a as { url: string }).url) return NextResponse.json({ ok: false, error: "Non risulta salvata." }, { status: 500 });
  if ((a as { stato: string | null }).stato === "da_usare") await sb.from("studio_assets").update({ stato: "in_uso" }).eq("id", body.asset_id).eq("brand", brand);
  return NextResponse.json({ ok: true, project_id: (s as { project_id: number }).project_id, costo: 0 });
}
