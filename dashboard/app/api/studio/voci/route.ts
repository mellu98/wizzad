import { NextResponse } from "next/server";
import { listaVoci } from "@/lib/studio/elevenlabs";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Catalogo voci ElevenLabs + salvataggio della voce di un progetto.
export async function GET() {
  const r = await listaVoci();
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}

export async function POST(req: Request) {
  let body: { progetto_id?: number; voice_id?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
  const supabase = getServerSupabase();
  const { error } = await supabase.from("studio_projects")
    .update({ voice_id: body.voice_id?.trim() || null, updated_at: new Date().toISOString() })
    .eq("id", pid).eq("brand", (await brandAttivo()));
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
