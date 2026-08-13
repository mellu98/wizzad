import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// GET — elenco chat, fissate in cima.
export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("hermes_conversations")
    .select("id, title, pinned, created_at, updated_at")
    .eq("brand", BRAND)
    .order("pinned", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, conversations: data ?? [] });
}

// POST { id, action: "delete" | "rename" | "pin", title?, pinned? }
// "delete" rimuove anche i messaggi: una chat cancellata non deve lasciare code.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { id?: number; action?: string; title?: string; pinned?: boolean; ids?: number[] };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  // cancellazione multipla
  if (body.action === "delete" && Array.isArray(body.ids) && body.ids.length > 0) {
    await supabase.from("hermes_messages").delete().eq("brand", BRAND).in("conversation_id", body.ids);
    const { error } = await supabase.from("hermes_conversations").delete().eq("brand", BRAND).in("id", body.ids);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, deleted: body.ids.length });
  }

  if (!body.id || !body.action) return NextResponse.json({ ok: false, error: "id e action richiesti" }, { status: 400 });

  if (body.action === "delete") {
    await supabase.from("hermes_messages").delete().eq("brand", BRAND).eq("conversation_id", body.id);
    const { error } = await supabase.from("hermes_conversations").delete().eq("brand", BRAND).eq("id", body.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, deleted: 1 });
  }

  if (body.action === "rename") {
    const title = (body.title ?? "").trim().slice(0, 120);
    if (!title) return NextResponse.json({ ok: false, error: "Titolo vuoto" }, { status: 400 });
    const { error } = await supabase.from("hermes_conversations").update({ title }).eq("brand", BRAND).eq("id", body.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "pin") {
    const { error } = await supabase.from("hermes_conversations").update({ pinned: body.pinned !== false }).eq("brand", BRAND).eq("id", body.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "action non valida" }, { status: 400 });
}
