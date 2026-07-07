import { NextResponse } from "next/server";
import { syncShopify, syncMeta } from "@/lib/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/sync — sincronizzazione on-demand (pulsante «Sincronizza»):
// scarica i nuovi ordini Shopify e la spesa Meta recente, in parallelo.
// Ogni connettore è indipendente: uno che fallisce/manca non blocca l'altro.
export async function POST() {
  const [shopify, meta] = await Promise.all([syncShopify(), syncMeta()]);
  const ok = shopify.ok && meta.ok;
  return NextResponse.json({ ok, shopify, meta }, { status: ok ? 200 : 207 });
}
