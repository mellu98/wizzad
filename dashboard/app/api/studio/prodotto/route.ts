import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { shotById, varianteById, FEDELE } from "@/lib/studio/prodotto";
import { avviaImmagine } from "@/lib/studio/jobs";
import { brandAttivo } from "@/lib/brand";
import { urlPubblico, rimuovi } from "@/lib/archivio";

export const dynamic = "force-dynamic";

// Le foto reali del prodotto. L'upload passa da /api/studio/upload (firma):
// qui si registra il file caricato sotto il suo shot, si annota, si elimina.

type Riga = { id: number; shot_id: string; url: string; note: string | null; created_at: string };

export async function GET() {
  const supabase = getServerSupabase();
  const { data, error } = await supabase.from("product_shots")
    .select("id, shot_id, url, note, created_at")
    .eq("brand", (await brandAttivo())).order("id", { ascending: false });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, foto: (data as Riga[]) ?? [] });
}

export async function POST(req: Request) {
  let body: { azione?: "registra" | "elimina" | "nota" | "variante" | "aggancia"; shot_id?: string; path?: string; id?: number; nota?: string; come?: string; job_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (body.azione === "registra") {
    const shot = shotById(body.shot_id ?? "");
    if (!shot) return NextResponse.json({ ok: false, error: "shot_id non valido" }, { status: 400 });
    if (!body.path) return NextResponse.json({ ok: false, error: "path mancante" }, { status: 400 });
    // Il percorso arriva dal browser: vale solo nella cartella di upload del
    // brand, come in `/api/studio/upload`.
    if (!body.path.startsWith(`upload/${await brandAttivo()}/`) || body.path.includes("..")) {
      return NextResponse.json({ ok: false, error: "percorso non valido" }, { status: 400 });
    }
    const url = urlPubblico(body.path);
    const { data, error } = await supabase.from("product_shots")
      .insert({ brand: (await brandAttivo()), shot_id: shot.id, url })
      .select("id, shot_id, url").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    // Rilettura: la foto è registrata solo se si rilegge dal database.
    const check = await supabase.from("product_shots").select("id").eq("id", (data as { id: number }).id).maybeSingle();
    return NextResponse.json({ ok: true, foto: data, verified: !!check.data });
  }

  if (body.azione === "elimina") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const sel = await supabase.from("product_shots").select("url").eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    const url = (sel.data as { url: string } | null)?.url;
    await supabase.from("product_shots").delete().eq("id", body.id).eq("brand", (await brandAttivo()));
    // Il file si rimuove solo se sta nel nostro archivio (Supabase o S3):
    // `rimuovi` non tocca un URL che non è nostro.
    if (url) await rimuovi(url);
    return NextResponse.json({ ok: true });
  }

  // ── Varianti: da una foto vera, altre inquadrature ────────────────────
  //
  // Il prodotto resta quello: la foto di partenza va come RIFERIMENTO e il
  // prompt ordina di non ridisegnarlo. La spesa passa dal tetto giornaliero
  // come ogni generazione — una variante costa quanto un'immagine, e si
  // dichiara prima di partire.
  if (body.azione === "variante") {
    const v = varianteById(String(body.come ?? ""));
    if (!v || !body.id) return NextResponse.json({ ok: false, error: "id della foto e variante obbligatori" }, { status: 400 });
    const sel = await supabase.from("product_shots").select("id, shot_id, url")
      .eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    const src = sel.data as { id: number; shot_id: string; url: string } | null;
    if (!src) return NextResponse.json({ ok: false, error: "Foto inesistente" }, { status: 404 });

    const r = await avviaImmagine({
      prompt: `${FEDELE} ${v.prompt}`,
      aspectRatio: "1:1", riferimenti: [src.url],
      op: `prodotto-${v.id}`, stile: null,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, shot_id: src.shot_id });
  }

  // Il risultato di una variante diventa una foto dello shot: dichiarata come
  // generata, perché non è uno scatto — e la differenza conta quando quella
  // foto finisce nelle referenze d'identità.
  if (body.azione === "aggancia") {
    const shot = shotById(body.shot_id ?? "");
    if (!shot || !body.job_id) return NextResponse.json({ ok: false, error: "job_id e shot_id obbligatori" }, { status: 400 });
    const j = await supabase.from("studio_jobs").select("status, output, error")
      .eq("id", body.job_id).eq("brand", (await brandAttivo())).maybeSingle();
    const job = j.data as { status: string; output: { urls?: string[] } | null; error: string | null } | null;
    if (!job) return NextResponse.json({ ok: false, error: "Generazione inesistente" }, { status: 404 });
    if (job.status === "error") return NextResponse.json({ ok: false, error: job.error ?? "generazione fallita" }, { status: 400 });
    if (job.status !== "done") return NextResponse.json({ ok: true, pronta: false });
    const url = job.output?.urls?.[0];
    if (!url) return NextResponse.json({ ok: false, error: "la generazione non ha prodotto un'immagine" }, { status: 400 });

    const { data, error } = await supabase.from("product_shots")
      .insert({ brand: (await brandAttivo()), shot_id: shot.id, url, note: "variante generata" })
      .select("id, shot_id, url, note").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, pronta: true, foto: data });
  }

  if (body.azione === "nota") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    await supabase.from("product_shots").update({ note: (body.nota ?? "").trim() || null }).eq("id", body.id).eq("brand", (await brandAttivo()));
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "azione non valida (registra | elimina | nota | variante | aggancia)" }, { status: 400 });
}
