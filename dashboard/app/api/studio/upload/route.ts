import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { trascrivi } from "@/lib/studio/elevenlabs";
import { brandAttivo } from "@/lib/brand";
import { firmaCaricamento, percorsoPrivato, urlPubblico } from "@/lib/archivio";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Il bucket è pubblico: quello che ci entra si scarica da chiunque abbia
// l'indirizzo. Quindi entrano solo immagini, video e audio — un `.html` o un
// `.svg` caricato qui sarebbe una pagina ospitata sul nostro storage.
const ESTENSIONI = new Set([
  "jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "avif",
  "mp4", "mov", "m4v", "webm", "mkv", "avi",
  "mp3", "wav", "m4a", "aac", "ogg", "oga", "opus", "flac", "weba",
]);

/** Un percorso è di questo brand solo se sta nella sua cartella di upload. */
const delBrand = (path: string | undefined, brand: string): path is string =>
  !!path && path.startsWith(`upload/${brand}/`) && !path.includes("..") && /^[\w./-]+$/.test(path);

// Upload verso lo Studio SENZA passare dal server: il browser chiede un URL
// firmato e carica dritto nell'archivio (Supabase Storage, o S3 su AWS). Le funzioni serverless hanno
// limiti di body di pochi MB, e un'ad di riferimento li supera sempre.
//
// Poi "registra": il file diventa un riferimento del progetto (con
// trascrizione Scribe automatica), un frame marcato, o una foto di avatar.
export async function POST(req: Request) {
  let body: {
    azione?: "firma" | "registra_video" | "registra_frame" | "registra_avatar" | "trascrivi" | "url_pubblico" | "registra_libreria";
    nome?: string; content_type?: string;
    progetto_id?: number; avatar_id?: number; path?: string; t?: number;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (body.azione === "firma") {
    let est = (body.nome ?? "file").split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    // Un file senza estensione (incollato, registrato) la prende dal tipo
    // dichiarato — ma solo se è un'immagine, un video o un audio.
    const daTipo = /^(?:image|video|audio)\/([a-z0-9]+)/i.exec(body.content_type ?? "")?.[1]?.toLowerCase();
    if (!ESTENSIONI.has(est) && daTipo) est = daTipo === "jpeg" ? "jpg" : daTipo === "quicktime" ? "mov" : daTipo === "mpeg" ? "mp3" : daTipo;
    if (!ESTENSIONI.has(est)) {
      return NextResponse.json({ ok: false, error: "Si caricano solo immagini, video e audio." }, { status: 400 });
    }
    // Il path porta il BRAND della sessione: gli upload di un tenant stanno
    // nella sua cartella — l'attribuzione e la pulizia per-tenant diventano
    // un prefisso, non una caccia. I path vecchi senza brand restano validi.
    // Il nome non si indovina: il bucket è leggibile da un indirizzo, e un
    // indirizzo che si conta è un file di un cliente aperto a un altro.
    const path = percorsoPrivato("upload", await brandAttivo(), est);
    // L'indirizzo firmato viene dall'archivio che scrive adesso (Supabase o
    // S3): per il browser è lo stesso PUT col file.
    const firma = await firmaCaricamento(path);
    if (!firma.ok) return NextResponse.json({ ok: false, error: firma.error }, { status: 500 });
    return NextResponse.json({ ok: true, url: firma.url, path });
  }

  const publicUrl = (path: string) => urlPubblico(path);

  // L'URL pubblico di un file appena caricato: serve ai riferimenti di scena,
  // che salvano l'URL sulla scena invece di registrare un asset.
  // Da qui in poi ogni azione lavora su un file già caricato: il percorso deve
  // essere nella cartella del brand della sessione, non uno qualunque del
  // bucket (quelli di un altro cliente compresi).
  const BRAND_SESSIONE = await brandAttivo();
  if (body.path !== undefined && !delBrand(body.path, BRAND_SESSIONE)) {
    return NextResponse.json({ ok: false, error: "percorso non valido" }, { status: 400 });
  }

  if (body.azione === "url_pubblico") {
    if (!body.path) return NextResponse.json({ ok: false, error: "path mancante" }, { status: 400 });
    return NextResponse.json({ ok: true, url: publicUrl(body.path) });
  }

  if (body.azione === "registra_video") {
    if (!body.progetto_id || !body.path) return NextResponse.json({ ok: false, error: "progetto_id e path obbligatori" }, { status: 400 });
    const url = publicUrl(body.path);
    const up = await supabase.from("studio_projects")
      .update({ reference_video_url: url, updated_at: new Date().toISOString() })
      .eq("id", body.progetto_id).eq("brand", (await brandAttivo()));
    if (up.error) return NextResponse.json({ ok: false, error: up.error.message }, { status: 500 });

    // Trascrizione subito, con l'esito vero: se Scribe non risponde il video
    // resta e il transcript si può incollare a mano o riprovare.
    const tr = await trascrivi(url);
    let salvatoTranscript = true;
    let erroreSalvataggioTranscript: string | null = null;
    if (tr.ok && tr.testo) {
      const BRAND = await brandAttivo();
      // Anche i tempi parola per parola: sono quelli che legano ogni frame
      // marcato al pezzo di copy del suo lasso. Un nuovo video azzera la
      // traduzione: apparteneva al transcript vecchio.
      const upd = await supabase.from("studio_projects")
        .update({ reference_transcript: tr.testo, reference_words: tr.parole ?? null, reference_translation: null })
        .eq("id", body.progetto_id).eq("brand", BRAND);
      if (upd.error) {
        salvatoTranscript = false;
        erroreSalvataggioTranscript = upd.error.message;
      } else {
        // Rilettura: Scribe è già stato pagato, quindi `salvato:false` deve
        // riflettere il DB vero, non la sola assenza di eccezioni.
        const back = await supabase.from("studio_projects").select("reference_transcript").eq("id", body.progetto_id).eq("brand", BRAND).maybeSingle();
        salvatoTranscript = (back.data as { reference_transcript: string | null } | null)?.reference_transcript === tr.testo;
        if (!salvatoTranscript) erroreSalvataggioTranscript = "la rilettura non conferma il transcript salvato";
      }
    }
    return NextResponse.json({
      ok: true, url, trascritto: tr.ok, transcript: tr.testo ?? null,
      errore_trascrizione: tr.ok ? null : tr.error,
      salvato: salvatoTranscript,
      ...(erroreSalvataggioTranscript ? { errore_salvataggio_transcript: `Trascrizione già pagata, ma non salvata sul progetto: ${erroreSalvataggioTranscript}` } : {}),
    });
  }

  if (body.azione === "trascrivi") {
    if (!body.progetto_id) return NextResponse.json({ ok: false, error: "progetto_id obbligatorio" }, { status: 400 });
    const pr = await supabase.from("studio_projects").select("reference_video_url").eq("id", body.progetto_id).eq("brand", (await brandAttivo())).maybeSingle();
    const url = (pr.data as { reference_video_url: string | null } | null)?.reference_video_url;
    if (!url) return NextResponse.json({ ok: false, error: "Nessun video di riferimento caricato" }, { status: 400 });
    const tr = await trascrivi(url);
    if (!tr.ok) return NextResponse.json({ ok: false, error: tr.error }, { status: 400 });
    const BRAND = await brandAttivo();
    const upd = await supabase.from("studio_projects")
      .update({ reference_transcript: tr.testo ?? "", reference_words: tr.parole ?? null, reference_translation: null })
      .eq("id", body.progetto_id).eq("brand", BRAND);
    let salvato = !upd.error;
    let motivo: string | null = upd.error?.message ?? null;
    if (salvato) {
      // Rilettura: Scribe è già stato pagato, quindi `ok:true` deve
      // riflettere il DB vero, non la sola assenza di eccezioni.
      const back = await supabase.from("studio_projects").select("reference_transcript").eq("id", body.progetto_id).eq("brand", BRAND).maybeSingle();
      salvato = (back.data as { reference_transcript: string | null } | null)?.reference_transcript === (tr.testo ?? "");
      if (!salvato) motivo = "la rilettura non conferma il transcript salvato";
    }
    if (!salvato) {
      return NextResponse.json({
        ok: false, error: `Trascrizione fatta (già pagata) ma non salvata sul progetto: ${motivo}`,
        transcript: tr.testo ?? null, salvato: false,
      }, { status: 500 });
    }
    return NextResponse.json({ ok: true, transcript: tr.testo, salvato: true });
  }

  // Un'immagine dal computer entra in libreria come asset a se': senza
  // progetto, senza scena. Serve a due cose vere — fare da riferimento per le
  // statiche in blocco, e portare dentro materiale girato fuori. `source:
  // "upload"` la distingue dal generato: non ha prompt, non ha job, e non deve
  // fingerli.
  if (body.azione === "registra_libreria") {
    if (!body.path) return NextResponse.json({ ok: false, error: "path mancante" }, { status: 400 });
    const url = publicUrl(body.path);
    const { data, error } = await supabase.from("studio_assets").insert({
      brand: (await brandAttivo()), project_id: null, scene_id: null,
      kind: "image", url, source: "upload", prompt: null,
      meta: { origine: "caricata dal computer" },
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id, url });
  }

  if (body.azione === "registra_frame") {
    if (!body.progetto_id || !body.path) return NextResponse.json({ ok: false, error: "progetto_id e path obbligatori" }, { status: 400 });
    // Il progetto dev'essere del brand: un frame agganciato al progetto di un
    // altro cliente non si vedrebbe da nessuna parte, ma resterebbe scritto.
    const pr = await supabase.from("studio_projects").select("id").eq("id", body.progetto_id).eq("brand", BRAND_SESSIONE).maybeSingle();
    if (!pr.data) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
    const url = publicUrl(body.path);
    const { data, error } = await supabase.from("studio_assets").insert({
      brand: (await brandAttivo()), project_id: body.progetto_id, kind: "frame", url,
      source: "reference", prompt: null, meta: { t: body.t ?? null },
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id, url });
  }

  if (body.azione === "registra_avatar") {
    if (!body.avatar_id || !body.path) return NextResponse.json({ ok: false, error: "avatar_id e path obbligatori" }, { status: 400 });
    const url = publicUrl(body.path);
    const av = await supabase.from("studio_avatars").select("reference_urls").eq("id", body.avatar_id).eq("brand", (await brandAttivo())).maybeSingle();
    if (!av.data) return NextResponse.json({ ok: false, error: "Avatar inesistente" }, { status: 404 });
    const refs = [...(((av.data as { reference_urls: string[] }).reference_urls) ?? []), url].slice(0, 6);
    const up = await supabase.from("studio_avatars").update({ reference_urls: refs, updated_at: new Date().toISOString() }).eq("id", body.avatar_id).eq("brand", (await brandAttivo()));
    if (up.error) return NextResponse.json({ ok: false, error: up.error.message }, { status: 500 });
    return NextResponse.json({ ok: true, url, riferimenti: refs.length });
  }

  return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
}
