import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { stimaCosto } from "@/lib/studio/providers";
import { stimaSuiSecondi } from "@/lib/wizzad/conto";

export const dynamic = "force-dynamic";

// Il preventivo di UNA clip, in euro, prima di spendere. La stima è quella
// del motore che il progetto userebbe; per la clip si scala sui secondi
// della scena. Non prenota e non spende niente.
export async function POST(req: Request) {
  let body: { scena_id?: number; tipo?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const sid = Number(body.scena_id);
  const tipo = body.tipo === "immagine" ? "image" : body.tipo === "video" ? "video" : null;
  if (!sid || !tipo) return NextResponse.json({ ok: false, error: "scena_id e tipo (immagine o video) servono" }, { status: 400 });
  const BRAND = await brandAttivo();
  const sb = getServerSupabase();
  const { data } = await sb.from("studio_scenes").select("project_id, duration_s").eq("id", sid).eq("brand", BRAND).maybeSingle();
  const sc = data as { project_id: number; duration_s: number } | null;
  if (!sc) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });
  const stima = await stimaCosto(tipo, null, sc.project_id);
  const euro = tipo === "image" ? Math.ceil(stima * 100) / 100 : stimaSuiSecondi(stima, Number(sc.duration_s) || 8);
  return NextResponse.json({ ok: true, euro, secondi: Number(sc.duration_s) || 8 });
}
