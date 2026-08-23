import { NextResponse } from "next/server";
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
 * ## Perché NON rifiuta senza CRON_SECRET, a differenza dell'erogazione
 *
 * L'erogazione REGALA valore: aperta, è un rubinetto nel senso sbagliato. Qui
 * non c'è niente da regalare e niente da leggere: la rotta non accetta input,
 * non restituisce dati di un tenant, e può solo far avanzare lavoro che un
 * utente autenticato ha già accodato e già autorizzato a spendere — con il
 * budget prenotato per generazione come sempre. Chi la chiama a vuoto ottiene
 * un giro idempotente su una coda vuota. Con `CRON_SECRET` configurato il
 * controllo si accende comunque: la rete di riserva non deve diventare la
 * porta di servizio il giorno in cui questa analisi invecchia.
 */

function autorizzato(req: Request): boolean {
  const atteso = process.env.CRON_SECRET ?? "";
  if (!atteso) return true; // niente da proteggere: vedi sopra
  const h = req.headers.get("authorization") ?? "";
  return h === `Bearer ${atteso}`;
}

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
