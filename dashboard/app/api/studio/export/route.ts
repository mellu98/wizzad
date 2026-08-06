import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { costruisciPacchetto, type ScenaExport } from "@/lib/studio/remotion";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const BRAND = "onyx";

// Il pacchetto di montaggio: Jarvis prepara il progetto, il tuo computer
// renderizza. Renderizzare qui vorrebbe dire tenere occupata una funzione
// serverless per minuti, per fare una cosa che la tua macchina fa gratis.
export async function POST(req: Request) {
  let body: { progetto_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const [pRes, sRes] = await Promise.all([
    supabase.from("studio_projects").select("name, aspect_ratio").eq("id", pid).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_scenes")
      .select("idx, beat, speech, duration_s, start_image_url, video_url, audio_url")
      .eq("project_id", pid).eq("brand", BRAND).order("idx"),
  ]);

  const prog = pRes.data as { name: string; aspect_ratio: string } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  const scene = (sRes.data as ScenaExport[]) ?? [];
  if (scene.length === 0) return NextResponse.json({ ok: false, error: "Nessuna scena da montare" }, { status: 400 });

  const p = costruisciPacchetto({ nome: prog.name, formato: prog.aspect_ratio || "9:16", scene });

  return NextResponse.json({
    ok: true,
    files: p.files,
    durata: p.durataSecondi,
    scene: p.scene,
    avvisi: p.avvisi,
    conClip: scene.filter((s) => s.video_url).length,
  });
}
