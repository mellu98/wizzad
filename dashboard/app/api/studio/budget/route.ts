import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Il rubinetto del lavoro AI, separato dalla spesa pubblicitaria.
export async function POST(req: Request) {
  let body: { daily_cap?: number; autonomous?: boolean };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const patch: Record<string, unknown> = { brand: (await brandAttivo()), updated_at: new Date().toISOString() };
  if (body.daily_cap != null) {
    const c = Number(body.daily_cap);
    if (!(c >= 0 && c <= 10000)) return NextResponse.json({ ok: false, error: "Tetto fuori scala (0–10.000 €)" }, { status: 400 });
    patch.daily_cap = c;
  }
  if (body.autonomous != null) patch.autonomous = Boolean(body.autonomous);

  const supabase = getServerSupabase();
  const { error } = await supabase.from("ai_budget").upsert(patch, { onConflict: "brand" });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  const { data } = await supabase.from("v_ai_budget_today").select("*").eq("brand", (await brandAttivo())).maybeSingle();
  return NextResponse.json({ ok: true, budget: data });
}
