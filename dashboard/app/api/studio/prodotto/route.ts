import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { shotById } from "@/lib/studio/prodotto";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Le foto reali del prodotto. L'upload passa da /api/studio/upload (firma):
// qui si registra il file caricato sotto il suo shot, si annota, si elimina.

type Riga = { id: number; shot_id: string; url: string; note: string | null; created_at: string };

export async function GET() {
  const supabase = getServerSupabase();
  const { data, error } = await supabase.from("product_shots")
    .select("id, shot_id, url, note, created_at")
    .eq("brand", (await brandAttivo())).order("id", { ascending: false });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, foto: (data as Riga[]) ?? [] });
}

export async function POST(req: Request) {
  let body: { azione?: "registra" | "elimina" | "nota"; shot_id?: string; path?: string; id?: number; nota?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (body.azione === "registra") {
    const shot = shotById(body.shot_id ?? "");
    if (!shot) return NextResponse.json({ ok: false, error: "shot_id non valido" }, { status: 400 });
    if (!body.path) return NextResponse.json({ ok: false, error: "path mancante" }, { status: 400 });
    const url = supabase.storage.from("studio").getPublicUrl(body.path).data.publicUrl;
    const { data, error } = await supabase.from("product_shots")
      .insert({ brand: (await brandAttivo()), shot_id: shot.id, url })
      .select("id, shot_id, url").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    // Rilettura: la foto è registrata solo se si rilegge dal database.
    const check = await supabase.from("product_shots").select("id").eq("id", (data as { id: number }).id).maybeSingle();
    return NextResponse.json({ ok: true, foto: data, verified: !!check.data });
  }

  if (body.azione === "elimina") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const sel = await supabase.from("product_shots").select("url").eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    const url = (sel.data as { url: string } | null)?.url;
    await supabase.from("product_shots").delete().eq("id", body.id).eq("brand", (await brandAttivo()));
    // Il file si rimuove solo se sta nel nostro storage.
    const marker = "/storage/v1/object/public/studio/";
    if (url?.includes(marker)) {
      await supabase.storage.from("studio").remove([url.split(marker)[1].split("?")[0]]);
    }
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "nota") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    await supabase.from("product_shots").update({ note: (body.nota ?? "").trim() || null }).eq("id", body.id).eq("brand", (await brandAttivo()));
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "azione non valida (registra | elimina | nota)" }, { status: 400 });
}
