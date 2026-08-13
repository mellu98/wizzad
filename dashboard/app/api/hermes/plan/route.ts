import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// POST { action:"create", name, description, settings? } | { action:"set_status", id, status }
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { action?: string; id?: number; name?: string; description?: string; settings?: unknown; status?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  const supabase = getServerSupabase();

  if (body.action === "create") {
    if (!body.name) return NextResponse.json({ ok: false, error: "name mancante" }, { status: 400 });
    const { error } = await supabase.from("hermes_plans").insert({
      brand: BRAND, name: body.name, description: body.description ?? null, settings: body.settings ?? null,
    });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    await supabase.from("hermes_events").insert({ brand: BRAND, kind: "plan", title: "Piano creato (bozza): " + body.name });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set_status") {
    if (!body.id || !body.status || !["draft", "active", "paused", "done"].includes(body.status)) {
      return NextResponse.json({ ok: false, error: "id/status non validi" }, { status: 400 });
    }
    const patch: Record<string, unknown> = { status: body.status };
    if (body.status === "active") patch.activated_at = new Date().toISOString();
    const { data, error } = await supabase.from("hermes_plans").update(patch).eq("id", body.id).eq("brand", BRAND).select("name").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    await supabase.from("hermes_events").insert({ brand: BRAND, kind: "plan", title: "Piano " + (data?.name ?? body.id) + " → " + body.status });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "action non valida" }, { status: 400 });
}
