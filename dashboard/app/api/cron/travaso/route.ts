import { NextResponse } from "next/server";
import { sweepTravaso } from "@/lib/studio/travaso";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Lo sweep del travaso: la rete sotto la consegna.
 *
 * Il travaso normale avviene nel collettore, alla consegna di ogni file. Qui
 * passano il BACKFILL (il materiale generato prima che il travaso esistesse)
 * e i travasi falliti al primo colpo (timeout del collettore, storage
 * momentaneamente sordo). Idempotente per costruzione: il percorso nello
 * storage è l'hash dell'URL d'origine.
 *
 * Stessa politica del battito della coda, e per la stessa ragione: non
 * accetta input, non restituisce dati di un tenant, e può solo mettere al
 * sicuro materiale già pagato. Con CRON_SECRET configurato il controllo si
 * accende comunque.
 */

function autorizzato(req: Request): boolean {
  const atteso = process.env.CRON_SECRET ?? "";
  if (!atteso) return true;
  const h = req.headers.get("authorization") ?? "";
  return h === `Bearer ${atteso}`;
}

async function giro(req: Request) {
  if (!autorizzato(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const r = await sweepTravaso(12);
  return NextResponse.json({ ok: true, ...r });
}

export async function GET(req: Request) { return giro(req); }
export async function POST(req: Request) { return giro(req); }
