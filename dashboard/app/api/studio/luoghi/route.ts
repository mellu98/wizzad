import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { avviaImmagine, aggiornaJobInCorso } from "@/lib/studio/jobs";
import { stileEffettivo } from "@/lib/studio/stili-db";
import { promptImmagine } from "@/lib/studio/prompting";
import { etichettaRiferimenti } from "@/lib/studio/formati";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// I luoghi ricorrenti: il «dove» come identità, al pari del «chi».
//
// Il ristorante 1 deve restare il ristorante 1 in ogni scena. Come per gli
// avatar, l'identità sta nelle immagini di riferimento bloccate: qui si
// creano i luoghi, si generano le PROVE (tavole vuote nello stile dell'ad,
// quante servono, con indicazioni per correggere il tiro) e se ne sceglie
// una come riferimento. Le prove non toccano l'identità finché non scegli.

const opProva = (id: number) => `luogo_prova_${id}`;

export async function GET(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const url = new URL(req.url);
  const luogoId = Number(url.searchParams.get("luogo") ?? 0) || null;

  // Le prove appena finite devono comparire: il polling del popup passa da qui.
  if (luogoId) await aggiornaJobInCorso(10);

  const { data: luoghi, error } = await supabase.from("studio_luoghi")
    .select("id, name, description, reference_urls, avatar_id")
    .eq("brand", BRAND).order("name");
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  if (!luogoId) return NextResponse.json({ ok: true, luoghi: luoghi ?? [] });

  const [proveRes, jobRes] = await Promise.all([
    supabase.from("studio_assets").select("id, url, created_at")
      .eq("brand", BRAND).eq("op", opProva(luogoId)).eq("kind", "image")
      .order("id", { ascending: false }).limit(24),
    supabase.from("studio_jobs").select("id")
      .eq("brand", BRAND).in("status", ["queued", "running"])
      .eq("input->>op", opProva(luogoId)),
  ]);
  return NextResponse.json({
    ok: true, luoghi: luoghi ?? [],
    prove: proveRes.data ?? [],
    in_generazione: (jobRes.data ?? []).length,
  });
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: {
    azione?: "crea" | "salva" | "elimina" | "genera_prova" | "scegli" | "rimuovi_riferimento";
    id?: number; nome?: string; descrizione?: string; avatar_id?: number | null;
    stile?: string; indicazioni?: string; progetto_id?: number; url?: string; formato?: string;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (body.azione === "crea") {
    const nome = (body.nome ?? "").trim();
    if (!nome) return NextResponse.json({ ok: false, error: "Dai un nome al luogo (es. Ristorante 1)" }, { status: 400 });
    const { data, error } = await supabase.from("studio_luoghi").upsert({
      brand: BRAND, name: nome.slice(0, 80),
      description: body.descrizione?.trim() || null,
      avatar_id: body.avatar_id ?? null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "brand,name" }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });

  if (body.azione === "salva") {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.nome !== undefined) patch.name = (body.nome ?? "").trim().slice(0, 80) || undefined;
    if (body.descrizione !== undefined) patch.description = body.descrizione?.trim() || null;
    if (body.avatar_id !== undefined) patch.avatar_id = body.avatar_id ?? null;
    const { error } = await supabase.from("studio_luoghi").update(patch).eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "elimina") {
    // Le scene che lo usavano restano: luogo_id torna null via FK. Le prove
    // in libreria restano pure — sono state pagate.
    const { error } = await supabase.from("studio_luoghi").delete().eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const lu = await supabase.from("studio_luoghi")
    .select("id, name, description, reference_urls")
    .eq("id", body.id).eq("brand", BRAND).maybeSingle();
  const luogo = lu.data as { id: number; name: string; description: string | null; reference_urls: string[] } | null;
  if (!luogo) return NextResponse.json({ ok: false, error: "Luogo inesistente" }, { status: 404 });

  // ── La prova: una tavola del luogo, nello stile dell'ad ──────────────────
  // VUOTA di persone: il luogo è il palco, i personaggi entrano nelle scene.
  // Le indicazioni correggono il tiro tra un tentativo e l'altro; una volta
  // scelto un riferimento, le prove successive PARTONO da quello — stessa
  // sala, varianti di taglio e di luce.
  if (body.azione === "genera_prova") {
    const descrizione = (body.descrizione ?? luogo.description ?? "").trim();
    const indicazioni = (body.indicazioni ?? "").trim();
    if (!descrizione && luogo.reference_urls.length === 0) {
      return NextResponse.json({ ok: false, error: "Descrivi il luogo: com'è, i materiali, la luce, cosa c'è intorno" }, { status: 400 });
    }
    const stile = await stileEffettivo(body.stile, BRAND);
    const formato = ["9:16", "1:1", "16:9"].includes(body.formato ?? "") ? body.formato! : "9:16";
    const refs = luogo.reference_urls.slice(0, 3);

    const r = await avviaImmagine({
      prompt: promptImmagine({
        stile: stile.immagine,
        scena: [
          `Empty establishing plate of a recurring location, «${luogo.name}» — NO people, no characters, no hands, no faces anywhere` +
            (descrizione ? `: ${descrizione.slice(0, 500)}.` : "."),
          indicazioni ? `Adjustments requested on this take: ${indicazioni.slice(0, 300)}.` : null,
          "The composition leaves clean, uncluttered space where characters will act later. Coherent light, believable materials. No text anywhere.",
        ].filter(Boolean).join("\n"),
        camera: stile.camera,
        riferimenti: refs.length
          ? etichettaRiferimenti(refs.map(() => ({ url: "", cosa: "a reference photo of this exact location — keep the same room, layout, materials and light" })))
          : null,
        fisicita: stile.fisicita,
      }),
      aspectRatio: formato,
      riferimenti: refs,
      projectId: body.progetto_id ?? null,
      stile: stile.id,
      op: opProva(luogo.id),
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  // ── Scegliere una prova: diventa riferimento bloccato del luogo ──────────
  if (body.azione === "scegli") {
    const url = (body.url ?? "").trim();
    if (!url.startsWith("http")) return NextResponse.json({ ok: false, error: "url non valido" }, { status: 400 });
    const refs = [...new Set([...luogo.reference_urls, url])].slice(-4);
    const { error } = await supabase.from("studio_luoghi")
      .update({ reference_urls: refs, updated_at: new Date().toISOString() }).eq("id", luogo.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, riferimenti: refs.length });
  }

  if (body.azione === "rimuovi_riferimento") {
    const refs = luogo.reference_urls.filter((u) => u !== body.url);
    const { error } = await supabase.from("studio_luoghi")
      .update({ reference_urls: refs, updated_at: new Date().toISOString() }).eq("id", luogo.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, riferimenti: refs.length });
  }

  return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
}
