import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Il CAST di un'ad: chi ci recita, con che voce, con che vestiti e da quale
// inquadratura parte ogni sua clip.
//
// Prima queste quattro cose stavano in quattro posti diversi — l'avatar nella
// libreria, la voce in un select, i vestiti dentro un ambiente, il frame
// dentro la singola scena — e nessuno le vedeva insieme. Ma sono la stessa
// domanda: «questa persona, in questa ad, com'è?». Se la risposta cambia fra
// la clip 2 e la 7, l'ad è da rifare e lo si scopre in montaggio.
//
// La camera fissa vive sul PROGETTO (studio_projects.camere) e non sulla
// scena: così è una regola della serie e non una scelta ripetuta quaranta
// volte a mano.
export async function GET(req: Request) {
  const pid = Number(new URL(req.url).searchParams.get("progetto"));
  if (!pid) return NextResponse.json({ ok: false, error: "progetto mancante" }, { status: 400 });
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const [pRes, sRes, aRes] = await Promise.all([
    supabase.from("studio_projects")
      .select("id, avatar_id, host_avatar_id, camere, set_url, ambiente_id, voice_id, stile_broll")
      .eq("id", pid).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_scenes")
      .select("id, idx, avatar_id, start_image_url, speech, audio_mode, parent_scene_id")
      .eq("project_id", pid).eq("brand", BRAND).order("idx"),
    supabase.from("studio_avatars")
      .select("id, name, reference_urls, voice_id, description").eq("brand", BRAND).order("id"),
  ]);
  if (!pRes.data) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  const prog = pRes.data as { avatar_id: number | null; host_avatar_id: number | null; camere: Record<string, string> | null; set_url: string | null; ambiente_id: number | null; voice_id: string | null; stile_broll: string | null };
  const scene = (sRes.data as { id: number; idx: number; avatar_id: number | null; start_image_url: string | null; speech: string | null; audio_mode: string | null; parent_scene_id: number | null }[]) ?? [];
  const tutti = (aRes.data as { id: number; name: string; reference_urls: string[] | null; voice_id: string | null; description: string | null }[]) ?? [];

  // Chi recita davvero in QUESTA ad: i volti sulle scene più quelli
  // dichiarati sul progetto. Un elenco di venti avatar del brand non è il
  // cast di un'ad, è una rubrica.
  const coinvolti: number[] = [];
  for (const s of scene) if (s.avatar_id && !coinvolti.includes(s.avatar_id)) coinvolti.push(s.avatar_id);
  for (const id of [prog.avatar_id, prog.host_avatar_id]) if (id && !coinvolti.includes(id)) coinvolti.push(id);

  const camere = prog.camere ?? {};
  const cast = coinvolti.map((id) => {
    const a = tutti.find((x) => x.id === id);
    const sue = scene.filter((s) => s.avatar_id === id);
    return {
      id,
      nome: a?.name ?? `avatar ${id}`,
      foto: (a?.reference_urls ?? []).slice(0, 3),
      voce: a?.voice_id ?? null,
      descrizione: a?.description ?? null,
      ruolo: id === prog.host_avatar_id ? "conduce" : id === prog.avatar_id ? "protagonista" : "altro",
      scene: sue.length,
      camera: camere[String(id)] ?? null,
      // I frame già generati con lui: la camera fissa si sceglie fra questi,
      // perché sono fotogrammi di questa ad e non di un'altra.
      frameDisponibili: sue.map((s) => s.start_image_url).filter((u): u is string => !!u).slice(0, 8),
    };
  });

  return NextResponse.json({
    ok: true, cast,
    setUrl: prog.set_url, ambienteId: prog.ambiente_id, voceProgetto: prog.voice_id,
    stileBroll: prog.stile_broll,
    avatarsDisponibili: tutti.map((a) => ({ id: a.id, name: a.name, foto: (a.reference_urls ?? [])[0] ?? null })),
    scene: scene.filter((s) => !s.parent_scene_id).length,
  });
}

export async function POST(req: Request) {
  let body: { azione?: string; progetto_id?: number; avatar_id?: number; url?: string | null; stile?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id obbligatorio" }, { status: 400 });
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  // Il mondo visivo degli inserti: vale per tutta l'ad, quindi sta sul
  // progetto e non sulla singola scena.
  if (body.azione === "stile_broll") {
    const { error } = await supabase.from("studio_projects")
      .update({ stile_broll: String(body.stile ?? "").trim() || null, updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const aid = Number(body.avatar_id);
  if (!aid) return NextResponse.json({ ok: false, error: "avatar_id obbligatorio" }, { status: 400 });

  if (body.azione === "camera") {
    const pr = await supabase.from("studio_projects").select("camere").eq("id", pid).eq("brand", BRAND).maybeSingle();
    if (!pr.data) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
    const camere = { ...((pr.data as { camere: Record<string, string> | null }).camere ?? {}) };
    const url = String(body.url ?? "");
    if (url.startsWith("http")) camere[String(aid)] = url; else delete camere[String(aid)];

    const { error } = await supabase.from("studio_projects")
      .update({ camere, updated_at: new Date().toISOString() }).eq("id", pid).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

    // La camera si applica SUBITO alle scene di quell'avatar che non hanno
    // ancora un frame: sceglierla e poi doverla riportare a mano su venti
    // scene è lo stesso lavoro di prima con un passaggio in più.
    let applicate = 0;
    if (url.startsWith("http")) {
      const { data } = await supabase.from("studio_scenes")
        .update({ start_image_url: url, updated_at: new Date().toISOString() })
        .eq("project_id", pid).eq("brand", BRAND).eq("avatar_id", aid)
        .is("start_image_url", null).select("id");
      applicate = ((data as unknown[]) ?? []).length;
    }
    return NextResponse.json({ ok: true, applicate });
  }

  return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
}
