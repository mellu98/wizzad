import { getServerSupabase } from "@/lib/supabase";
import { NextResponse } from "next/server";
import { creaRenderJob, statoRenderProgetto } from "@/lib/studio/render";
import { svegliaWorkerRender } from "@/lib/studio/render-sveglia";
import { haFunzione } from "@/lib/funzioni";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// «Monta il video»: l'autoediting che finisce in un MP4.
//
// `crea`  → accoda il render (un solo job aperto per progetto). È il gesto
//           dei piani con l'autoediting: chi monta a mano ha comunque
//           l'editor e il pacchetto Remotion — quelli non sono mai gated.
// `stato` → l'ultimo job del progetto: in attesa, preso da un worker, fatto
//           (col link all'MP4) o fallito con l'errore vero.

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { azione?: "crea" | "stato"; progetto_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  if (body.azione === "crea") {
    // Le ad nate in wizzad (colonna `wizzad`) si montano sempre: wizzad è uno
    // strumento interno e il montaggio fa parte del suo giro. Il gate dei
    // piani B e C resta per le ads del vecchio Studio.
    const pw = await getServerSupabase().from("studio_projects").select("wizzad").eq("id", pid).eq("brand", BRAND).maybeSingle();
    const eWizzad = !!(pw.data as { wizzad: unknown } | null)?.wizzad;
    if (!eWizzad && !(await haFunzione("autoediting", BRAND))) {
      return NextResponse.json({
        ok: false,
        error: "Il montaggio automatico in MP4 è dei piani B e C. Col tuo piano scarichi il pacchetto Remotion dalla tab Finale e il render lo fa il tuo computer.",
      }, { status: 403 });
    }
    const r = await creaRenderJob(pid);
    if (!r.ok) return NextResponse.json(r, { status: 400 });
    // Il worker si sveglia subito se l'app sa come chiamarlo; altrimenti
    // parte al giro a orario, e la risposta lo dichiara: «puoi chiudere la
    // pagina» vale solo se qualcuno prenderà davvero il job.
    const sveglia = await svegliaWorkerRender();
    return NextResponse.json({ ok: true, job: r.job, gia_in_coda: r.gia_in_coda, sveglia });
  }

  const job = await statoRenderProgetto(pid);
  return NextResponse.json({ ok: true, job });
}
