import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { avviaImmagine } from "@/lib/studio/jobs";
import { capienzaFornitore } from "@/lib/studio/saldo";
import { risolviModello } from "@/lib/studio/models";
import { leggiBudget } from "@/lib/studio/budget";
import { stileEffettivo } from "@/lib/studio/stili-db";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// La generazione libera: un prompt, un motore, via.
//
// Le altre generazioni dello Studio passano tutte da una scena — portano stile,
// avatar, regia, battuta. Qui NO, ed è il punto: è il tavolo da disegno dove si
// prova un'idea partendo da zero, come sul playground di un provider, ma dentro
// il budget e dentro la libreria. Il prompt è tuo parola per parola: nessuno
// stile viene anteposto, nessun blocco viene aggiunto — un playground che
// riscrive quello che chiedi non è un playground.
//
// Quello che NON si perde rispetto a generare sul sito del provider:
//   - la spesa è PRENOTATA sul tetto giornaliero prima di partire;
//   - il risultato entra in libreria con prompt e modello, quindi si rifà;
//   - da lì si anima, si usa come riferimento, entra in un'ad.

const FORMATI = new Set(["9:16", "1:1", "16:9", "3:4", "4:3"]);

export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [feedRes, jobRes, budget] = await Promise.all([
    // Il feed: tutto ciò che è nato qui (op=freeform) e le clip animate da
    // quelle immagini — che stanno fuori progetto e fuori avatar per
    // costruzione, quindi non pescano nella libreria di nessun altro posto.
    supabase.from("studio_assets")
      .select("id, kind, url, prompt, model, op, parent_id, created_at, meta")
      .eq("brand", BRAND).is("project_id", null).is("avatar_id", null)
      .in("kind", ["image", "video"])
      .order("id", { ascending: false }).limit(80),
    supabase.from("studio_jobs")
      .select("id, kind, status, progress, error, cost_estimate, created_at, input")
      .eq("brand", BRAND).in("status", ["queued", "running"])
      .is("project_id", null).order("id", { ascending: false }).limit(20),
    leggiBudget(),
  ]);
  return NextResponse.json({
    ok: true,
    feed: feedRes.data ?? [],
    jobs: (jobRes.data ?? []).filter((j) => {
      const inp = (j as { input: { op?: string } | null }).input;
      return inp?.op === "freeform" || inp?.op === "anima";
    }),
    residuo: budget.residuo,
  });
}

export async function POST(req: Request) {
  let body: {
    prompt?: string; modello?: string | number | null;
    formato?: string; quante?: number; riferimenti?: string[];
    /** una skill di stile del catalogo (o del DB): il suo blocco APRE il prompt */
    stile?: string | null;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  let prompt = String(body.prompt ?? "").trim();
  if (!prompt) return NextResponse.json({ ok: false, error: "Scrivi cosa vuoi vedere: qui il prompt è tutto." }, { status: 400 });

  // La skill di stile è un OPT-IN, e la regola del freeform resta vera nei due
  // sensi: senza scelta il prompt parte nudo, parola per parola; con la scelta
  // il blocco dello stile APRE il prompt — in coda il modello lo tratterebbe
  // come una nota a margine (stessa regola ferma delle scene). Passa da
  // `stileEffettivo`, quindi le skill scrivibili del brand vincono sul
  // catalogo, come ovunque.
  if ((body.stile ?? "").toString().trim()) {
    const s = await stileEffettivo(String(body.stile), await brandAttivo());
    prompt = `${s.immagine}

${prompt}`;
  }
  const formato = FORMATI.has(String(body.formato)) ? String(body.formato) : "1:1";
  const quante = Math.min(Math.max(Number(body.quante) || 1, 1), 4);
  const riferimenti = (Array.isArray(body.riferimenti) ? body.riferimenti : [])
    .map(String).filter((u) => u.startsWith("http")).slice(0, 8);

  // La capienza del fornitore per l'INTERO lotto, detta prima: quattro
  // immagini contro un conto che ne copre due si scoprono qui, non alla terza.
  const m = await risolviModello({ kind: "image", richiesto: body.modello ?? null });
  const cap = await capienzaFornitore({
    kind: "image", model: m.ok ? m.modello.model_id : null, chieste: quante,
  });
  if (!cap.parte) return NextResponse.json({ ok: false, error: cap.avviso ?? "Il conto del fornitore è a secco." }, { status: 400 });

  const esiti: { ok: boolean; job_id?: number; stima?: number; error?: string }[] = [];
  for (let i = 0; i < quante; i++) {
    const r = await avviaImmagine({
      prompt, aspectRatio: formato, riferimenti,
      projectId: null, sceneId: null, avatarId: null,
      op: "freeform", modello: body.modello ?? null,
    });
    esiti.push(r.ok ? { ok: true, job_id: r.job_id, stima: r.stima } : { ok: false, error: r.error });
    // Un lotto da quattro non deve sbattere quattro volte sullo stesso muro:
    // al primo rifiuto ci si ferma e si dice dove si era arrivati.
    if (!r.ok) break;
  }

  const avviate = esiti.filter((e) => e.ok).length;
  const errore = esiti.find((e) => !e.ok)?.error ?? null;
  return NextResponse.json({
    ok: avviate > 0,
    avviate, chieste: quante,
    stima: esiti.reduce((t, e) => t + (e.stima ?? 0), 0),
    avviso: cap.avviso,
    error: avviate > 0 ? null : errore,
    errore_parziale: avviate > 0 ? errore : null,
  });
}
