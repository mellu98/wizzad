import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { scriviRegie } from "@/lib/studio/regia-ai";
import { pianoVoiceover, promptScenaVoce, type ModoVoce } from "@/lib/studio/voiceover";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

// Il formato «voce fuori campo».
//
// Due azioni sole, perché il formato è semplice per costruzione: si guarda il
// piano (quante clip, quanto durano, quanto costa) e si creano le scene.
//
// La regola che governa tutto il resto: **le clip sono MUTE**. La voce è una,
// incisa dopo sul copione intero dalla tab Presentatore, e sopra ci vanno le
// clip. Una bocca che si muove su una voce fuori campo butta l'ad, quindi qui
// nessuna scena riceve un `speech`: il testo del racconto vive nelle
// direttive, che è dove serve — a scrivere la regia — e non nel campo che il
// lip-sync andrebbe a leggere.
export async function POST(req: Request) {
  let body: {
    azione?: string; progetto_id?: number;
    modo?: ModoVoce; testo?: string; lingua?: string;
    ogni_quante?: number; avatar_id?: number; luogo?: string;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const modo: ModoVoce = body.modo === "racconto" ? "racconto" : "broll";
  const piano = pianoVoiceover(String(body.testo ?? ""), {
    modo, lingua: body.lingua, ogniQuante: Number(body.ogni_quante) || 2,
  });

  // Guardare il piano non costa e non scrive: si può rifare quante volte si
  // vuole prima di premere, ed è il momento in cui il conto si dichiara.
  if (body.azione === "piano") {
    return NextResponse.json({ ok: true, ...piano });
  }

  if (body.azione !== "applica") {
    return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
  }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
  if (piano.scene.length === 0) {
    return NextResponse.json({ ok: false, error: "Il copione è vuoto: senza parole non c'è niente da cronometrare." }, { status: 400 });
  }

  const pr = await supabase.from("studio_projects")
    .select("id, avatar_id").eq("id", pid).eq("brand", BRAND).maybeSingle();
  if (!pr.data) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  // Materiale già pagato non si sovrascrive: si crea un'ad nuova.
  const { data: esistenti } = await supabase.from("studio_scenes")
    .select("id, start_image_url, video_url").eq("project_id", pid).eq("brand", BRAND);
  const gia = (esistenti as { start_image_url: string | null; video_url: string | null }[]) ?? [];
  if (gia.some((s) => s.start_image_url || s.video_url)) {
    return NextResponse.json({ ok: false, error: "Questa ad ha già frame o clip: crea un'ad nuova invece di sovrascrivere materiale pagato." }, { status: 409 });
  }
  if (gia.length > 0) await supabase.from("studio_scenes").delete().eq("project_id", pid).eq("brand", BRAND);

  const avatarId = Number(body.avatar_id) || (pr.data as { avatar_id: number | null }).avatar_id;

  const righe = piano.scene.map((s) => ({
    brand: BRAND, project_id: pid, idx: s.idx,
    beat: s.conVolto ? "Racconto" : "B-roll",
    // Niente `speech`: è il campo a cui si aggancia il lip-sync, e qui non
    // deve agganciarsi niente. Il testo del racconto guida la regia.
    speech: null,
    duration_s: s.durata,
    shot: "libere",
    audio_mode: "muta",
    // Il volto entra solo dove il piano lo prevede: allegare i riferimenti a
    // una clip senza persone ci mette dentro una persona.
    avatar_id: s.conVolto ? avatarId : null,
    direttive: promptScenaVoce({
      modo, conVolto: s.conVolto, cosaSiVede: s.testo, luogo: body.luogo ?? null,
    }),
    status: "draft",
  }));
  const { error } = await supabase.from("studio_scenes").insert(righe);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  // La voce è UNA per l'ad intera, e le clip non hanno audio proprio: sul
  // progetto questo si dichiara con `muto`.
  //
  // Attenzione al nome: nel catalogo dei formati lo stesso concetto si chiama
  // «voce_unica», ma quella è l'etichetta del formato — la COLONNA accetta
  // solo clone/reale/muto, e scriverci l'altra parola fa fallire l'update.
  // L'errore si guarda invece di ignorarlo: un progetto che resta col modo
  // audio sbagliato genera clip parlate sotto una voce fuori campo, ed è
  // esattamente il difetto che questo formato esiste per evitare.
  const { error: eAudio } = await supabase.from("studio_projects")
    // Solo il modo audio. La tentazione era lasciare un promemoria nel
    // `brief` del progetto — ma quel campo entra nei PROMPT («Prodotto: …»):
    // una nota operativa lì dentro diventerebbe la descrizione del prodotto
    // nelle generazioni dei b-roll. Il promemoria sta nella pagina, e
    // `audio_modo = muto` è già l'informazione che lo Storyboard legge.
    .update({ audio_modo: "muto", updated_at: new Date().toISOString() })
    .eq("id", pid).eq("brand", BRAND);
  if (eAudio) {
    return NextResponse.json({
      ok: false,
      error: `Scene create, ma il progetto non è passato a voce fuori campo: ${eAudio.message}. Mettilo a mano dalla Direzione prima di generare.`,
    }, { status: 500 });
  }

  const { data: tutte } = await supabase.from("studio_scenes")
    .select("id, direttive").eq("project_id", pid).eq("brand", BRAND).order("idx");
  const regie = await scriviRegie(pid, ((tutte as { id: number; direttive: string | null }[]) ?? [])
    .map((s) => ({ id: s.id, indicazione: s.direttive })));

  return NextResponse.json({
    ok: true, scene: righe.length, secondi: piano.secondi,
    con_volto: righe.filter((r) => r.avatar_id).length,
    regie: regie.ok ? { scritte: regie.scritte } : { errore: regie.error },
    avvisi: piano.avvisi,
  });
}
