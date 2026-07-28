import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

// Gli obiettivi del CEO. Cambiarli ricalcola tutte le soglie: non c'è nulla
// di memorizzato a valle, quindi non c'è nulla da invalidare.
export async function POST(req: Request) {
  let body: {
    target_net_margin?: number; lookback_days?: number;
    decision_window_days?: number; kill_multiple?: number; min_orders_for_verdict?: number;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const patch: Record<string, unknown> = { brand: BRAND, updated_at: new Date().toISOString() };
  if (body.target_net_margin != null) {
    const m = Number(body.target_net_margin);
    if (!(m >= 0 && m < 0.95)) return NextResponse.json({ ok: false, error: "Margine fuori scala (0–0,95)" }, { status: 400 });
    patch.target_net_margin = m;
  }
  if (body.lookback_days != null) patch.lookback_days = Math.min(Math.max(Number(body.lookback_days), 7), 365);
  if (body.decision_window_days != null) patch.decision_window_days = Math.min(Math.max(Number(body.decision_window_days), 1), 90);
  if (body.kill_multiple != null) patch.kill_multiple = Math.min(Math.max(Number(body.kill_multiple), 1), 10);
  if (body.min_orders_for_verdict != null) patch.min_orders_for_verdict = Math.min(Math.max(Number(body.min_orders_for_verdict), 1), 50);

  const supabase = getServerSupabase();
  const { error } = await supabase.from("margin_targets").upsert(patch, { onConflict: "brand" });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  // Rilettura: la soglia nuova arriva dalla view, non dal payload.
  const { data } = await supabase.from("v_cpa_target")
    .select("cpa_target, cpa_breakeven, roas_target_meta, target_net_margin")
    .eq("brand", BRAND).maybeSingle();
  return NextResponse.json({ ok: true, soglie: data });
}
