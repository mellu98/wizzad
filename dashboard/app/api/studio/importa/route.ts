import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { importaCopione } from "@/lib/studio/importa-copione";
import { scriviRegie } from "@/lib/studio/regia-ai";
import { linguaProgetto } from "@/lib/lingua-attiva";

export const dynamic = "force-dynamic";
// Le regie sono una chiamata di testo con tutto il copione: costa millesimi
// ma non è istantanea, e morire a metà lascerebbe scene senza regia senza
// dire perché.
export const maxDuration = 120;

// Incolla un copione scritto fuori (timestamp, ON SCREEN, separatori) e
// diventa l'ad: scene con le durate VERE del copione, battute pulite,
// indicazioni visive che entrano nella regia scritta dall'AI. Il parsing è
// deterministico (lib/studio/importa-copione.ts, con le prove): «questa riga
// è un timestamp?» non ammette una risposta che cambia a ogni chiamata.
export async function POST(req: Request) {
  let body: { progetto_id?: number; testo?: string; sostituisci?: boolean };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  const testo = String(body.testo ?? "").trim();
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
  if (!testo) return NextResponse.json({ ok: false, error: "Incolla il copione: è vuoto." }, { status: 400 });

  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const pr = await supabase.from("studio_projects").select("id").eq("id", pid).eq("brand", BRAND).maybeSingle();
  if (!pr.data) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  const esito = importaCopione(testo, await linguaProgetto(pid, BRAND));
  if (esito.scene.length === 0) {
    return NextResponse.json({ ok: false, error: "Nessuna scena riconosciuta nel testo incollato.", avvisi: esito.avvisi }, { status: 400 });
  }

  // Le scene che ci sono già: l'import scrive il copione di un'ad, non lo
  // sovrascrive su materiale pagato. Con frame o clip in giro si rifiuta;
  // con solo testo serve la conferma esplicita (sostituisci).
  const { data: esistenti } = await supabase.from("studio_scenes")
    .select("id, speech, start_image_url, video_url").eq("project_id", pid).eq("brand", BRAND);
  const gia = (esistenti as { id: number; speech: string | null; start_image_url: string | null; video_url: string | null }[]) ?? [];
  if (gia.some((s) => s.start_image_url || s.video_url)) {
    return NextResponse.json({ ok: false, error: "Questo progetto ha già frame o clip: l'import riscriverebbe un'ad pagata. Crea un'ad nuova e incolla lì." }, { status: 400 });
  }
  if (gia.some((s) => (s.speech ?? "").trim()) && body.sostituisci !== true) {
    return NextResponse.json({ ok: false, serve_conferma: true, error: "Il progetto ha già un copione: confermando, viene sostituito da quello incollato." }, { status: 409 });
  }
  if (gia.length > 0) {
    await supabase.from("studio_scenes").delete().eq("project_id", pid).eq("brand", BRAND);
  }

  // Un batch, colonne uguali per tutte le righe (la regola PostgREST).
  const { data: nuove, error: eIns } = await supabase.from("studio_scenes").insert(esito.scene.map((s) => ({
    brand: BRAND, project_id: pid, idx: s.idx,
    beat: s.indicazione ? s.indicazione.slice(0, 120) : null,
    speech: s.speech || null,
    // Il motore regge 15s: la durata del copione resta la verità in scena,
    // ma qui si scrive già dentro il limite — l'avviso l'ha dichiarato.
    duration_s: Math.min(15, Math.max(2, s.durata)),
    shot: "libere",
    // Una scena con l'indicazione ON SCREEN è un B-ROLL: l'inserto si vede,
    // la battuta va in voce fuori campo — la clip nasce muta.
    audio_mode: s.indicazione ? "muta" : s.speech ? "auto" : "muta",
    // L'indicazione visiva entra nel prompt della clip come direttiva.
    direttive: s.indicazione,
    status: "draft",
  }))).select("id, idx");
  if (eIns) return NextResponse.json({ ok: false, error: eIns.message }, { status: 500 });
  const create = (nuove as { id: number; idx: number }[]) ?? [];

  // Le regie, subito: la battuta è del copywriter e non si tocca — quello
  // che manca è la traduzione visiva, e l'indicazione ON SCREEN è il brief.
  const perIdx = new Map(esito.scene.map((s) => [s.idx, s]));
  const regie = await scriviRegie(pid, create.map((n) => ({
    id: n.id,
    indicazione: perIdx.get(n.idx)?.indicazione ?? null,
  })));

  return NextResponse.json({
    ok: true,
    scene: create.length,
    durata_totale: esito.durataTotale,
    avvisi: esito.avvisi,
    regie: regie.ok ? { scritte: regie.scritte } : { errore: regie.error },
  });
}
