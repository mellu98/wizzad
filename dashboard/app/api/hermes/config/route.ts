import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const { data } = await supabase.from("hermes_config").select("autonomy").eq("brand", BRAND).maybeSingle();
  return NextResponse.json({ ok: true, autonomy: (data as { autonomy: string } | null)?.autonomy ?? "testing" });
}

// POST { autonomy: "testing" | "guarded" }
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { autonomy?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const autonomy = body.autonomy === "guarded" ? "guarded" : "testing";
  const supabase = getServerSupabase();
  const { error } = await supabase.from("hermes_config").upsert({ brand: BRAND, autonomy, updated_at: new Date().toISOString() }, { onConflict: "brand" });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  await supabase.from("hermes_events").insert({ brand: BRAND, kind: "info", title: `Autonomia impostata: ${autonomy === "testing" ? "testing (massima)" : "guarded (con review)"}` });
  return NextResponse.json({ ok: true, autonomy });
}
