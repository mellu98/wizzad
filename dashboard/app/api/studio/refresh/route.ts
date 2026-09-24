import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { aggiornaJobInCorso } from "@/lib/studio/jobs";
import { avanzaCoda } from "@/lib/studio/coda";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Il polling della UI: interroga il provider sui job in corso e restituisce
// lo stato aggiornato del progetto. Idempotente per costruzione.
//
// Senza progetto_id sincronizza comunque tutti i job del brand: è la chiamata
// della Libreria, che guarda attraverso i progetti. Prima esisteva solo la
// variante per progetto, e un job osservato dalla sola Libreria restava
// «running» per sempre — nessuno chiedeva mai al provider come stava.
export async function POST(req: Request) {
  let body: { progetto_id?: number };
  try { body = await req.json(); } catch { body = {}; }
  const pid = Number(body.progetto_id);

  const agg = await aggiornaJobInCorso(20);
  // Il secondo motore della coda: il polling di chi guarda. Se il callback
  // del fornitore non arriva (host locale, rete), la coda avanza comunque
  // finché una pagina è aperta — che è esattamente il funzionamento di prima,
  // quindi il caso peggiore non perde niente.
  await avanzaCoda(6).catch(() => {});
  if (!pid) {
    const supabase = getServerSupabase();
    const { data } = await supabase.from("studio_jobs").select("id")
      .eq("brand", (await brandAttivo())).in("status", ["queued", "running"]);
    return NextResponse.json({ ok: true, aggiornati: agg, job_attivi: data ?? [] });
  }
  const supabase = getServerSupabase();
  const [scRes, jobRes, budRes] = await Promise.all([
    supabase.from("studio_scenes").select("*").eq("project_id", pid).eq("brand", (await brandAttivo())).order("idx"),
    supabase.from("studio_jobs").select("id, scene_id, kind, status, progress, error, cost_estimate, cost_actual").eq("project_id", pid).eq("brand", (await brandAttivo())).in("status", ["queued", "running"]),
    supabase.from("v_pool_settimana").select("weekly_cap, residuo, speso").eq("brand", (await brandAttivo())).maybeSingle(),
  ]);
  return NextResponse.json({
    ok: true,
    scene: scRes.data ?? [],
    job_attivi: jobRes.data ?? [],
    budget: budRes.data ?? null,
    aggiornati: agg,
  });
}
