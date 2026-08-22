import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { accodaProgetto, annullaCodaProgetto, avanzaCoda, statoCodaProgetto } from "@/lib/studio/coda";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * La coda del progetto, vista da chi la usa.
 *
 * `accoda`  → «Genera tutto»: il piano si scrive sul server e da lì avanza da
 *             solo. La scheda si può chiudere: il callback del fornitore fa da
 *             metronomo, e ogni generazione che finisce tira la prossima.
 * `stato`   → quante in attesa, in volo, fallite (con l'errore vero). Chiamarlo
 *             SPINGE anche la coda: chi guarda contribuisce al motore.
 * `annulla` → ferma le voci non ancora partite. Quelle in volo arrivano
 *             comunque — sono già pagate, e un lavoro pagato si raccoglie.
 */

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { azione?: "accoda" | "stato" | "annulla"; progetto_id?: number; da?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  // Il progetto deve essere del brand della sessione: la coda è condivisa fra
  // i tenant per costruzione, e questo è il punto in cui il confine si chiude.
  const { data: prog } = await getServerSupabase().from("studio_projects")
    .select("id").eq("id", pid).eq("brand", BRAND).maybeSingle();
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  if (body.azione === "annulla") {
    const n = await annullaCodaProgetto(pid);
    return NextResponse.json({ ok: true, annullate: n });
  }

  if (body.azione === "accoda") {
    const r = await accodaProgetto(pid);
    if (!r.ok) return NextResponse.json(r, { status: 400 });
    // Il primo giro parte subito: chi preme deve vedere le prime generazioni
    // avviarsi, non aspettare che qualcos'altro spinga.
    const giro = await avanzaCoda(6);
    return NextResponse.json({ ...r, avviate_subito: giro.avviate });
  }

  // stato (default): rispondere E spingere. Il polling della pagina è uno dei
  // tre motori della coda, e farlo qui invece che in un worker separato è ciò
  // che tiene l'architettura dentro il serverless che c'è.
  const giro = await avanzaCoda(4);
  const stato = await statoCodaProgetto(pid, typeof body.da === "string" ? body.da : null);
  return NextResponse.json({ ok: true, ...stato, giro });
}
