import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { contestoDi, claude, riscriviRegia, MOTIVO_VECCHIA_SRV } from "@/lib/wizzad/scena-server";
import { durataCambiata, pianoDivisione } from "@/lib/wizzad/scene-avanzate";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const no = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

// Le azioni su UNA clip (D5, D6): dividi in due, aggiungi un B-roll, più
// corta, più lunga, riscrivi la regia. Nessuna spende: sono testo e righe.
// Tutte toccano la scena nominata (e, dividendo, la sua gemella nuova): le
// altre scene non cambiano.
export async function POST(req: Request) {
  let b: { azione?: string; scena_id?: number; cosa?: string; istruzione?: string; regia?: string; verso?: string };
  try { b = await req.json(); } catch { return no("JSON non valido"); }
  const sid = Number(b.scena_id);
  if (!sid) return no("scena_id mancante");
  const c = await contestoDi({ scenaId: sid });
  if ("errore" in c) return no(c.errore, c.status);
  if (c.vecchia) return no(MOTIVO_VECCHIA_SRV, 409);
  const i = c.scene.findIndex((s) => s.id === sid);
  const s = c.scene[i];
  if (!s) return no("Questa non è una scena madre dell'ad.", 404);
  const sb = getServerSupabase();
  const ADESSO = () => new Date().toISOString();

  if (b.azione === "dividi" || b.azione === "durata") {
    if (c.ripresa) return no("La ripresa unica ha due parti fisse: qui non si dividono né si allungano.", 409);
  }

  if (b.azione === "dividi") {
    const p = pianoDivisione(s);
    if ("errore" in p) return no(p.errore);
    // Fa spazio sotto la scena, dal fondo, per non collidere con l'indice (project, idx).
    const tutte = await sb.from("studio_scenes").select("id, idx").eq("brand", c.brand).eq("project_id", c.progetto.id).gt("idx", s.idx).order("idx", { ascending: false });
    for (const r of ((tutte.data as { id: number; idx: number }[] | null) ?? [])) {
      const up = await sb.from("studio_scenes").update({ idx: r.idx + 1 }).eq("id", r.id).eq("brand", c.brand);
      if (up.error) return no(`Non riesco a fare spazio: ${up.error.message}`, 500);
    }
    const src = await sb.from("studio_scenes").select("beat, section, shot, avatar_id, luogo_id, ambiente_id, mood, audio_mode, voice_id, ref_urls, layout").eq("id", sid).eq("brand", c.brand).maybeSingle();
    const o = (src.data as Record<string, unknown> | null) ?? {};
    const nuova = await sb.from("studio_scenes").insert({
      brand: c.brand, project_id: c.progetto.id, idx: s.idx + 1, ...o,
      speech: p.b.speech, duration_s: p.b.durata, prompt: null, direttive: null,
      start_image_url: null, video_url: null, audio_url: null, status: "draft",
    }).select("id").single();
    if (nuova.error) return no(nuova.error.message, 500);
    // La prima metà tiene fotogramma e regia; la clip fatta sulla battuta intera non vale più.
    const mod = await sb.from("studio_scenes").update({
      speech: p.a.speech, duration_s: p.a.durata, video_url: null, audio_url: null,
      status: "draft", error: null, updated_at: ADESSO(),
    }).eq("id", sid).eq("brand", c.brand);
    if (mod.error) return no(mod.error.message, 500);
    const dopo = await sb.from("studio_scenes").select("id, speech, duration_s").in("id", [sid, (nuova.data as { id: number }).id]).eq("brand", c.brand);
    return NextResponse.json({ ok: true, nuova_id: (nuova.data as { id: number }).id, a: p.a, b: p.b, riletto: dopo.data, nota: p.nota });
  }

  if (b.azione === "durata") {
    const d = durataCambiata(s, b.verso === "lunga" ? "lunga" : "corta");
    if (d.invariata) return no(d.avviso ?? "La durata resta com'è.");
    const up = await sb.from("studio_scenes").update({ duration_s: d.durata, updated_at: ADESSO() }).eq("id", sid).eq("brand", c.brand).select("duration_s");
    if (up.error || !up.data?.length) return no(up.error?.message ?? "Non si è salvato.", 500);
    return NextResponse.json({ ok: true, durata: d.durata, avviso: d.avviso, clipVecchia: !!s.video_url });
  }

  if (b.azione === "broll") {
    const cosa = String(b.cosa ?? "").trim();
    if (cosa.length < 6) return no("Scrivi cosa deve mostrare il B-roll.");
    const nuovo = await sb.from("studio_scenes").insert({
      brand: c.brand, project_id: c.progetto.id, idx: s.idx, parent_scene_id: sid,
      prompt: cosa, direttive: cosa, duration_s: 4, audio_mode: "muta", status: "draft", speech: null,
    }).select("id").single();
    if (nuovo.error) return no(nuovo.error.message, 500);
    return NextResponse.json({ ok: true, id: (nuovo.data as { id: number }).id, nota: "Il B-roll è una clip separata, appesa a questa battuta. Il fotogramma e la clip si fanno dalla Libreria o dallo Studio." });
  }

  if (b.azione === "proponi_regia") {
    const k = await claude();
    if ("errore" in k) return no(k.errore, 400);
    const istruzione = String(b.istruzione ?? "").trim() || "La battuta o gli elementi della scena sono cambiati: riscrivi la regia perché la scena li racconti.";
    const vicine = [c.scene[i - 1], c.scene[i + 1]].filter(Boolean).map((x) => (x!.prompt ?? "").trim()).filter(Boolean).map((t) => t.slice(0, 220));
    const r = await riscriviRegia({ ...k, brand: c.brand, progetto: c.progetto, scena: s, istruzione, vicine });
    return r.ok ? NextResponse.json({ ok: true, regia: r.regia, attuale: s.prompt ?? s.direttive ?? null }) : no(r.error, 502);
  }

  if (b.azione === "salva_regia") {
    const regia = String(b.regia ?? "").trim();
    if (!regia) return no("La regia è vuota.");
    const up = await sb.from("studio_scenes").update({ prompt: regia, updated_at: ADESSO() }).eq("id", sid).eq("brand", c.brand).select("prompt");
    if (up.error || !up.data?.length) return no(up.error?.message ?? "Non si è salvata.", 500);
    return NextResponse.json({ ok: true, nota: s.start_image_url ? "Il fotogramma è fatto sulla regia di prima: rifallo se vuoi che la segua." : null });
  }

  return no("Azione sconosciuta.");
}
