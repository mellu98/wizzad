import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { scegliImpostazioni, type Scelte } from "@/lib/studio/autopilota";
import { pianoVoiceover, promptScenaVoce } from "@/lib/studio/voiceover";
import { pianoAutority } from "@/lib/studio/autority";
import { interpretaCopy } from "@/lib/studio/copy-interprete";
import { scriviRegie } from "@/lib/studio/regia-ai";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// «Metti solo il copy»: la strada corta, che resta la stessa strada.
//
// Non è un percorso parallelo con regole sue: legge il copy, decide le stesse
// cose che chiederebbe il percorso guidato, e poi usa gli stessi pezzi —
// `pianoVoiceover`, `pianoAutority`, `interpretaCopy`, `scriviRegie`. Un
// secondo modo di costruire un'ad sarebbe un secondo posto dove i bug si
// nascondono.
//
// Due azioni: `leggi` propone e non scrive niente (si può rifare quante volte
// si vuole), `crea` esegue.

type Avatar = { id: number; name: string; description: string | null; reference_urls: string[] | null };

async function avatarDelBrand(brand: string) {
  const { data } = await getServerSupabase().from("studio_avatars")
    .select("id, name, description, reference_urls")
    .eq("brand", brand).order("id", { ascending: false }).limit(50);
  return ((data as Avatar[]) ?? []).map((a) => ({
    id: a.id, name: a.name, description: a.description,
    conFoto: (a.reference_urls ?? []).length > 0,
    foto: a.reference_urls ?? [],
  }));
}

