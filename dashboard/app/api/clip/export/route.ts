import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { costruisciPacchettoClip, type MomentoExport } from "@/lib/clipping/remotion";
import type { ParolaTempo } from "@/lib/clipping/sottotitoli";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Il pacchetto di montaggio delle clip approvate.
//
// Escono solo le APPROVATE: un pacchetto con dentro anche i proposti sarebbe
// un pacchetto da ripulire a mano, cioè il lavoro che questa pagina esiste
// per evitare.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { progetto_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const [pRes, mRes] = await Promise.all([
    supabase.from("clip_projects").select("name, source_url, parole").eq("id", pid).eq("brand", BRAND).maybeSingle(),
    supabase.from("clip_moments").select("id, idx, da, a, titolo, template, editor")
      .eq("project_id", pid).eq("brand", BRAND).eq("stato", "approvato").order("idx"),
  ]);

  const prog = pRes.data as { name: string; source_url: string | null; parole: ParolaTempo[] } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  const momenti = (mRes.data as MomentoExport[]) ?? [];
  if (momenti.length === 0) {
    return NextResponse.json({ ok: false, error: "Nessuna clip approvata: approva i momenti che vuoi montare" }, { status: 400 });
  }

  const p = costruisciPacchettoClip({
    nome: prog.name,
    sorgente: prog.source_url ?? "",
    parole: (prog.parole ?? []) as ParolaTempo[],
    momenti,
  });

  return NextResponse.json({ ok: true, files: p.files, clip: p.clip, durata: p.durataTotale, avvisi: p.avvisi });
}
