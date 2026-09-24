import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { costruisciPacchetto, type ScenaExport } from "@/lib/studio/remotion";
import { scenePerMontaggio } from "@/lib/studio/montaggio-dati";
import { montaggioPerRender, type ScenaPerMontaggio } from "@/lib/studio/montaggio";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Il pacchetto di montaggio: Jarvis prepara il progetto, il tuo computer
// renderizza. Renderizzare qui vorrebbe dire tenere occupata una funzione
// serverless per minuti, per fare una cosa che la tua macchina fa gratis.
export async function POST(req: Request) {
  let body: { progetto_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const [pRes, dati] = await Promise.all([
    supabase.from("studio_projects").select("name, aspect_ratio, vo_url, vo_duration, montaggio").eq("id", pid).eq("brand", (await brandAttivo())).maybeSingle(),
    // La stessa lettura dell'editor: durata misurata dei file e parole coi tempi.
    scenePerMontaggio((await brandAttivo()), pid),
  ]);

  const prog = pRes.data as { name: string; aspect_ratio: string; vo_url: string | null; vo_duration: number | null; montaggio: unknown } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  const scene = dati.scene as unknown as ScenaExport[];
  if (scene.length === 0) return NextResponse.json({ ok: false, error: "Nessuna scena da montare" }, { status: 400 });

  // Il montaggio dell'editor, se salvato: si normalizza contro le scene VERE
  // di adesso — un segmento su una scena eliminata si scarta, non rompe il
  // render fra tre giorni.
  const montaggio = montaggioPerRender(prog.montaggio, scene as unknown as ScenaPerMontaggio[], !!prog.vo_url);

  const p = costruisciPacchetto({
    nome: prog.name, formato: prog.aspect_ratio || "9:16", scene,
    voceUnica: prog.vo_url ? { url: prog.vo_url, durata: Number(prog.vo_duration ?? 0) } : null,
    montaggio,
    parole: dati.parole,
  });

  return NextResponse.json({
    ok: true,
    files: p.files,
    durata: p.durataSecondi,
    scene: p.scene,
    avvisi: p.avvisi,
    conClip: scene.filter((s) => s.video_url).length,
    voceUnica: !!prog.vo_url,
    montaggio: !!montaggio,
  });
}
