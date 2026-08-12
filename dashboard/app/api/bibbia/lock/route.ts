import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// POST { brand, path, locked } — blocca/sblocca una sezione della Bibbia.
export async function POST(req: Request) {
  let b: { brand?: string; path?: string; locked?: boolean; folder_id?: number | null };
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!b.brand || !b.path || typeof b.locked !== "boolean") return NextResponse.json({ ok: false, error: "brand, path, locked richiesti" }, { status: 400 });
  const supabase = getServerSupabase();
  let q = supabase.from("bibbia_sections").update({ locked: b.locked }).eq("brand", b.brand).eq("path", b.path);
  q = Number(b.folder_id) ? q.eq("folder_id", Number(b.folder_id)) : q.is("folder_id", null);
  const { error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  await supabase.from("hermes_events").insert({ brand: b.brand, kind: "info", title: `Sezione Bibbia ${b.locked ? "bloccata" : "sbloccata"}: ${b.path}` });
  return NextResponse.json({ ok: true, locked: b.locked });
}
