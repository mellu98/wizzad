import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Override manuali per giorno.
// POST { date, action:'save'|'reset', o_revenue?, o_ad_spend?, o_shipping?,
//        o_giacenze_cost?, o_fees?, note? }
// Un campo assente/null azzera quel singolo override (torna al calcolato).

const FIELDS = ["o_revenue", "o_ad_spend", "o_shipping", "o_giacenze_cost", "o_fees"] as const;

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON non valido" }, { status: 400 });
  }
  const date = b.date as string | undefined;
  if (!date) return NextResponse.json({ error: "date mancante" }, { status: 400 });

  const supabase = getServerSupabase();

  if (b.action === "reset") {
    const { error } = await supabase
      .from("daily_overrides")
      .delete()
      .eq("brand", BRAND)
      .eq("date", date);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const row: Record<string, unknown> = {
    brand: BRAND,
    date,
    note: (b.note as string) ?? null,
    updated_at: new Date().toISOString(),
  };
  for (const f of FIELDS) {
    const v = b[f];
    row[f] = v === "" || v === undefined || v === null ? null : Number(v);
  }

  // se tutti i campi sono null, elimina la riga (nessun override attivo)
  const allNull = FIELDS.every((f) => row[f] === null);
  if (allNull) {
    await supabase.from("daily_overrides").delete().eq("brand", BRAND).eq("date", date);
    return NextResponse.json({ ok: true });
  }

  const { error } = await supabase
    .from("daily_overrides")
    .upsert(row, { onConflict: "brand,date" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
