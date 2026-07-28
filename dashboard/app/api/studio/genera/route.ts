import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { avviaImmagine, avviaVideo } from "@/lib/studio/jobs";
import { sintetizzaVoce } from "@/lib/studio/elevenlabs";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const BRAND = "onyx";

// Le tre generazioni di una scena: immagine (KIE, budget prenotato), clip
// (KIE image-to-video, budget prenotato), voce (ElevenLabs, abbonamento flat).
export async function POST(req: Request) {
  let body: { scena_id?: number; tipo?: "immagine" | "video" | "voce"; prompt?: string; slot?: "start" | "end" };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const sid = Number(body.scena_id);
  if (!sid) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const { data } = await supabase.from("studio_scenes")
    .select("id, project_id, prompt, speech, duration_s, start_image_url, voice_id, studio_projects(aspect_ratio, avatar_id, voice_id)")
    .eq("id", sid).eq("brand", BRAND).maybeSingle();
  const sc = data as (Record<string, unknown> & {
    studio_projects?: { aspect_ratio: string; avatar_id: number | null; voice_id: string | null };
  }) | null;
  if (!sc) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });

  if (body.tipo === "voce") {
    const r = await sintetizzaVoce({
      testo: String(sc.speech ?? ""),
      voiceId: (sc.voice_id as string) ?? sc.studio_projects?.voice_id ?? null,
      sceneId: sid,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, audio_url: r.url, caratteri: r.caratteri });
  }

  const prompt = (body.prompt ?? String(sc.prompt ?? "")).trim();
  if (!prompt) return NextResponse.json({ ok: false, error: "La scena non ha una regia: scrivi il prompt prima di generare" }, { status: 400 });

  if (body.tipo === "immagine") {
    let riferimenti: string[] = [];
    const avatarId = sc.studio_projects?.avatar_id ?? null;
    if (avatarId) {
      const av = await supabase.from("studio_avatars").select("reference_urls").eq("id", avatarId).maybeSingle();
      riferimenti = ((av.data as { reference_urls: string[] } | null)?.reference_urls) ?? [];
    }
    const r = await avviaImmagine({
      prompt, aspectRatio: sc.studio_projects?.aspect_ratio ?? "9:16",
      riferimenti, projectId: Number(sc.project_id), sceneId: sid,
      slot: body.slot === "end" ? "end" : "start",
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, avatar: riferimenti.length > 0 });
  }

  if (body.tipo === "video") {
    if (!sc.start_image_url) {
      return NextResponse.json({ ok: false, error: "Manca l'immagine iniziale: è il frame che tiene la coerenza del personaggio. Genera prima quella." }, { status: 400 });
    }
    // Veo 3 genera l'audio nativamente: la battuta va DENTRO il prompt, ed è
    // così che le scene parlano (stesso trucco di MaxFusion con Veo 3.1).
    const speech = String(sc.speech ?? "").trim();
    const promptVideo = speech
      ? `${prompt}\n\nLa persona nella scena parla in italiano e dice, con tono naturale da video fatto in casa: "${speech}". Lip-sync accurato, nessun sottotitolo impresso.`
      : prompt;
    const r = await avviaVideo({
      prompt: promptVideo, immagineIniziale: String(sc.start_image_url),
      aspectRatio: sc.studio_projects?.aspect_ratio ?? "9:16",
      durata: Number(sc.duration_s) || 8,
      projectId: Number(sc.project_id), sceneId: sid,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    await supabase.from("studio_scenes").update({ status: "generating" }).eq("id", sid);
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  return NextResponse.json({ ok: false, error: "tipo non valido (immagine | video | voce)" }, { status: 400 });
}
