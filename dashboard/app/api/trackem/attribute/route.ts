import { NextResponse } from "next/server";
import { runAttribution } from "@/lib/trackem/attribute";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Rilancia l'attribuzione sugli ordini del periodo. Idempotente: si può
// chiamare dopo ogni sync ordini, o a mano dalla dashboard.
export async function POST(req: Request) {
  let body: { from?: string; to?: string; limit?: number } = {};
  try { body = await req.json(); } catch { body = {}; }
  const result = await runAttribution(body);
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
