import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cron-auth";
import { riconciliaTuttiIBrand } from "@/lib/studio/jobs";
import { avanzaCoda } from "@/lib/studio/coda";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Il battito di riserva della coda.
 *
 * I tre motori della coda sono momenti che accadono quando qualcuno — il
 * fornitore o un utente — si fa vivo: il callback di KIE, il polling della
 * pagina, la rotta `/api/studio/coda`. Se il callback si perde E la scheda è
 * chiusa, un batch resta fermo con le voci in attesa e nessuno che tira.
 * Questo cron è la rete sotto i tre motori: riconcilia i job in volo su tutti
 * i brand (chiude quelli consegnati, rende il budget di quelli scaduti) e poi
 * fa un giro di coda.
 *
 * Rifiuta senza `CRON_SECRET`, come gli altri cron (lib/cron-auth.ts): la
 * rete di riserva lavora per conto di tutti i brand, e una rotta così non si
 * lascia azionare a chiunque in rete.
 */

const autorizzato = cronAutorizzato;

async function giro(req: Request) {
  if (!autorizzato(req)) return NextResponse.json({ ok: false }, { status: 401 });
  // Prima si riconcilia, poi si avanza: un job consegnato e non ancora chiuso
  // occupa un posto in volo, e avanzare prima di chiuderlo lascerebbe il
  // posto occupato da un lavoro già finito.
  const ric = await riconciliaTuttiIBrand(60).catch(() => ({ aggiornati: 0, completati: 0, falliti: 0 }));
  const giro = await avanzaCoda(6).catch(() => null);
  return NextResponse.json({
    ok: true,
    riconciliati: ric.completati + ric.falliti,
    avviate: giro?.avviate ?? 0,
  });
}

export async function GET(req: Request) { return giro(req); }
export async function POST(req: Request) { return giro(req); }
