import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { STILI_AD, STILE_DEFAULT } from "@/lib/studio/styles";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

const BEAT_DEFAULT = ["hook", "problema", "agitazione", "dimostrazione", "prova", "offerta", "cta"];

// Crea un progetto dalla UI. Con `scheletro` parte già con i sette beat del
// COD italiano: uno storyboard vuoto è un invito a improvvisare.
export async function POST(req: Request) {
  let body: { nome?: string; angolo?: string; brief?: string; avatar_id?: number; formato?: string; voce?: string; scheletro?: boolean; stile?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const nome = (body.nome ?? "").trim();
  if (!nome) return NextResponse.json({ ok: false, error: "Nome mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const { data, error } = await supabase.from("studio_projects").insert({
    brand: BRAND, name: nome.slice(0, 160),
    angle: body.angolo?.trim() || null,
    brief: body.brief?.trim() || null,
    aspect_ratio: ["9:16", "1:1", "16:9"].includes(body.formato ?? "") ? body.formato : "9:16",
    avatar_id: Number(body.avatar_id) || null,
    voice_id: body.voce?.trim() || null,
    style: STILI_AD.some((x) => x.id === body.stile) ? body.stile : STILE_DEFAULT,
    status: "draft",
  }).select("id").single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const id = (data as { id: number }).id;

  if (body.scheletro !== false) {
    await supabase.from("studio_scenes").insert(BEAT_DEFAULT.map((beat, i) => ({
      brand: BRAND, project_id: id, idx: i + 1, beat, duration_s: 8, status: "draft",
    })));
  }
  return NextResponse.json({ ok: true, id });
}
