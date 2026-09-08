import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { scegliImpostazioni, type Scelte } from "@/lib/studio/autopilota";
import { pianoVoiceover, promptScenaVoce } from "@/lib/studio/voiceover";
import { pianoAutority } from "@/lib/studio/autority";
import { creaSceneAutority } from "@/lib/studio/autority-scene";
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
  let body: { azione?: string; copy?: string; scelte?: Partial<Scelte>; lingua?: string; progetto_id?: number };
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
  const datiProgetto = {
    name: (s.nome ?? "Ad").slice(0, 120),
    style: s.stile ?? null, aspect_ratio: formato,
    avatar_id: avatar?.id ?? null,
    ...(body.lingua ? { lingua: body.lingua } : {}),
  };

  // Una bozza salvata durante la lettura è già un progetto: si riusa la
  // riga invece di lasciarne una vuota abbandonata sotto «Le tue ads».
  // `bozza`/`bozza_percorso` si azzerano qui: da qui in poi non è più un
  // percorso a metà, è un'ad che sta nascendo.
  let pid: number;
  if (body.progetto_id) {
    const upd = await supabase.from("studio_projects")
      .update({ ...datiProgetto, bozza: null, bozza_percorso: null })
      .eq("id", Number(body.progetto_id)).eq("brand", BRAND).select("id").maybeSingle();
    if (upd.error || !upd.data) {
      return NextResponse.json({ ok: false, error: upd.error?.message ?? "La bozza non esiste più." }, { status: 404 });
    }
    pid = (upd.data as { id: number }).id;
  } else {
    const p = await supabase.from("studio_projects")
      .insert({ brand: BRAND, status: "draft", ...datiProgetto }).select("id").single();
    if (p.error) return NextResponse.json({ ok: false, error: p.error.message }, { status: 500 });
    pid = (p.data as { id: number }).id;
  }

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
    // La voce è UNA per l'ad intera, e le clip non hanno audio proprio: sul
    // progetto questo si dichiara con `muto`. L'errore si guarda invece di
    // ignorarlo — stessa regola di /api/studio/voiceover: un progetto rimasto
    // col modo audio sbagliato genera clip parlate sotto una voce fuori
    // campo, il difetto esatto che questo formato esiste per evitare.
    const { error: eAudio } = await supabase.from("studio_projects")
      .update({ audio_modo: "muto" }).eq("id", pid).eq("brand", BRAND);
    if (eAudio) {
      return NextResponse.json({
        ok: false, progetto_id: pid,
        error: `Scene create, ma il progetto non è passato a voce fuori campo: ${eAudio.message}. Mettilo a mano dalla Direzione prima di generare.`,
      }, { status: 500 });
    }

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

  // Le madri (il parlato) e i figli (le prove): stessa funzione condivisa
  // col percorso guidato. Qui non c'è ancora un fotogramma — lo prende la
  // prova pilota — quindi `frame` resta al suo default `null`.
  const scene = await creaSceneAutority({ brand: BRAND, progettoId: pid, piano, avatarId: avatar?.id ?? null });
  if (!scene.ok) return NextResponse.json({ ok: false, error: scene.error, progetto_id: pid }, { status: 500 });

  // Il mondo visivo degli inserti, se scelto: stessa regola del percorso guidato.
  if (s.stile_broll) {
    await supabase.from("studio_projects").update({ stile_broll: s.stile_broll }).eq("id", pid).eq("brand", BRAND);
  }

  const regie = await scriviRegie(pid, await idsScene(pid, BRAND));
  return NextResponse.json({
    ok: true, progetto_id: pid, framework, scene: scene.madri, inserti: scene.figli,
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
