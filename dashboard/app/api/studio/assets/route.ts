import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { avviaImmagine, avviaVideo } from "@/lib/studio/jobs";
import { stileById } from "@/lib/studio/styles";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const BRAND = "onyx";

// La libreria dello Studio: riordino manuale, cestino, e i due verbi che
// trasformano un'immagine ferma in materiale utilizzabile —
//
//   rifai  → stessa composizione, altro avatar, altro stile (immagine → immagine)
//   anima  → l'immagine diventa clip (immagine → video)
//
// Un frame preso da un'ad del competitor passa di qui e diventa nostro.

/** Da URL pubblico di Supabase Storage al path dentro il bucket, se è nostro. */
function pathNelBucket(url: string): string | null {
  const m = url.match(/\/storage\/v1\/object\/(?:public|sign)\/studio\/(.+?)(?:\?|$)/);
  return m ? decodeURIComponent(m[1]) : null;
}

type Asset = {
  id: number; url: string; kind: string; project_id: number | null;
  avatar_id: number | null; prompt: string | null; style: string | null;
};

export async function POST(req: Request) {
  let body: {
    azione?: "riordina" | "elimina" | "anima" | "rifai";
    id?: number; ids?: number[]; url?: string;
    progetto_id?: number; avatar_id?: number | null;
    prompt?: string; speech?: string; stile?: string; formato?: string; durata?: number;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  // ── Ordine manuale (il drag dei frame) ────────────────────────────────────
  // L'ordine arriva come lista di id: la posizione nella lista È l'indice.
  if (body.azione === "riordina") {
    const ids = (body.ids ?? []).map(Number).filter(Boolean);
    if (ids.length === 0) return NextResponse.json({ ok: false, error: "Nessun id da riordinare" }, { status: 400 });
    for (let i = 0; i < ids.length; i++) {
      const { error } = await supabase.from("studio_assets").update({ idx: i + 1 }).eq("id", ids[i]).eq("brand", BRAND);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    // Rilettura: l'ordine dichiarato dev'essere l'ordine scritto.
    const { data } = await supabase.from("studio_assets").select("id").in("id", ids).order("idx");
    return NextResponse.json({ ok: true, ordine: ((data as { id: number }[]) ?? []).map((r) => r.id) });
  }

  // ── Cestino ───────────────────────────────────────────────────────────────
  if (body.azione === "elimina") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const sel = await supabase.from("studio_assets").select("id, url").eq("id", body.id).eq("brand", BRAND).maybeSingle();
    const a = sel.data as { id: number; url: string } | null;
    if (!a) return NextResponse.json({ ok: false, error: "Asset inesistente" }, { status: 404 });

    // Se una scena usa questo file, va sganciata prima: un riferimento morto
    // fa fallire la generazione della clip con un errore incomprensibile.
    await supabase.from("studio_scenes").update({ start_image_url: null }).eq("brand", BRAND).eq("start_image_url", a.url);
    await supabase.from("studio_scenes").update({ end_image_url: null }).eq("brand", BRAND).eq("end_image_url", a.url);
    await supabase.from("studio_scenes").update({ video_url: null }).eq("brand", BRAND).eq("video_url", a.url);

    const { error } = await supabase.from("studio_assets").delete().eq("id", a.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

    // Il file dello storage si cancella solo se è nostro: gli URL dei provider
    // scadono da soli e non ci appartengono.
    const path = pathNelBucket(a.url);
    if (path) await supabase.storage.from("studio").remove([path]);
    return NextResponse.json({ ok: true, file_rimosso: !!path });
  }

  // Le due azioni generative partono da un'immagine: id in libreria oppure URL.
  let sorgente: Asset | null = null;
  let urlSorgente = (body.url ?? "").trim();
  if (body.id) {
    const sel = await supabase.from("studio_assets")
      .select("id, url, kind, project_id, avatar_id, prompt, style")
      .eq("id", body.id).eq("brand", BRAND).maybeSingle();
    sorgente = sel.data as Asset | null;
    if (!sorgente) return NextResponse.json({ ok: false, error: "Asset inesistente" }, { status: 404 });
    urlSorgente = sorgente.url;
  }
  if (!urlSorgente) return NextResponse.json({ ok: false, error: "Serve un'immagine di partenza (id o url)" }, { status: 400 });

  const progettoId = Number(body.progetto_id) || sorgente?.project_id || null;

  // Avatar: quello chiesto esplicitamente, altrimenti quello del progetto.
  let avatarId: number | null = body.avatar_id === undefined ? (sorgente?.avatar_id ?? null) : (Number(body.avatar_id) || null);
  let avatarRefs: string[] = [];
  let formato = ["9:16", "1:1", "16:9"].includes(body.formato ?? "") ? body.formato! : "9:16";
  let stileId = body.stile ?? sorgente?.style ?? null;

  if (progettoId) {
    const pr = await supabase.from("studio_projects").select("aspect_ratio, avatar_id, style").eq("id", progettoId).eq("brand", BRAND).maybeSingle();
    const p = pr.data as { aspect_ratio: string; avatar_id: number | null; style: string | null } | null;
    if (p) {
      if (!body.formato) formato = p.aspect_ratio || formato;
      if (body.avatar_id === undefined && avatarId == null) avatarId = p.avatar_id;
      if (!stileId) stileId = p.style;
    }
  }
  if (avatarId) {
    const av = await supabase.from("studio_avatars").select("reference_urls").eq("id", avatarId).eq("brand", BRAND).maybeSingle();
    avatarRefs = ((av.data as { reference_urls: string[] } | null)?.reference_urls) ?? [];
  }
  const stile = stileById(stileId);

  // ── Rifai: stessa inquadratura, la nostra persona, il nostro stile ────────
  if (body.azione === "rifai") {
    if (avatarId && avatarRefs.length === 0) {
      return NextResponse.json({ ok: false, error: "L'avatar scelto non ha foto di riferimento: senza, il volto cambia a ogni generazione." }, { status: 400 });
    }
    const idea = (body.prompt ?? "").trim();
    const prompt = idea
      ? `${idea}\n\nKeep the composition, framing and lighting of the reference image.${avatarRefs.length ? " The person must be the character from the other reference images: same face, same age, same build." : ""} ${stile.immagine}\nRemove every burned-in text, caption and subtitle.`
      : `Faithfully recreate this exact shot: same composition, same layout, same lighting.${avatarRefs.length ? " Replace the person with the character from the other reference images: same face, same age, same build." : ""} Replace the product with the ONYX anti-snoring mouthpiece. Remove every burned-in text, caption and subtitle. ${stile.immagine}`;

    const r = await avviaImmagine({
      prompt, aspectRatio: formato,
      riferimenti: [urlSorgente, ...avatarRefs].slice(0, 5),
      projectId: progettoId, avatarId: progettoId ? null : avatarId,
      ancora: false, stile: stile.id,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  // ── Anima: l'immagine diventa una clip ───────────────────────────────────
  if (body.azione === "anima") {
    const idea = (body.prompt ?? "").trim();
    const speech = (body.speech ?? "").trim();
    // Regia in inglese (i modelli la seguono meglio), battuta in italiano:
    // è la lingua che il pubblico sente.
    const prompt = [
      idea || "Bring this still image to life with natural, subtle motion. Keep the subject's identity, framing, lighting and background exactly as in the image.",
      speech ? `The person in the scene speaks ITALIAN and says, in a natural conversational tone: "${speech}". Accurate lip-sync. No burned-in subtitles or captions.` : "",
      stile.video,
    ].filter(Boolean).join("\n\n");

    const r = await avviaVideo({
      prompt, immagineIniziale: urlSorgente, aspectRatio: formato,
      durata: Math.min(Math.max(Number(body.durata) || 8, 2), 30),
      projectId: progettoId, avatarId: progettoId ? null : avatarId,
      stile: stile.id,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  return NextResponse.json({ ok: false, error: "azione non valida (riordina | elimina | anima | rifai)" }, { status: 400 });
}
