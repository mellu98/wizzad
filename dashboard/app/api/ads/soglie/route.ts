import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Gli obiettivi delle soglie CPA: il margine che il CEO vuole tenere e i
// parametri dei verdetti. Si scrive SOLO margin_targets: soglie, colori e
// verdetti nascono dalle view, non c'è niente di salvato a valle da correggere.
//
// Questa route mancava: lo slider salvava su un endpoint inesistente e il 404
// HTML di Next diventava «Unexpected token '<'» — un errore che non diceva
// niente. Il salvataggio segue la regola di tutte le scritture: upsert,
// rilettura di conferma, e la risposta riporta la soglia RICALCOLATA dalla
// view, non l'anteprima del client.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: {
    target_net_margin?: number; lookback_days?: number;
    decision_window_days?: number; kill_multiple?: number; min_orders_for_verdict?: number;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const margine = Number(body.target_net_margin);
  if (!Number.isFinite(margine) || margine < 0 || margine > 0.9) {
    return NextResponse.json({ ok: false, error: "Margine fuori scala: dev'essere fra 0 e 0.9" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  const { data: existing } = await supabase.from("margin_targets")
    .select("*").eq("brand", BRAND).maybeSingle();

  const patch = {
    brand: BRAND,
    target_net_margin: margine,
    lookback_days: intFra(body.lookback_days, 3, 90) ?? (existing as { lookback_days?: number } | null)?.lookback_days ?? 14,
    decision_window_days: intFra(body.decision_window_days, 1, 30) ?? (existing as { decision_window_days?: number } | null)?.decision_window_days ?? 3,
    kill_multiple: numFra(body.kill_multiple, 1, 5) ?? (existing as { kill_multiple?: number } | null)?.kill_multiple ?? 2,
    min_orders_for_verdict: intFra(body.min_orders_for_verdict, 1, 50) ?? (existing as { min_orders_for_verdict?: number } | null)?.min_orders_for_verdict ?? 3,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase.from("margin_targets").upsert(patch, { onConflict: "brand" });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  // Rilettura di conferma + la soglia vera, ricalcolata dalla view.
  const [check, soglie] = await Promise.all([
    supabase.from("margin_targets").select("target_net_margin").eq("brand", BRAND).maybeSingle(),
    supabase.from("v_cpa_target").select("cpa_target, cpa_breakeven").eq("brand", BRAND).maybeSingle(),
  ]);
  if (!check.data) return NextResponse.json({ ok: false, error: "scrittura non confermata dalla rilettura" }, { status: 500 });

  return NextResponse.json({
    ok: true,
    verified: true,
    obiettivi: patch,
    soglie: soglie.data ?? null,
  });
}

function numFra(v: unknown, min: number, max: number): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}
function intFra(v: unknown, min: number, max: number): number | null {
  const n = numFra(v, min, max);
  return n == null ? null : Math.round(n);
}
