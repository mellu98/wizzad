import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Il rubinetto del lavoro AI, separato dalla spesa pubblicitaria.
export async function POST(req: Request) {
  let body: { weekly_cap?: number; daily_cap?: number; autonomous?: boolean };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const patch: Record<string, unknown> = { brand: (await brandAttivo()), updated_at: new Date().toISOString() };
  // `daily_cap` resta accettato per i client vecchi, e viene tradotto: sette
  // volte, che e' la stessa conversione usata dalla migration. Un campo che
  // sparisce senza traduzione fa scrivere un tetto a zero senza dirlo.
  const cap = body.weekly_cap != null ? Number(body.weekly_cap)
            : body.daily_cap != null ? Number(body.daily_cap) * 7
            : null;
  if (cap != null) {
    if (!(cap >= 0 && cap <= 70000)) {
      return NextResponse.json({ ok: false, error: "Tetto fuori scala (0–70.000 €/settimana)" }, { status: 400 });
    }
    patch.weekly_cap = cap;
  }
  if (body.autonomous != null) patch.autonomous = Boolean(body.autonomous);

  const supabase = getServerSupabase();
  const { error } = await supabase.from("ai_budget").upsert(patch, { onConflict: "brand" });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  const { data } = await supabase.from("v_pool_settimana").select("*").eq("brand", (await brandAttivo())).maybeSingle();
  return NextResponse.json({ ok: true, budget: data });
}
