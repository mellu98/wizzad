import { NextResponse } from "next/server";
import { syncMetaAds } from "@/lib/ads/meta-sync";
import { runAttribution } from "@/lib/trackem/attribute";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Sincronizzazione Meta per inserzione + riattribuzione, in un colpo: il CPA
// reale nasce dall'incrocio dei due, farne uno solo lascia i numeri a metà.
//
// Anche questa route mancava: il bottone «Aggiorna da Meta» esisteva, la
// logica in lib/ads/meta-sync.ts pure, ma non erano mai stati collegati — ed
// è il motivo per cui v_ads_window è sempre stata vuota.
export async function POST(req: Request) {
  let body: { days?: number };
  try { body = await req.json(); } catch { body = {}; }
  const giorni = Math.min(Math.max(Number(body.days) || 14, 1), 90);

  const meta = await syncMetaAds(giorni);
  if (!meta.ok) {
    // L'errore vero del provider, non un "fallito" generico.
    return NextResponse.json({ ok: false, meta }, { status: 502 });
  }

  // Meta ritocca i numeri per ~72h: reingerire e riattribuire è la norma,
  // ed entrambe le operazioni sono idempotenti su chiave naturale.
  const attribuzione = await runAttribution();

  return NextResponse.json({ ok: true, meta, attribuzione });
}
