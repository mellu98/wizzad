import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { generaVideoScena } from "@/lib/studio/genera-scena";
import { avviaEstensione } from "@/lib/studio/jobs";
import { formato as formatoDi } from "@/lib/wizzad/formati";
import { MODELLO_ALLUNGA, MODELLO_OMNI, promptAllunga } from "@/lib/wizzad/ripresa";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Fa (o rifà) la clip di UNA scena, con la ricetta del formato dell'ad.
// «Persona che parla»: la prima parte è una ripresa Omni di 15 s col
// personaggio del volto; l'allungamento attacca 10 s in coda all'ultima prima
// parte riuscita, e rifarlo non tocca la prima parte. Gli altri formati usano
// il motore video del progetto. Il preventivo l'ha già visto chi clicca.
export async function POST(req: Request) {
  let body: { scena_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const sid = Number(body.scena_id);
  if (!sid) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });
  const BRAND = await brandAttivo();
  const sb = getServerSupabase();
  const { data } = await sb.from("studio_scenes").select("id, idx, project_id, speech, prompt, direttive, duration_s, parent_scene_id").eq("id", sid).eq("brand", BRAND).maybeSingle();
  const sc = data as { id: number; idx: number; project_id: number; speech: string | null; prompt: string | null; direttive: string | null; duration_s: number; parent_scene_id: number | null } | null;
  if (!sc) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });
  const pr = await sb.from("studio_projects").select("wizzad, avatar_id").eq("id", sc.project_id).eq("brand", BRAND).maybeSingle();
  const p = pr.data as { wizzad: { formato?: string } | null; avatar_id: number | null } | null;
  if (!p?.wizzad) return NextResponse.json({ ok: false, error: "Ad fatta prima di wizzad: qui si guarda e si scarica, non si rifà." }, { status: 409 });
  const f = formatoDi(p?.wizzad?.formato);

  if (!f.ripresa || !p?.wizzad?.formato) {
    const r = await generaVideoScena(sid);
    return r.ok ? NextResponse.json(r) : NextResponse.json({ ok: false, error: r.error }, { status: r.status });
  }

  const { data: madri } = await sb.from("studio_scenes").select("id, idx").eq("brand", BRAND).eq("project_id", sc.project_id).is("parent_scene_id", null).order("idx");
  const ordine = ((madri as { id: number; idx: number }[] | null) ?? []).map((x) => x.id);
  const posto = ordine.indexOf(sid);

  if (posto === 0) {
    const av = p.avatar_id
      ? await sb.from("studio_avatars").select("omni").eq("id", p.avatar_id).eq("brand", BRAND).maybeSingle()
      : { data: null };
    const pers = (av.data as { omni: { personaggio?: string } | null } | null)?.omni?.personaggio;
    if (!pers) return NextResponse.json({ ok: false, error: "Il volto non è ancora pronto per Omni: preparalo (è gratis), poi rifai la ripresa." }, { status: 400 });
    await sb.from("studio_scenes").update({ audio_mode: "parlata", duration_s: f.ripresa.base - 1, updated_at: new Date().toISOString() }).eq("id", sid).eq("brand", BRAND);
    const r = await generaVideoScena(sid, { modello: MODELLO_OMNI, personaggi: [pers], movimento: false });
    return r.ok ? NextResponse.json(r) : NextResponse.json({ ok: false, error: r.error }, { status: r.status });
  }

  if (posto === 1) {
    const prima = ordine[0];
    const { data: j } = await sb.from("studio_jobs").select("id, external_id").eq("brand", BRAND).eq("scene_id", prima)
      .eq("kind", "video").eq("model", MODELLO_OMNI).eq("status", "done").order("id", { ascending: false }).limit(1).maybeSingle();
    const sorgente = j as { id: number; external_id: string | null } | null;
    if (!sorgente?.external_id) return NextResponse.json({ ok: false, error: "Prima serve la prima parte della ripresa, fatta con Omni." }, { status: 400 });
    await sb.from("studio_scenes").update({ audio_mode: "parlata", duration_s: f.ripresa.allunga - 1, updated_at: new Date().toISOString() }).eq("id", sid).eq("brand", BRAND);
    const r = await avviaEstensione({
      taskId: sorgente.external_id, prompt: promptAllunga(sc.prompt || sc.direttive || "", sc.speech ?? ""),
      secondi: f.ripresa.allunga, projectId: sc.project_id, sceneId: sid,
    });
    return r.ok ? NextResponse.json({ ...r, modello: MODELLO_ALLUNGA }) : NextResponse.json({ ok: false, error: r.error }, { status: 400 });
  }

  return NextResponse.json({ ok: false, error: "La ripresa unica ha due parti: questa scena è in più." }, { status: 400 });
}
