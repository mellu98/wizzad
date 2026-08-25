import { NextResponse } from "next/server";
import { leggiPreset, salvaPreset, contaPreset, type Preset } from "@/lib/studio/preset";

export const dynamic = "force-dynamic";

// «Come si gira qui»: leggere e scrivere le impostazioni di partenza del
// brand. Il preset riempie i vuoti di ogni ad nuova e non impone niente: ogni
// campo resta sovrascrivibile sulla singola ad.
export async function GET() {
  const preset = await leggiPreset();
  return NextResponse.json({ ok: true, preset, stato: contaPreset(preset) });
}

const NUMERICI = new Set(["avatar_id", "host_avatar_id", "luogo_id", "ambiente_id", "image_model_id", "video_model_id", "durata_clip", "broll_max"]);
const TESTUALI = new Set(["style", "aspect_ratio", "lingua", "mercato", "voice_id", "kie_voice_id", "set_url", "set_nota", "audio_modo", "voce_preset", "flow", "stile_broll", "regole"]);

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  // Solo i campi conosciuti, e nel tipo giusto: il preset comanda ogni ad
  // futura, quindi non è il posto dove far passare quello che arriva.
  const patch: Partial<Preset> = {};
  for (const [k, v] of Object.entries(body)) {
    if (NUMERICI.has(k)) {
      const n = Number(v);
      (patch as Record<string, unknown>)[k] = Number.isFinite(n) && n > 0 ? n : null;
    } else if (TESTUALI.has(k)) {
      const s = String(v ?? "").trim();
      (patch as Record<string, unknown>)[k] = s || null;
    } else if (k === "broll") {
      patch.broll = v === true || v === "true";
    }
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: false, error: "Niente da salvare" }, { status: 400 });
  }

  const r = await salvaPreset(patch);
  if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 500 });

  // Rilettura: quello che si dichiara salvato dev'essere salvato.
  const preset = await leggiPreset();
  return NextResponse.json({ ok: true, preset, stato: contaPreset(preset) });
}
