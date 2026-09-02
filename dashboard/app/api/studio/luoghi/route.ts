import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { avviaImmagine, aggiornaJobInCorso } from "@/lib/studio/jobs";
import { stileEffettivo } from "@/lib/studio/stili-db";
import { promptImmagine } from "@/lib/studio/prompting";
import { etichettaRiferimenti } from "@/lib/studio/formati";
import { brandAttivo } from "@/lib/brand";
import { ANGOLI, angoloById, presetById, promptAngolazione } from "@/lib/studio/luoghi-preset";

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
/** Le prove di UN'inquadratura del luogo: op distinto per angolo, cosi' ognuna ha la sua griglia. */
const opAngolo = (id: number, angolo: string) => `luogo_angolo_${id}_${angolo}`;

type Angolazione = { angolo: string; url: string; scelta_il: string };

export async function GET(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const url = new URL(req.url);
  const luogoId = Number(url.searchParams.get("luogo") ?? 0) || null;

  // Le prove appena finite devono comparire: il polling del popup passa da qui.
  if (luogoId) await aggiornaJobInCorso(10);

  const { data: luoghi, error } = await supabase.from("studio_luoghi")
    .select("id, name, description, reference_urls, avatar_id, angolazioni, preset")
    .eq("brand", BRAND).order("name");
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  if (!luogoId) return NextResponse.json({ ok: true, luoghi: luoghi ?? [] });

  // Le prove della tavola e quelle di ogni inquadratura: op diversi, griglie
  // diverse. I job in volo si contano su tutti insieme.
  const ops = [opProva(luogoId), ...ANGOLI.map((a) => opAngolo(luogoId, a.id))];
  const [proveRes, jobRes] = await Promise.all([
    supabase.from("studio_assets").select("id, url, created_at, op")
      .eq("brand", BRAND).in("op", ops).eq("kind", "image")
      .order("id", { ascending: false }).limit(80),
    supabase.from("studio_jobs").select("id, input")
      .eq("brand", BRAND).in("status", ["queued", "running"])
      .in("input->>op", ops),
  ]);
  const tutte = (proveRes.data ?? []) as { id: number; url: string; created_at: string; op: string }[];
  const angoliProve: Record<string, { id: number; url: string; created_at: string }[]> = {};
  for (const a of ANGOLI) angoliProve[a.id] = tutte.filter((x) => x.op === opAngolo(luogoId, a.id)).slice(0, 12);
  const inGen: Record<string, number> = { prova: 0 };
  for (const a of ANGOLI) inGen[a.id] = 0;
  for (const j of (jobRes.data ?? []) as { input: { op?: string } | null }[]) {
    const op = j.input?.op ?? "";
    if (op === opProva(luogoId)) inGen.prova++;
    for (const a of ANGOLI) if (op === opAngolo(luogoId, a.id)) inGen[a.id]++;
  }
  return NextResponse.json({
    ok: true, luoghi: luoghi ?? [],
    prove: tutte.filter((x) => x.op === opProva(luogoId)).slice(0, 24),
    angoli_prove: angoliProve,
    in_generazione: Object.values(inGen).reduce((s, n) => s + n, 0),
    in_generazione_per: inGen,
  });
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: {
    azione?: "crea" | "salva" | "elimina" | "genera_prova" | "scegli" | "rimuovi_riferimento"
      | "da_preset" | "duplica" | "genera_angolazione" | "angolazione_scegli" | "angolazione_rimuovi";
    id?: number; nome?: string; descrizione?: string; avatar_id?: number | null;
    stile?: string; indicazioni?: string; progetto_id?: number; url?: string; formato?: string;
    preset?: string; angolo?: string;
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

  // ── Da uno studio standard: la descrizione e' gia' scritta bene ────────
  // Il catalogo e' una base da ADATTARE: nasce col preset segnato, la
  // descrizione si cambia, le prove si generano nello stile del brand.
  if (body.azione === "da_preset") {
    const pr = presetById(String(body.preset ?? ""));
    if (!pr) return NextResponse.json({ ok: false, error: "Studio standard inesistente" }, { status: 400 });
    const nome = (body.nome ?? "").trim() || pr.nome;
    const { data, error } = await supabase.from("studio_luoghi").upsert({
      brand: BRAND, name: nome.slice(0, 80), description: pr.descrizione, preset: pr.id,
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
    .select("id, name, description, reference_urls, avatar_id, angolazioni, preset")
    .eq("id", body.id).eq("brand", BRAND).maybeSingle();
  const luogo = lu.data as {
    id: number; name: string; description: string | null; reference_urls: string[];
    avatar_id: number | null; angolazioni: Angolazione[] | null; preset: string | null;
  } | null;
  if (!luogo) return NextResponse.json({ ok: false, error: "Luogo inesistente" }, { status: 404 });

  // ── Duplica: la base resta, la copia si adatta ─────────────────────────
  // Stessa descrizione e stesso preset; riferimenti e inquadrature NO: sono
  // le immagini di QUELLA stanza, e la copia e' un'altra stanza da fare.
  if (body.azione === "duplica") {
    const nome = (body.nome ?? "").trim() || `${luogo.name} (copia)`;
    const { data, error } = await supabase.from("studio_luoghi").insert({
      brand: BRAND, name: nome.slice(0, 80), description: luogo.description,
      avatar_id: luogo.avatar_id, preset: luogo.preset,
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.code === "23505" ? `«${nome}» esiste gia'.` : error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  // ── Un'inquadratura del luogo: la stessa stanza, vuota, da QUELLA camera ─
  // Parte dal riferimento bloccato: senza, non c'e' una stanza da riprendere.
  if (body.azione === "genera_angolazione") {
    const ang = angoloById(String(body.angolo ?? ""));
    if (!ang) return NextResponse.json({ ok: false, error: "Inquadratura sconosciuta" }, { status: 400 });
    if (luogo.reference_urls.length === 0) {
      return NextResponse.json({ ok: false, error: "Prima blocca un riferimento del luogo: un'inquadratura e' quella stanza vista da un'altra camera, e senza la stanza non c'e' niente da riprendere." }, { status: 400 });
    }
    const formato = ["9:16", "1:1", "16:9"].includes(body.formato ?? "") ? body.formato! : "9:16";
    const refs = luogo.reference_urls.slice(0, 2);
    const r = await avviaImmagine({
      prompt: promptAngolazione({
        nome: luogo.name, descrizione: luogo.description, angolo: ang,
        indicazioni: body.indicazioni ?? null, formato,
      }),
      aspectRatio: formato,
      riferimenti: refs,
      riferimentiEtichettati: refs.map((u) => ({ url: u, ruolo: "luogo", etichetta: "the room: keep walls, furniture, materials and light identical" })),
      projectId: body.progetto_id ?? null,
      op: opAngolo(luogo.id, ang.id),
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  if (body.azione === "angolazione_scegli" || body.azione === "angolazione_rimuovi") {
    const ang = angoloById(String(body.angolo ?? ""));
    if (!ang) return NextResponse.json({ ok: false, error: "Inquadratura sconosciuta" }, { status: 400 });
    const altre = (luogo.angolazioni ?? []).filter((a) => a.angolo !== ang.id);
    let nuove: Angolazione[] = altre;
    if (body.azione === "angolazione_scegli") {
      const url = (body.url ?? "").trim();
      if (!url.startsWith("http")) return NextResponse.json({ ok: false, error: "url non valido" }, { status: 400 });
      nuove = [...altre, { angolo: ang.id, url, scelta_il: new Date().toISOString() }];
    }
    const { error } = await supabase.from("studio_luoghi")
      .update({ angolazioni: nuove, updated_at: new Date().toISOString() }).eq("id", luogo.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    // Rilettura: si verifica, non si da' per fatto.
    const { data: dopo } = await supabase.from("studio_luoghi").select("angolazioni").eq("id", luogo.id).eq("brand", BRAND).maybeSingle();
    return NextResponse.json({ ok: true, angolazioni: (dopo as { angolazioni: Angolazione[] } | null)?.angolazioni ?? [] });
  }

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
