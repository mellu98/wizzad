import { NextResponse } from "next/server";
import { syncMetaAds } from "@/lib/ads/meta-sync";
import { runAttribution } from "@/lib/trackem/attribute";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Aggiorna Meta (anagrafica + insights) e ricalcola l'attribuzione: i due
// pezzi vanno insieme, perché il CPA reale nasce dal loro incrocio.
export async function POST(req: Request) {
  let body: { days?: number } = {};
  try { body = await req.json(); } catch { body = {}; }
  const days = Math.min(Math.max(Number(body.days) || 7, 1), 90);

  const meta = await syncMetaAds(days);
  const attr = meta.ok ? await runAttribution({}) : null;

  return NextResponse.json({
    ok: meta.ok,
    meta,
    attribuzione: attr,
  }, { status: meta.ok ? 200 : 500 });
}
