import { NextResponse } from "next/server";
import { traduciProgetto } from "@/lib/studio/traduci";

export const dynamic = "force-dynamic";
// La transcreazione è UNA chiamata di testo con tutto il copione dentro:
// costa millesimi ma non è istantanea, e morire a metà lascerebbe il dubbio
// se il progetto tradotto esista o no.
export const maxDuration = 120;

// Porta un'ad in un'altra lingua tenendo le clip: la traduzione è
// transcreazione (Claude), il ridoppio è lip-sync sulla clip esistente.
// Tutta la sostanza sta in lib/studio/traduci.ts; qui solo input e risposta.
export async function POST(req: Request) {
  let body: { progetto_id?: number; lingua?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const esito = await traduciProgetto({ progettoId: pid, linguaTarget: String(body.lingua ?? "") });
  return NextResponse.json(esito, { status: esito.ok ? 200 : 400 });
}
