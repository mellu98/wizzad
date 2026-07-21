import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// POST { brand, path, content } — salva una sezione della Bibbia.
// Il CEO scrive dalla dashboard; gli agenti Hermes NON passano da qui
// (le sezioni locked restano modificabili solo dall'umano per costituzione).
export async function POST(req: Request) {
  let body: { brand?: string; path?: string; content?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  const { brand, path, content } = body;
  if (!brand || !path || typeof content !== "string") {
    return NextResponse.json({ ok: false, error: "Campi richiesti: brand, path, content" }, { status: 400 });
  }
  if (content.length > 100_000) {
    return NextResponse.json({ ok: false, error: "Contenuto troppo lungo (max 100KB)" }, { status: 400 });
  }
  const supabase = getServerSupabase();
  const { error } = await supabase
    .from("bibbia_sections")
    .update({ content, updated_at: new Date().toISOString() })
    .eq("brand", brand)
    .eq("path", path);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
