import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Modifiche allo storyboard dalla UI: testo delle scene, aggiunta, duplica,
// elimina. Le generazioni passano da /api/studio/genera.
export async function POST(req: Request) {
  let body: {
    azione?: "salva" | "aggiungi" | "duplica" | "elimina" | "salva_transcript";
    scena_id?: number; progetto_id?: number;
    speech?: string; prompt?: string; beat?: string; durata?: number; shot?: string; section?: string;
    start_image_url?: string; transcript?: string;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (body.azione === "salva_transcript") {
    if (!body.progetto_id) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
    const { error } = await supabase.from("studio_projects")
      .update({ reference_transcript: body.transcript ?? "", updated_at: new Date().toISOString() })
      .eq("id", body.progetto_id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "salva") {
    if (!body.scena_id) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.speech !== undefined) patch.speech = body.speech || null;
    if (body.prompt !== undefined) patch.prompt = body.prompt || null;
    if (body.beat !== undefined) patch.beat = body.beat || null;
    if (body.section !== undefined) patch.section = body.section || null;
    if (body.shot !== undefined) patch.shot = body.shot === "non_specificato" ? null : body.shot || null;
    if (body.durata !== undefined) patch.duration_s = Math.min(Math.max(Number(body.durata) || 8, 2), 30);
    if (body.start_image_url !== undefined) patch.start_image_url = body.start_image_url || null;
    const { error } = await supabase.from("studio_scenes").update(patch).eq("id", body.scena_id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "aggiungi") {
    if (!body.progetto_id) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
    const max = await supabase.from("studio_scenes").select("idx").eq("project_id", body.progetto_id).order("idx", { ascending: false }).limit(1).maybeSingle();
    const idx = ((max.data as { idx: number } | null)?.idx ?? 0) + 1;
    const { data, error } = await supabase.from("studio_scenes").insert({
      brand: (await brandAttivo()), project_id: body.progetto_id, idx, beat: body.beat ?? null, duration_s: 8, status: "draft",
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  if (body.azione === "duplica") {
    if (!body.scena_id) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });
    const src = await supabase.from("studio_scenes").select("*").eq("id", body.scena_id).eq("brand", (await brandAttivo())).maybeSingle();
    const s = src.data as Record<string, unknown> | null;
    if (!s) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });
    const max = await supabase.from("studio_scenes").select("idx").eq("project_id", Number(s.project_id)).order("idx", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await supabase.from("studio_scenes").insert({
      brand: (await brandAttivo()), project_id: s.project_id, idx: ((max.data as { idx: number } | null)?.idx ?? 0) + 1,
      beat: s.beat, speech: s.speech, prompt: s.prompt, duration_s: s.duration_s,
      start_image_url: s.start_image_url, status: "draft",
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  if (body.azione === "elimina") {
    if (!body.scena_id) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });
    const src = await supabase.from("studio_scenes").select("project_id").eq("id", body.scena_id).eq("brand", (await brandAttivo())).maybeSingle();
    const pid = (src.data as { project_id: number } | null)?.project_id ?? null;
    const { error } = await supabase.from("studio_scenes").delete().eq("id", body.scena_id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

    // I numeri non devono restare bucati: finiscono nei nomi dei file che
    // scarichi per il montaggio, e una scaletta 1,2,4,5 si monta male.
    if (pid) {
      const { data } = await supabase.from("studio_scenes").select("id, idx")
        .eq("project_id", pid).eq("brand", (await brandAttivo())).order("idx");
      const righe = (data as { id: number; idx: number }[]) ?? [];
      for (let i = 0; i < righe.length; i++) {
        if (righe[i].idx !== i + 1) await supabase.from("studio_scenes").update({ idx: i + 1 }).eq("id", righe[i].id);
      }
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
}
