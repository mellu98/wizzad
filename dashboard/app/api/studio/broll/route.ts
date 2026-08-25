import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { proponiBroll } from "@/lib/studio/broll";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// I B-ROLL come clip separate, appese alla loro battuta. La logica sta in
// lib/studio/broll.ts perché serve anche dopo la scrittura del copy, quando
// il preset del brand chiede di cercarli da solo.
export async function POST(req: Request) {
  let body: { azione?: string; progetto_id?: number; quanti?: number; scena_id?: number; testo?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  // ── Aggiungere un inserto a mano, su una scena precisa ────────────────
  if (body.azione === "aggiungi") {
    const BRAND = await brandAttivo();
    const supabase = getServerSupabase();
    const sid = Number(body.scena_id);
    const testo = String(body.testo ?? "").trim();
    if (!sid || !testo) return NextResponse.json({ ok: false, error: "scena_id e testo obbligatori" }, { status: 400 });
    const madre = await supabase.from("studio_scenes")
      .select("id, idx, duration_s, luogo_id, ambiente_id").eq("id", sid).eq("project_id", pid).eq("brand", BRAND).maybeSingle();
    if (!madre.data) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });
    const m = madre.data as { id: number; idx: number; duration_s: number; luogo_id: number | null; ambiente_id: number | null };

    const { data, error } = await supabase.from("studio_scenes").insert({
      brand: BRAND, project_id: pid, parent_scene_id: m.id,
      // L'indice resta quello della madre: l'inserto non sposta il copione.
      idx: m.idx, beat: "B-roll", speech: null,
      duration_s: Math.min(6, Math.max(3, Math.round(m.duration_s / 2))),
      // Muta e senza volto per costruzione: se ci fosse qualcuno che parla,
      // sarebbero due persone che parlano nello stesso momento.
      audio_mode: "muta", shot: "libere", avatar_id: null,
      direttive: testo, luogo_id: m.luogo_id, ambiente_id: m.ambiente_id,
      status: "draft",
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  if (body.azione !== "proponi") {
    return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
  }
  const esito = await proponiBroll(pid, Number(body.quanti) || 4);
  return NextResponse.json(esito, { status: esito.ok ? 200 : 400 });
}
