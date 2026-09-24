import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { getServerSupabase } from "@/lib/supabase";
import { trascrivi, sintetizzaVoce, elevenConfig } from "@/lib/studio/elevenlabs";
import { isolaVoce, effettoSonoro, cambiaVoce } from "@/lib/studio/elevenlabs-audio";
import { avviaLipSync, aggiornaJobInCorso } from "@/lib/studio/jobs";
import { risolviModello } from "@/lib/studio/models";
import { linguaBrand } from "@/lib/lingua-attiva";
import { MODELLO_LIPSYNC } from "@/lib/studio/modelli-input";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Gli strumenti singoli dello Studio: una funzione, un ingresso, un'uscita.
//
// Non è un secondo motore: ogni azione chiama la stessa funzione che usa il
// resto dello Studio (Scribe per trascrivere, ElevenLabs per la voce, il
// lip-sync di KIE per ridoppiare). Quello che aggiunge è la PORTA: si può
// trascrivere un'ad o ridoppiare una clip senza creare un progetto — e la
// spesa passa dal budget come sempre.

type Body = {
  azione?: "trascrivi" | "lipsync" | "stato" | "stima" | "isola" | "effetto" | "cambia_voce" | "recenti";
  url?: string; link?: string; video_url?: string; audio_url?: string; testo?: string; voce?: string; emozione?: string; job_id?: number;
  lingua?: string; parlanti?: boolean; num_parlanti?: number; eventi?: boolean;
  durata?: number; loop?: boolean; aderenza?: number; togli_rumore?: boolean; tipo?: string;
};