export async function POST(req: Request) {
  let body: { azione?: string; copy?: string; scelte?: Partial<Scelte>; lingua?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const copy = String(body.copy ?? "").trim();

  if (body.azione === "leggi") {
    const avatars = await avatarDelBrand(BRAND);
    const r = await scegliImpostazioni({ brand: BRAND, copy, avatars });
    if (!r.ok) return NextResponse.json(r, { status: 400 });
    // Il piano delle scene si calcola subito: è quello che dice quante clip
    // escono e quanto costeranno, e va visto PRIMA di creare qualcosa.
    const scene = r.scelte.framework === "autority"
      ? null
      : pianoVoiceover(copy, {
        modo: r.scelte.framework === "voiceover_racconto" ? "racconto" : "broll",
        lingua: body.lingua,
      });
    return NextResponse.json({
      ok: true, scelte: r.scelte, avvisi: r.avvisi,
      scene: scene?.scene.length ?? null,
      secondi: scene?.secondi ?? null,
      avvisiPiano: scene?.avvisi ?? [],
    });
  }

  if (body.azione !== "crea") {
    return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
  }

  // Le scelte arrivano dal client perché il CEO può averle CORRETTE: è tutto
  // il senso di mostrargliele. Ma si rivalidano qui — un id di avatar che non
  // esiste non deve poter entrare da una fetch scritta a mano.
  const s = (body.scelte ?? {}) as Partial<Scelte>;
  const avatars = await avatarDelBrand(BRAND);
  const avatar = avatars.find((a) => a.id === Number(s.avatar_id)) ?? null;
  const framework = s.framework ?? "voiceover_broll";
  if (framework !== "voiceover_broll" && !avatar?.conFoto) {
    return NextResponse.json({
      ok: false,
      error: "Questo formato mostra una persona: scegli un avatar che ha foto di riferimento.",
    }, { status: 400 });
  }
  const formato = ["9:16", "1:1", "16:9"].includes(String(s.formato)) ? String(s.formato) : "9:16";

  const p = await supabase.from("studio_projects").insert({
    brand: BRAND, name: (s.nome ?? "Ad").slice(0, 120),
    style: s.stile ?? null, aspect_ratio: formato, status: "draft",
    avatar_id: avatar?.id ?? null,
    ...(body.lingua ? { lingua: body.lingua } : {}),
  }).select("id").single();
  if (p.error) return NextResponse.json({ ok: false, error: p.error.message }, { status: 500 });
  const pid = (p.data as { id: number }).id;

  // ── Voce fuori campo ────────────────────────────────────────────────────
  if (framework !== "autority") {
    const modo = framework === "voiceover_racconto" ? "racconto" : "broll";
    const piano = pianoVoiceover(copy, { modo, lingua: body.lingua });
    if (piano.scene.length === 0) {
      return NextResponse.json({ ok: false, error: "Il copy non produce nessuna scena.", progetto_id: pid }, { status: 400 });
    }
    const righe = piano.scene.map((sc) => ({
      brand: BRAND, project_id: pid, idx: sc.idx,
      beat: sc.conVolto ? "Racconto" : "B-roll",
      speech: null, duration_s: sc.durata, shot: "libere", audio_mode: "muta",
      avatar_id: sc.conVolto ? avatar?.id ?? null : null,
      direttive: promptScenaVoce({ modo, conVolto: sc.conVolto, cosaSiVede: sc.testo, luogo: s.luogo ?? null }),
      status: "draft",
    }));
    const { error } = await supabase.from("studio_scenes").insert(righe);
    if (error) return NextResponse.json({ ok: false, error: error.message, progetto_id: pid }, { status: 500 });
    await supabase.from("studio_projects").update({ audio_modo: "muto" }).eq("id", pid).eq("brand", BRAND);

    const regie = await scriviRegie(pid, await idsScene(pid, BRAND));
    return NextResponse.json({
      ok: true, progetto_id: pid, framework, scene: righe.length, secondi: piano.secondi,
      regie: regie.ok ? { scritte: regie.scritte } : { errore: regie.error },
      avvisi: piano.avvisi,
    });
  }

  // ── Autority ────────────────────────────────────────────────────────────
  // Qui la posa NON si genera in automatico: è la prima immagine che si paga,
  // e il pilota esiste apposta per farla vedere. Le scene partono senza
  // fotogramma e lo prendono dalla prova.
  const letto = await interpretaCopy({ testo: copy, progettoId: pid });
  const battute = letto.ok
    ? letto.scene.filter((x) => x.speech).map((x) => ({ speech: x.speech!, durata: x.durata, prova: x.indicazione ?? null }))
    : [];
  if (battute.length === 0) {
    return NextResponse.json({
      ok: false, progetto_id: pid,
      error: letto.ok ? "Il copy non contiene battute da far dire a nessuno." : letto.error,
    }, { status: 400 });
  }
  const piano = pianoAutority(battute);

  const madri = piano.scene.map((sc, i) => ({
    brand: BRAND, project_id: pid, idx: i + 1, beat: "Parlato",
    speech: sc.speech, duration_s: sc.durata, shot: "libere", audio_mode: "auto",
    avatar_id: avatar?.id ?? null, status: "draft",
  }));
  const { data: create, error: e2 } = await supabase.from("studio_scenes").insert(madri).select("id, idx");
  if (e2) return NextResponse.json({ ok: false, error: e2.message, progetto_id: pid }, { status: 500 });

  const perIdx = new Map(((create as { id: number; idx: number }[]) ?? []).map((r) => [r.idx, r.id]));
  const figli = piano.scene.flatMap((sc, i) => sc.inserto ? [{
    brand: BRAND, project_id: pid, parent_scene_id: perIdx.get(i + 1)!, idx: i + 1,
    beat: "B-roll", speech: null,
    duration_s: Math.min(6, Math.max(3, Math.round(sc.durata / 2))),
    shot: "libere", audio_mode: "muta", avatar_id: null,
    direttive: sc.inserto, prompt: sc.inserto, status: "draft",
  }] : []);
  if (figli.length > 0) {
    // Stesso controllo, stessa ragione: un insert muto è il modo in cui una
    // funzione smette di esistere senza che nessuno se ne accorga.
    const { error: eF } = await supabase.from("studio_scenes").insert(figli);
    if (eF) {
      return NextResponse.json({
        ok: false, progetto_id: pid,
        error: `Il parlato è stato scritto, ma gli inserti no: ${eF.message}.`,
      }, { status: 500 });
    }
  }

  const regie = await scriviRegie(pid, await idsScene(pid, BRAND));
  return NextResponse.json({
    ok: true, progetto_id: pid, framework, scene: madri.length, inserti: figli.length,
    regie: regie.ok ? { scritte: regie.scritte } : { errore: regie.error },
    avvisi: piano.avvisi,
    lettura: letto.ok ? "ai" : "forma",
  });
}

/** Le scene appena scritte, nell'ordine: è ciò che serve alla regia. */
async function idsScene(pid: number, brand: string) {
  const { data } = await getServerSupabase().from("studio_scenes")
    .select("id, direttive").eq("project_id", pid).eq("brand", brand).order("idx");
  return ((data as { id: number; direttive: string | null }[]) ?? [])
    .map((x) => ({ id: x.id, indicazione: x.direttive }));
}
