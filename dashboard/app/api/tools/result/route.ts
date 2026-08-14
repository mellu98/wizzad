import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// GET ?ref=... — recupera l'esito di una run.
// Serve quando la connessione HTTP cade durante una generazione lunga: il lavoro
// prosegue e resta salvato in tool_runs, il client lo ripesca da qui.
export async function GET(req: Request) {
  const BRAND = await brandAttivo();
  const ref = new URL(req.url).searchParams.get("ref");
  if (!ref) return NextResponse.json({ ok: false, error: "ref mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("tool_runs")
    .select("id, status, output, error, model, used_web, cost_eur").eq("brand", BRAND)
    .eq("client_ref", ref)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ ok: true, status: "unknown" });

  const row = data as {
    id: number; status: string; output: string | null; error: string | null;
    model: string | null; used_web: boolean; cost_eur: number | null;
  };
  return NextResponse.json({
    ok: true,
    status: row.status,
    runId: row.id,
    output: row.output,
    error: row.error,
    model: row.model,
    usedWeb: row.used_web,
    costEur: row.cost_eur,
  });
}
