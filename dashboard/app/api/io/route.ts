import { NextResponse } from "next/server";
import { utenteCorrente, accessoNonConfigurato } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Chi sono, per il browser.
//
// Restituisce l'identità e nient'altro: nessun token, nessuna chiave, nessun
// dato dell'account oltre a quello che l'interfaccia deve scrivere in alto a
// destra. Se non c'è sessione lo dice, invece di inventare un ospite.
export async function GET() {
  const utente = await utenteCorrente();
  return NextResponse.json({
    ok: true,
    utente: utente ? { email: utente.email, ruolo: utente.ruolo, brand: utente.brand } : null,
    ambienteAperto: accessoNonConfigurato(),
  });
}
