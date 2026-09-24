import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cron-auth";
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
 * Rifiuta senza `CRON_SECRET`, come gli altri cron (lib/cron-auth.ts): ogni
 * giro scarica e ricarica file di tutti i brand, e non si lascia azionare a
 * chiunque in rete.
 */

const autorizzato = cronAutorizzato;

async function giro(req: Request) {
  if (!autorizzato(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const r = await sweepTravaso(12);
  return NextResponse.json({ ok: true, ...r });
}

export async function GET(req: Request) { return giro(req); }
export async function POST(req: Request) { return giro(req); }
