import { NextResponse } from "next/server";
import { soloSuperadmin } from "@/lib/auth";
import { tokenCallback } from "@/lib/studio/callback";

export const dynamic = "force-dynamic";

// Gli indirizzi delle MACCHINE: le rotte che non chiama una persona.
//
// Il token è derivato dal segreto di firma — non è una configurazione nuova —
// ma finora non lo mostrava nessuno: la riconciliazione e il worker di render
// esistevano e non erano azionabili senza ricavarsi l'HMAC a mano. Il posto
// giusto per leggerlo è un occhio da superadmin, una volta, per incollarlo
// nello scheduler o nel comando del worker.
//
// Il token nell'URL vale quanto una password: chi lo vede qui è già la
// persona che possiede il segreto da cui deriva.

export async function GET(req: Request) {
  const guardia = await soloSuperadmin();
  if (!guardia.ok) return NextResponse.json({ ok: false, error: guardia.motivo }, { status: 403 });

  const token = tokenCallback();
  if (!token) {
    return NextResponse.json({ ok: false, error: "Nessun segreto di firma configurato: senza, i token macchina non esistono." }, { status: 500 });
  }
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  const base = host ? `https://${host}` : "";
  return NextResponse.json({
    ok: true,
    collettore_kie: `${base}/api/studio/callback/kie/${token}`,
    riconciliazione: `${base}/api/studio/callback/riconcilia/${token}`,
    render_worker: `${base}/api/studio/callback/render/${token}`,
    comando_worker: `node scripts/render-worker.mjs ${base}/api/studio/callback/render/${token} --loop`,
  });
}
