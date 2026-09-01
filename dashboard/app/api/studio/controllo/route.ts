import { NextResponse } from "next/server";
import { leggiControllo } from "@/lib/studio/controllo-lettura";

export const dynamic = "force-dynamic";

// Quanto è controllato il risultato di questo brand.
//
// Sola lettura, nessun modello chiamato: si può interrogare a ogni apertura di
// pagina senza spendere niente. Il brand arriva sempre da `brandAttivo()`,
// mai dal client.
export async function GET() {
  try {
    return NextResponse.json({ ok: true, quadro: await leggiControllo() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
