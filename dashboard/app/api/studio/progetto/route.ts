import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { STILI_AD, STILE_DEFAULT } from "@/lib/studio/styles";
import { brandAttivo } from "@/lib/brand";
import { LINGUE } from "@/lib/lingue";
import { linguaBrand } from "@/lib/lingua-attiva";

export const dynamic = "force-dynamic";

const BEAT_DEFAULT = ["hook", "problema", "agitazione", "dimostrazione", "prova", "offerta", "cta"];

// Crea un progetto dalla UI. Con `scheletro` parte già con i sette beat del
// COD italiano: uno storyboard vuoto è un invito a improvvisare.
export async function POST(req: Request) {
  let body: { azione?: "crea" | "elimina"; id?: number; nome?: string; angolo?: string; brief?: string; avatar_id?: number; formato?: string; voce?: string; scheletro?: boolean; stile?: string; folder_id?: number; lingua?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  // Il cestino del progetto: scene, asset e job se ne vanno con lui (cascade).
  // Le righe di `ai_spend` restano: quella spesa è stata fatta davvero, e il
  // budget di oggi non si azzera cancellando un progetto.
  if (body.azione === "elimina") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const { error } = await supabase.from("studio_projects").delete().eq("id", body.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const check = await supabase.from("studio_projects").select("id").eq("id", body.id).maybeSingle();
    return NextResponse.json({ ok: true, verified: !check.data });
  }

  const nome = (body.nome ?? "").trim();
  if (!nome) return NextResponse.json({ ok: false, error: "Nome mancante" }, { status: 400 });
  const { data, error } = await supabase.from("studio_projects").insert({
    brand: (await brandAttivo()), name: nome.slice(0, 160),
    folder_id: Number(body.folder_id) || null,
    angle: body.angolo?.trim() || null,
    brief: body.brief?.trim() || null,
    aspect_ratio: ["9:16", "1:1", "16:9"].includes(body.formato ?? "") ? body.formato : "9:16",
    avatar_id: Number(body.avatar_id) || null,
    voice_id: body.voce?.trim() || null,
    style: STILI_AD.some((x) => x.id === body.stile) ? body.stile : STILE_DEFAULT,
    // La lingua si congela alla nascita: cambiare l'impostazione dell'account
    // dopo non deve spostare un'ad già cominciata.
    lingua: LINGUE.some((l) => l.id === body.lingua) ? body.lingua : await linguaBrand(),
    status: "draft",
  }).select("id").single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const id = (data as { id: number }).id;

  if (body.scheletro !== false) {
    const brandCorrente = await brandAttivo();
    await supabase.from("studio_scenes").insert(BEAT_DEFAULT.map((beat, i) => ({
      brand: brandCorrente, project_id: id, idx: i + 1, beat, duration_s: 8, status: "draft",
    })));
  }
  return NextResponse.json({ ok: true, id });
}