export async function POST(req: Request) {
  let body: Body;
  try { body = (await req.json()) as Body; } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  // ── Trascrivi: un video o un audio → testo e parole coi tempi ──────────
  if (body.azione === "trascrivi") {
    const url = String(body.url ?? body.link ?? "").trim();
    if (!url) return NextResponse.json({ ok: false, error: "Manca il file: carica un video o un audio, o incolla un link." }, { status: 400 });
    // Solo https: a Scribe si passa un indirizzo che va a leggersi da solo,
    // e un indirizzo qualunque non è un file.
    if (!/^https:\/\/[^\s]+$/i.test(url)) {
      return NextResponse.json({ ok: false, error: "Il link deve cominciare con https:// (YouTube, TikTok, o un file pubblico)." }, { status: 400 });
    }
    const nostro = /\.supabase\.co\/storage\//.test(url);
    const lingua = String(body.lingua ?? "").trim().toLowerCase();
    const tr = await trascrivi(url, {
      linkEsterno: !nostro,
      lingua: /^[a-z]{2,3}$/.test(lingua) ? lingua : null,
      parlanti: body.parlanti === true,
      numParlanti: Number(body.num_parlanti) || null,
      eventi: body.eventi === true,
    });
    if (!tr.ok) {
      const suggerimento = nostro ? "" : " Se il link non si apre senza login, scarica il video e caricalo come file.";
      return NextResponse.json({ ok: false, error: `Trascrizione non riuscita: ${tr.error}.${suggerimento}` }, { status: 400 });
    }
    return NextResponse.json({
      ok: true, testo: tr.testo ?? "", parole: tr.parole ?? [], eventi: tr.eventi ?? [],
      lingua: tr.lingua ?? null, lingua_probabilita: tr.linguaProbabilita ?? null, durata: tr.durata ?? null,
      caratteri: (tr.testo ?? "").length,
    });
  }

  // ── Isola la voce: via rumore, stanza e musica ─────────────────────────
  if (body.azione === "isola") {
    const url = String(body.url ?? "").trim();
    if (!url) return NextResponse.json({ ok: false, error: "Carica l'audio o il video da pulire." }, { status: 400 });
    const r = await isolaVoce(url);
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, url: r.url, asset_id: r.assetId });
  }

  // ── Effetto sonoro da una descrizione ──────────────────────────────────
  if (body.azione === "effetto") {
    const r = await effettoSonoro({
      testo: String(body.testo ?? ""),
      durata: body.durata != null && String(body.durata) !== "" ? Number(body.durata) : null,
      loop: body.loop === true,
      aderenza: body.aderenza != null && String(body.aderenza) !== "" ? Number(body.aderenza) : null,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, url: r.url, asset_id: r.assetId });
  }

  // ── Cambia voce: stessa recitazione, voce del brand ─────────────────────
  if (body.azione === "cambia_voce") {
    const url = String(body.url ?? "").trim();
    if (!url) return NextResponse.json({ ok: false, error: "Carica la registrazione da rifare con un'altra voce." }, { status: 400 });
    const r = await cambiaVoce({ fileUrl: url, voiceId: String(body.voce ?? "").trim() || null, togliRumore: body.togli_rumore === true });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, url: r.url, asset_id: r.assetId });
  }

  // ── Gli ultimi audio fatti con uno strumento: non si perdono ricaricando ─
  if (body.azione === "recenti") {
    const tipo = String(body.tipo ?? "").trim();
    let q = supabase.from("studio_assets").select("id, url, prompt, op, created_at")
      .eq("brand", BRAND).eq("kind", "audio").like("op", "strumento:%")
      .eq("archiviata", false)
      .order("id", { ascending: false }).limit(12);
    if (["isola", "effetto", "cambia_voce"].includes(tipo)) q = q.eq("op", `strumento:${tipo}`);
    const { data, error } = await q;
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, audio: data ?? [] });
  }

  // ── Quanto costa un lip-sync, prima di premere ─────────────────────────
  if (body.azione === "stima") {
    const m = await risolviModello({ kind: "video", richiesto: MODELLO_LIPSYNC });
    const eleven = !!(await elevenConfig().catch(() => null));
    return NextResponse.json({ ok: true, stima: m.ok ? m.modello.stima : null, modello: m.ok ? m.modello.model_id : null, elevenlabs: eleven });
  }

  // ── Lip-sync: una clip + una battuta (o un audio) → la clip ridoppiata ──
  if (body.azione === "lipsync") {
    const videoUrl = String(body.video_url ?? "").trim();
    if (!videoUrl) return NextResponse.json({ ok: false, error: "Carica la clip da ridoppiare." }, { status: 400 });
    let audioUrl = String(body.audio_url ?? "").trim();
    const testo = String(body.testo ?? "").trim();
    if (!audioUrl) {
      if (!testo) return NextResponse.json({ ok: false, error: "Scrivi la battuta, o carica un audio." }, { status: 400 });
      const sv = await sintetizzaVoce({
        testo, voiceId: String(body.voce ?? "").trim() || null, lingua: await linguaBrand(BRAND),
        emozione: String(body.emozione ?? "").trim() || null,
      });
      if (!sv.ok) return NextResponse.json({ ok: false, error: `La voce la fa ElevenLabs: ${sv.error}` }, { status: 400 });
      audioUrl = sv.url;
    }
    const r = await avviaLipSync({ videoUrl, audioUrl, stile: null });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, audio_url: audioUrl });
  }

  // ── Stato di un job avviato da qui ─────────────────────────────────────
  if (body.azione === "stato") {
    const id = Number(body.job_id);
    if (!id) return NextResponse.json({ ok: false, error: "job_id mancante" }, { status: 400 });
    await aggiornaJobInCorso(10).catch(() => null);
    const { data } = await supabase.from("studio_jobs").select("id, status, output, error, cost_actual, cost_estimate")
      .eq("id", id).eq("brand", BRAND).maybeSingle();
    const j = data as { id: number; status: string; output: { urls?: string[] } | null; error: string | null; cost_actual: number | null; cost_estimate: number | null } | null;
    if (!j) return NextResponse.json({ ok: false, error: "Job non trovato" }, { status: 404 });
    return NextResponse.json({ ok: true, status: j.status, url: j.output?.urls?.[0] ?? null, error: j.error, costo: j.cost_actual ?? j.cost_estimate ?? null });
  }

  return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
}
