import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { trascrivi } from "@/lib/studio/elevenlabs";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// I progetti di clipping: una sorgente lunga, e i tagli che ne escono.
//
// La trascrizione è il passo caro e si fa UNA VOLTA per sorgente: da lì
// escono sia i momenti (che sono intervalli dentro quelle parole) sia i
// sottotitoli (che sono le stesse parole, cronometrate). Rifarla per ogni
// clip sarebbe pagare due volte lo stesso lavoro.

export async function GET(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const id = Number(new URL(req.url).searchParams.get("id") ?? 0) || null;

  if (id) {
    const [pr, mo] = await Promise.all([
      supabase.from("clip_projects").select("*").eq("id", id).eq("brand", BRAND).maybeSingle(),
      supabase.from("clip_moments").select("*").eq("project_id", id).eq("brand", BRAND).order("idx"),
    ]);
    if (!pr.data) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
    return NextResponse.json({ ok: true, progetto: pr.data, momenti: mo.data ?? [] });
  }

  const { data, error } = await supabase.from("clip_projects")
    .select("id, name, source_kind, durata_s, status, created_at")
    .eq("brand", BRAND).order("id", { ascending: false }).limit(60);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, progetti: data ?? [] });
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let body: {
    azione?: "crea" | "elimina" | "trascrivi" | "rinomina";
    id?: number; nome?: string; url?: string; kind?: string; durata?: number; lingua?: string;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  if (body.azione === "crea") {
    const nome = (body.nome ?? "").trim();
    const url = (body.url ?? "").trim();
    if (!nome) return NextResponse.json({ ok: false, error: "Dai un nome alla sorgente" }, { status: 400 });
    if (!/^https?:\/\//.test(url)) return NextResponse.json({ ok: false, error: "Carica il video: manca l'URL della sorgente" }, { status: 400 });
    const { data, error } = await supabase.from("clip_projects").insert({
      brand: BRAND, name: nome.slice(0, 120), source_url: url,
      source_kind: ["upload", "youtube", "tiktok"].includes(String(body.kind)) ? body.kind : "upload",
      durata_s: Number(body.durata) || null,
      lingua: body.lingua ?? null,
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });

  if (body.azione === "rinomina") {
    const { error } = await supabase.from("clip_projects")
      .update({ name: (body.nome ?? "").trim().slice(0, 120) || "Senza nome", updated_at: new Date().toISOString() })
      .eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "elimina") {
    const { error } = await supabase.from("clip_projects").delete().eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // ── La trascrizione: parola per parola, con i tempi ──────────────────────
  // Scribe restituisce l'istante di OGNI parola. È il dato che rende esatti
  // i tagli (un momento comincia su una parola, non su un secondo tondo) e i
  // sottotitoli (la parola si accende quando la senti, non quando si stima).
  if (body.azione === "trascrivi") {
    const pr = await supabase.from("clip_projects").select("id, source_url, parole")
      .eq("id", body.id).eq("brand", BRAND).maybeSingle();
    const prog = pr.data as { id: number; source_url: string | null; parole: unknown[] } | null;
    if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
    if (!prog.source_url) return NextResponse.json({ ok: false, error: "Nessuna sorgente da trascrivere" }, { status: 400 });

    const r = await trascrivi(prog.source_url);
    if (!r.ok) {
      await supabase.from("clip_projects").update({ error: r.error, updated_at: new Date().toISOString() }).eq("id", prog.id);
      return NextResponse.json({ ok: false, error: r.error }, { status: 502 });
    }
    const parole = r.parole ?? [];
    if (parole.length === 0) {
      return NextResponse.json({ ok: false, error: "La trascrizione non ha restituito parole: la sorgente ha una traccia parlata?" }, { status: 502 });
    }
    const durata = parole[parole.length - 1].a;
    const { error } = await supabase.from("clip_projects").update({
      parole, transcript: r.testo ?? null, durata_s: durata,
      status: "trascritto", error: null, updated_at: new Date().toISOString(),
    }).eq("id", prog.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true, parole: parole.length, durata: Math.round(durata), caratteri: (r.testo ?? "").length });
  }

  return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
}
