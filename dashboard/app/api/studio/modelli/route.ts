import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { listaModelli } from "@/lib/studio/models";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Il catalogo dei modelli: quali app e quali motori può usare lo Studio.
//
// Gli ID cambiano nei market dei provider e ogni modello vuole l'input a modo
// suo. Tenerlo in tabella significa che un cambio del provider si sistema da
// qui in trenta secondi, invece di aspettare un deploy.

export async function GET() {
  const modelli = await listaModelli();
  return NextResponse.json({ ok: true, modelli });
}

const CAMPI_TESTO = ["model_id", "label", "note", "ref_field", "duration_field"] as const;
const CAMPI_NUM = ["ref_max", "stima", "sort"] as const;
// daily_cap è a parte: 0/vuoto significa NESSUN tetto (null), non tetto a zero.

export async function POST(req: Request) {
  let body: {
    azione?: "crea" | "salva" | "elimina" | "predefinito" | "abilita" | "per_progetto";
    id?: number; progetto_id?: number;
    provider?: string; kind?: string; enabled?: boolean; duration_as_text?: boolean;
    extra?: Record<string, unknown>;
    image_model_id?: number | null; video_model_id?: number | null; avatar_id?: number | null;
    [k: string]: unknown;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  // Il modello scelto per un singolo progetto: batte il predefinito globale.
  if (body.azione === "per_progetto") {
    if (!body.progetto_id) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.image_model_id !== undefined) patch.image_model_id = body.image_model_id || null;
    if (body.video_model_id !== undefined) patch.video_model_id = body.video_model_id || null;
    // L'avatar del progetto: e' cio' che allega le foto del volto a ogni
    // generazione. Senza, ogni scena esce con una persona diversa e non c'e'
    // nessun errore che lo dica.
    if (body.avatar_id !== undefined) patch.avatar_id = body.avatar_id || null;
    // Chi CONDUCE, nei formati a due voci: l'altro volto dell'intervista.
    // Senza, la stessa faccia fa la domanda e si risponde da sola.
    if (body.host_avatar_id !== undefined) patch.host_avatar_id = body.host_avatar_id || null;
    // La voce KIE tracciata sul progetto: l'id che l'adatta lip-sync usa per
    // ridoppiare le clip con una voce naturale di Kling.
    if (body.kie_voice_id !== undefined) patch.kie_voice_id = String(body.kie_voice_id ?? "").trim() || null;
    const { error } = await supabase.from("studio_projects").update(patch).eq("id", body.progetto_id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "crea") {
    const provider = String(body.provider ?? "");
    const kind = String(body.kind ?? "");
    const modelId = String(body.model_id ?? "").trim();
    if (!["kie", "higgsfield"].includes(provider)) return NextResponse.json({ ok: false, error: "provider non valido (kie | higgsfield)" }, { status: 400 });
    if (!["image", "video"].includes(kind)) return NextResponse.json({ ok: false, error: "kind non valido (image | video)" }, { status: 400 });
    if (!modelId) return NextResponse.json({ ok: false, error: "model_id obbligatorio: è il valore esatto che il provider si aspetta" }, { status: 400 });

    const { data, error } = await supabase.from("ai_models").insert({
      brand: (await brandAttivo()), provider, kind, model_id: modelId,
      label: String(body.label ?? "").trim() || modelId,
      note: String(body.note ?? "").trim() || null,
      ref_field: String(body.ref_field ?? "").trim() || null,
      ref_max: Number(body.ref_max ?? 0) || 0,
      duration_field: String(body.duration_field ?? "").trim() || null,
      duration_as_text: body.duration_as_text === true,
      extra: body.extra ?? {},
      stima: Number(body.stima ?? 0) || 0,
      sort: Number(body.sort ?? 100) || 100,
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });

  if (body.azione === "elimina") {
    const { error } = await supabase.from("ai_models").delete().eq("id", body.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "abilita") {
    const { error } = await supabase.from("ai_models")
      .update({ enabled: body.enabled === true, updated_at: new Date().toISOString() })
      .eq("id", body.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // Un solo predefinito per tipo: il vecchio va tolto prima, altrimenti
  // l'indice unico rifiuta la scrittura.
  if (body.azione === "predefinito") {
    const sel = await supabase.from("ai_models").select("id, kind, enabled").eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    const m = sel.data as { id: number; kind: string; enabled: boolean } | null;
    if (!m) return NextResponse.json({ ok: false, error: "Modello inesistente" }, { status: 404 });
    if (!m.enabled) return NextResponse.json({ ok: false, error: "Non puoi rendere predefinito un modello disattivato" }, { status: 400 });
    await supabase.from("ai_models").update({ is_default: false }).eq("brand", (await brandAttivo())).eq("kind", m.kind).eq("is_default", true);
    const { error } = await supabase.from("ai_models").update({ is_default: true, updated_at: new Date().toISOString() }).eq("id", m.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, kind: m.kind });
  }

  if (body.azione === "salva") {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if ("daily_cap" in body) patch.daily_cap = Number(body.daily_cap) > 0 ? Number(body.daily_cap) : null;
    for (const c of CAMPI_TESTO) if (body[c] !== undefined) patch[c] = String(body[c] ?? "").trim() || null;
    for (const c of CAMPI_NUM) if (body[c] !== undefined) patch[c] = Number(body[c]) || 0;
    if (body.duration_as_text !== undefined) patch.duration_as_text = body.duration_as_text === true;
    if (body.extra !== undefined) patch.extra = body.extra ?? {};
    if (patch.label === null) delete patch.label; // il nome non può sparire
    const { error } = await supabase.from("ai_models").update(patch).eq("id", body.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
}
