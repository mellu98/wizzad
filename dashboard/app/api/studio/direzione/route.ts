import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { completaDirezione, type ScenaDaCompletare } from "@/lib/studio/completa-direzione";

export const dynamic = "force-dynamic";

// La diagnosi della Direzione, e il gesto che la chiude.
//
// GET (?progetto=) dice cosa manca; POST {azione:"completa"} lo riempie —
// solo dove è vuoto, mai sopra una scelta già fatta. Il calcolo sta in una
// funzione pura con le sue prove: «di chi è questa battuta» non ammette una
// risposta che cambia a ogni chiamata.
async function leggi(pid: number) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const pr = await supabase.from("studio_projects")
    .select("id, avatar_id, host_avatar_id, ambiente_id, set_url")
    .eq("id", pid).eq("brand", BRAND).maybeSingle();
  if (!pr.data) return null;
  const prog = pr.data as { avatar_id: number | null; host_avatar_id: number | null; ambiente_id: number | null; set_url: string | null };

  const scRes = await supabase.from("studio_scenes")
    .select("id, idx, beat, speech, avatar_id, luogo_id, ambiente_id, shot, audio_mode, voice_id, start_image_url")
    .eq("project_id", pid).eq("brand", BRAND).order("idx");
  const scene = (scRes.data as ScenaDaCompletare[]) ?? [];

  // Le voci dei due protagonisti, e il luogo più usato nell'ad: se dodici
  // scene su quattordici stanno nello stesso posto, quello È il luogo della
  // serie — chiederlo di nuovo sarebbe far ridigitare una cosa già decisa.
  const ids = [prog.avatar_id, prog.host_avatar_id].filter((x): x is number => !!x);
  const voci: Record<number, string | null> = {};
  if (ids.length) {
    const { data } = await supabase.from("studio_avatars").select("id, voice_id").in("id", ids).eq("brand", BRAND);
    for (const a of (data as { id: number; voice_id: string | null }[]) ?? []) voci[a.id] = a.voice_id;
  }
  const conteggio = new Map<number, number>();
  for (const s of scene) if (s.luogo_id) conteggio.set(s.luogo_id, (conteggio.get(s.luogo_id) ?? 0) + 1);
  const luogoDominante = [...conteggio.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const diagnosi = completaDirezione(scene, {
    avatarId: prog.avatar_id,
    hostAvatarId: prog.host_avatar_id,
    luogoId: luogoDominante,
    ambienteId: prog.ambiente_id,
    voci,
  });
  return { diagnosi, prog };
}

export async function GET(req: Request) {
  const pid = Number(new URL(req.url).searchParams.get("progetto"));
  if (!pid) return NextResponse.json({ ok: false, error: "progetto mancante" }, { status: 400 });
  const letto = await leggi(pid);
  if (!letto) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  return NextResponse.json({ ok: true, ...letto.diagnosi });
}

export async function POST(req: Request) {
  let body: { azione?: string; progetto_id?: number };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
  if (body.azione !== "completa") return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });

  const letto = await leggi(pid);
  if (!letto) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  const { patch, bloccanti } = letto.diagnosi;
  if (patch.length === 0) {
    return NextResponse.json({ ok: true, scritte: 0, bloccanti, nota: "Non manca niente: ogni scena ha già volto, luogo e mani." });
  }

  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let scritte = 0;
  const errori: string[] = [];
  for (const p of patch) {
    const { error } = await supabase.from("studio_scenes")
      .update({ ...p.campi, updated_at: new Date().toISOString() })
      .eq("id", p.id).eq("brand", BRAND);
    if (error) errori.push(`scena ${p.id}: ${error.message}`); else scritte++;
  }

  // Rilettura: quello che si dichiara scritto dev'essere scritto davvero.
  const dopo = await leggi(pid);
  return NextResponse.json({
    ok: errori.length === 0,
    scritte,
    resta: dopo?.diagnosi.patch.length ?? 0,
    bloccanti: dopo?.diagnosi.bloccanti ?? bloccanti,
    error: errori.length ? errori.join(" · ") : null,
  });
}
