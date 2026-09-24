import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { sostituisciScene } from "@/lib/studio/sostituisci-scene";
import { importaCopione } from "@/lib/studio/importa-copione";
import { scriviRegie } from "@/lib/studio/regia-ai";
import { linguaProgetto } from "@/lib/lingua-attiva";
import { interpretaCopy, type ScenaInterpretata } from "@/lib/studio/copy-interprete";
import { completaProgetto } from "@/lib/studio/direzione";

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
  // Le scene vecchie NON si tolgono qui: si tolgono solo quando le nuove
  // sono scritte (`sostituisciScene`). Prima si cancellavano e poi si
  // chiamava l'AI — un timeout lasciava l'ad senza copione.

  // La lettura vera del copione: l'AI legge TUTTO ciò che c'è scritto —
  // «(mostra il bite in mano)», «tono stanco», «in cucina», «B-ROLL: la
  // confezione» — e lo traduce nelle impostazioni che la scena ha già. Il
  // parser di forma resta il fallback: senza Claude collegato si importa
  // comunque, con meno informazione ma senza bugie.
  const prog = await supabase.from("studio_projects")
    .select("angle, brief, style, avatar_id, host_avatar_id").eq("id", pid).eq("brand", BRAND).maybeSingle();
  const p = prog.data as { angle: string | null; brief: string | null; style: string | null; avatar_id: number | null; host_avatar_id: number | null } | null;
  let nomePersonaggio: string | null = null;
  if (p?.avatar_id) {
    const { data: av } = await supabase.from("studio_avatars").select("name").eq("id", p.avatar_id).eq("brand", BRAND).maybeSingle();
    nomePersonaggio = (av as { name: string } | null)?.name ?? null;
  }
  const letto = await interpretaCopy({
    testo, lingua: await linguaProgetto(pid, BRAND), progettoId: pid,
    contesto: {
      prodotto: p?.brief ?? p?.angle ?? null,
      personaggio: nomePersonaggio,
      stile: p?.style ?? null,
      dueVoci: !!p?.host_avatar_id,
    },
  });

  // Le righe da scrivere: quelle dell'AI quando ha letto, altrimenti quelle
  // del parser. Le colonne sono le stesse in entrambi i casi — un solo INSERT,
  // colonne uguali per tutte le righe (la regola PostgREST).
  const daAI = letto.ok && letto.scene.length > 0;
  // Un tipo solo per le due strade: le colonne sono le stesse, e dichiararlo
  // impedisce che una delle due ne perda una per strada (in un batch
  // PostgREST una colonna mancante diventa NULL, non il default).
  type Riga = {
    brand: string; project_id: number; idx: number;
    beat: string | null; speech: string | null; duration_s: number;
    shot: "prodotto" | "libere"; mood: string | null; audio_mode: string;
    direttive: string | null; avatar_id: number | null; status: string;
  };
  const righe: Riga[] = daAI
    ? letto.scene.map((s: ScenaInterpretata) => ({
      brand: BRAND, project_id: pid, idx: s.idx,
      beat: s.indicazione ? s.indicazione.slice(0, 120) : null,
      speech: s.speech || null,
      duration_s: s.durata,
      // Le mani dichiarate dal copione: senza, il modello ci mette qualcosa,
      // e quasi sempre è un prodotto che non è il nostro.
      shot: s.mani,
      mood: s.emozione,
      audio_mode: s.ripresa === "broll" ? "muta" : s.speech ? "auto" : "muta",
      // Nella direttiva finisce tutto il visto: inserto, luogo, aspetto —
      // è quello che la regia dovrà realizzare invece di inventare.
      direttive: [s.indicazione, s.luogo ? `Luogo: ${s.luogo}` : null, s.aspetto ? `Aspetto: ${s.aspetto}` : null]
        .filter(Boolean).join(" · ") || null,
      // Chi parla, quando il copione è a due voci e il progetto ha i due volti.
      ...(s.chi && p ? { avatar_id: (s.chi === "conduce" ? p.host_avatar_id : p.avatar_id) ?? null } : { avatar_id: null }),
      status: "draft",
    }))
    : esito.scene.map((s) => ({
      brand: BRAND, project_id: pid, idx: s.idx,
      beat: s.indicazione ? s.indicazione.slice(0, 120) : null,
      speech: s.speech || null,
      // Il motore regge 15s: la durata del copione resta la verità in scena,
      // ma qui si scrive già dentro il limite — l'avviso l'ha dichiarato.
      duration_s: Math.min(15, Math.max(2, s.durata)),
      shot: "libere",
      mood: null,
      // Una scena con l'indicazione ON SCREEN è un B-ROLL: l'inserto si vede,
      // la battuta va in voce fuori campo — la clip nasce muta.
      audio_mode: s.indicazione ? "muta" : s.speech ? "auto" : "muta",
      // L'indicazione visiva entra nel prompt della clip come direttiva.
      direttive: s.indicazione,
      avatar_id: null,
      status: "draft",
    }));

  const sost = await sostituisciScene(pid, BRAND, righe);
  if (!sost.ok) return NextResponse.json({ ok: false, error: sost.error }, { status: 500 });
  const create = sost.scene;

  // La direzione si completa da sola, subito: volto, luogo, mani e voce
  // scendono sulle scene appena nate. È il momento in cui servono — un'ad
  // importata con quindici scene senza volto è un'ad che si scopre
  // incoerente dopo aver pagato quindici clip.
  const dir = await completaProgetto(pid).catch(() => null);

  // Le regie, subito: la battuta è del copywriter e non si tocca — quello
  // che manca è la traduzione visiva, e l'indicazione ON SCREEN è il brief.
  const perIdx = new Map<number, { indicazione: string | null }>(
    (daAI ? letto.scene.map((s) => [s.idx, { indicazione: s.indicazione }] as [number, { indicazione: string | null }])
      : esito.scene.map((s) => [s.idx, { indicazione: s.indicazione }] as [number, { indicazione: string | null }])),
  );
  const regie = await scriviRegie(pid, create.map((n) => ({
    id: n.id,
    indicazione: perIdx.get(n.idx)?.indicazione ?? null,
  })));

  return NextResponse.json({
    ok: true,
    scene: create.length,
    // Come è stato letto: «ai» significa che mani, emozione, luogo e b-roll
    // vengono dal copione; «forma» che sono stati letti solo timestamp e
    // quadre etichettate. Dirlo cambia cosa ti aspetti di trovare in scena.
    lettura: daAI ? "ai" : "forma",
    durata_totale: daAI ? letto.scene.reduce((t, s) => t + s.durata, 0) : esito.durataTotale,
    avvisi: daAI ? [...letto.avvisi, ...esito.avvisi] : [...esito.avvisi, ...(letto.error ? [letto.error] : [])],
    regie: regie.ok ? { scritte: regie.scritte } : { errore: regie.error },
    direzione: dir ? { completate: dir.scritte, resta: dir.resta, bloccanti: dir.bloccanti } : null,
  });
}
