import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { parlato } from "@/lib/voce/sintesi";
import { PRESET_VOCE, preset } from "@/lib/voce/preset";
import { linguaProgetto } from "@/lib/lingua-attiva";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// L'anteprima del parlato, prima di pagare il video.
//
// L'audio costa una frazione della clip: iterare qui è la differenza fra
// un'ad che convince e una che si accetta perché rifarla costerebbe troppo.
// Con la cache, riascoltare non costa nemmeno quella frazione — si paga solo
// il parlato nuovo.
//
// La voce si risolve in ordine: quella chiesta ora → quella della scena →
// quella del progetto → il clone pronto del brand. Il clone viene per ultimo
// come default, ma è il primo che si vorrebbe: per questo, appena esiste, il
// progetto lo eredita alla creazione.

export async function GET() {
  return NextResponse.json({ ok: true, preset: PRESET_VOCE });
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let body: { scena_id?: number; testo?: string; voce?: string; preset?: string; anteprima?: boolean; progetto_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const sid = Number(body.scena_id) || null;
  let testo = String(body.testo ?? "").trim();
  let pid = Number(body.progetto_id) || null;
  let voce = String(body.voce ?? "").trim();
  let presetId = String(body.preset ?? "").trim();
  let cloneId: number | null = null;
  // L'emozione della scena: la voce la recita (lib/voce/espressione.ts).
  let emozione: string | null = null;

  if (sid) {
    const sc = await supabase.from("studio_scenes")
      .select("id, project_id, speech, voice_id, audio_mode, mood, studio_projects!project_id(voice_id, voce_preset)")
      .eq("id", sid).eq("brand", BRAND).maybeSingle();
    if (sc.error) return NextResponse.json({ ok: false, error: `Lettura della scena non riuscita: ${sc.error.message}` }, { status: 500 });
    const s = sc.data as {
      id: number; project_id: number; speech: string | null; voice_id: string | null; audio_mode: string | null; mood: string | null;
      studio_projects?: { voice_id: string | null; voce_preset: string | null } | null;
    } | null;
    if (!s) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });
    if (s.audio_mode === "muta") {
      return NextResponse.json({ ok: false, error: "Questa scena è muta: cambia il modo audio se vuoi il parlato." }, { status: 400 });
    }
    testo = testo || (s.speech ?? "").trim();
    pid = pid ?? s.project_id;
    voce = voce || (s.voice_id ?? "") || (s.studio_projects?.voice_id ?? "");
    presetId = presetId || (s.studio_projects?.voce_preset ?? "");
    emozione = s.mood ?? null;
  }

  // Il clone pronto del brand: l'ultima parola quando non è stato scelto niente.
  if (!voce) {
    const c = await supabase.from("voice_clones")
      .select("id, provider_voice_id").eq("brand", BRAND).eq("status", "pronto")
      .not("provider_voice_id", "is", null).order("id", { ascending: false }).limit(1).maybeSingle();
    const clone = c.data as { id: number; provider_voice_id: string } | null;
    if (clone) { voce = clone.provider_voice_id; cloneId = clone.id; }
  } else {
    const c = await supabase.from("voice_clones").select("id")
      .eq("brand", BRAND).eq("provider_voice_id", voce).maybeSingle();
    cloneId = (c.data as { id: number } | null)?.id ?? null;
  }

  if (!voce) {
    return NextResponse.json({
      ok: false,
      error: "Nessuna voce: clona la tua in Studio → Avatar → La tua voce, oppure scegline una in Integrazioni → ElevenLabs.",
    }, { status: 400 });
  }

  const r = await parlato({
    testo, voiceId: voce, presetId: preset(presetId).id,
    emozione,
    linguaId: await linguaProgetto(pid, BRAND),
    progettoId: pid, scenaId: sid, cloneId,
    anteprima: body.anteprima === true,
  });
  if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 502 });
  return NextResponse.json({
    ok: true, url: r.url, durata_ms: r.durataMs, riusato: r.riusato,
    voce: r.voiceId, preset: preset(presetId).id,
  });
}
