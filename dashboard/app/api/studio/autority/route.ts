import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { avviaImmagine } from "@/lib/studio/jobs";
import { scriviRegie } from "@/lib/studio/regia-ai";
import { interpretaCopy } from "@/lib/studio/copy-interprete";
import { pianoAutority, promptParlante, type ModoAutority } from "@/lib/studio/autority";
import { creaSceneAutority } from "@/lib/studio/autority-scene";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

// Il formato «autority»: un volto che spiega, e sotto la prova.
//
// Tre azioni: generare la posa del parlante (che diventa il fotogramma di
// partenza di OGNI sua clip), leggere il copione separando le battute dalle
// prove da mostrare, e creare le scene — il parlato come scene madri, gli
// inserti come loro figli, ciascuno nel proprio mondo visivo.
export async function POST(req: Request) {
  let body: {
    azione?: string; progetto_id?: number;
    modo?: ModoAutority; descrizione?: string; luogo?: string; formato?: string; avatar_id?: number; foto?: string[];
    testo?: string; frame?: string; stile_broll?: string;
    battute?: { speech?: string; durata?: number; prova?: string | null }[];
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const formato = ["9:16", "1:1", "16:9"].includes(String(body.formato)) ? String(body.formato) : "9:16";
  const modo: ModoAutority = body.modo === "ambiente" ? "ambiente" : "greenscreen";

  // ── La posa del parlante: il frame da cui parte ogni sua clip ──────────
  if (body.azione === "genera_parlante") {
    const avatarId = Number(body.avatar_id) || null;
    let foto = (body.foto ?? []).map(String).filter((u) => u.startsWith("http")).slice(0, 3);
    let nome = "the presenter";
    if (avatarId && foto.length === 0) {
      const { data } = await supabase.from("studio_avatars")
        .select("name, reference_urls").eq("id", avatarId).eq("brand", BRAND).maybeSingle();
      const a = data as { name: string; reference_urls: string[] | null } | null;
      if (a) { nome = a.name; foto = (a.reference_urls ?? []).slice(0, 3); }
    }
    if (foto.length === 0) {
      return NextResponse.json({ ok: false, error: "Senza foto di riferimento il volto cambia a ogni clip: scegli un avatar con le sue foto." }, { status: 400 });
    }
    const r = await avviaImmagine({
      prompt: promptParlante({ modo, descrizione: body.descrizione, luogo: typeof body.luogo === "string" ? body.luogo : null, formato }),
      aspectRatio: formato,
      riferimenti: foto,
      riferimentiEtichettati: foto.map((u) => ({ url: u, ruolo: "avatar", etichetta: `the face of ${nome}` })),
      op: `autority-parlante-${modo}`,
    });
    return r.ok
      ? NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima })
      : NextResponse.json({ ok: false, error: r.error }, { status: 400 });
  }

  // ── Il copione: battute da una parte, prove dall'altra ─────────────────
  if (body.azione === "leggi") {
    const testo = String(body.testo ?? "").trim();
    if (!testo) return NextResponse.json({ ok: false, error: "Incolla il copione: è vuoto." }, { status: 400 });
    const letto = await interpretaCopy({ testo, progettoId: body.progetto_id ?? null });
    if (!letto.ok) return NextResponse.json({ ok: false, error: letto.error }, { status: 400 });

    // Una scena b-roll dell'interprete diventa la PROVA della battuta
    // precedente: nel formato autority il parlato non si interrompe mai —
    // l'inserto ci va sopra.
    const battute: { speech: string; durata: number; prova: string | null }[] = [];
    for (const s of letto.scene) {
      if (s.ripresa === "broll" || !s.speech) {
        const prova = s.indicazione ?? s.speech;
        if (prova && battute.length > 0) battute[battute.length - 1].prova = prova;
        continue;
      }
      battute.push({ speech: s.speech, durata: s.durata, prova: s.indicazione });
    }
    const piano = pianoAutority(battute);
    return NextResponse.json({ ok: true, ...piano, avvisi: [...letto.avvisi, ...piano.avvisi] });
  }

  // ── Le scene: parlato come madri, prove come figli ─────────────────────
  if (body.azione !== "applica") {
    return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
  }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
  const pr = await supabase.from("studio_projects").select("id, avatar_id").eq("id", pid).eq("brand", BRAND).maybeSingle();
  if (!pr.data) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  const piano = pianoAutority((body.battute ?? []).map((b) => ({
    speech: String(b.speech ?? ""), durata: Number(b.durata) || 6, prova: b.prova ?? null,
  })));
  if (piano.scene.length === 0) return NextResponse.json({ ok: false, error: "Nessuna battuta." }, { status: 400 });

  const { data: esistenti } = await supabase.from("studio_scenes")
    .select("id, start_image_url, video_url").eq("project_id", pid).eq("brand", BRAND);
  const gia = (esistenti as { start_image_url: string | null; video_url: string | null }[]) ?? [];
  if (gia.some((s) => s.start_image_url || s.video_url)) {
    return NextResponse.json({ ok: false, error: "Questa ad ha già frame o clip: crea un'ad nuova invece di sovrascrivere materiale pagato." }, { status: 409 });
  }
  if (gia.length > 0) await supabase.from("studio_scenes").delete().eq("project_id", pid).eq("brand", BRAND);

  const frame = String(body.frame ?? "").startsWith("http") ? String(body.frame) : null;
  const avatarId = Number(body.avatar_id) || (pr.data as { avatar_id: number | null }).avatar_id;

  // Le madri (il parlato) e i figli (le prove): stessa funzione condivisa
  // con la strada corta «Metti solo il copy», che scrive le stesse righe.
  const scene = await creaSceneAutority({ brand: BRAND, progettoId: pid, piano, avatarId, frame });
  if (!scene.ok) return NextResponse.json({ ok: false, error: scene.error }, { status: 500 });

  // Il mondo visivo degli inserti, se scelto nel percorso.
  if (body.stile_broll) {
    await supabase.from("studio_projects").update({ stile_broll: body.stile_broll }).eq("id", pid).eq("brand", BRAND);
  }

  const { data: tutte } = await supabase.from("studio_scenes")
    .select("id, direttive").eq("project_id", pid).eq("brand", BRAND).order("idx");
  const regie = await scriviRegie(pid, ((tutte as { id: number; direttive: string | null }[]) ?? [])
    .map((s) => ({ id: s.id, indicazione: s.direttive })));

  return NextResponse.json({
    ok: true, scene: scene.madri, inserti: scene.figli,
    regie: regie.ok ? { scritte: regie.scritte } : { errore: regie.error },
    avvisi: piano.avvisi,
  });
}
