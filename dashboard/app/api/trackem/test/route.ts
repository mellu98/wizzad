import { NextResponse } from "next/server";
import { ingestEvent } from "@/lib/trackem/ingest";
import { forwardToMeta, markForwarded } from "@/lib/trackem/capi";
import type { TrackemPayload } from "@/lib/trackem/types";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Evento di prova: percorre la strada vera (scrittura + inoltro a Meta) e
// riporta l'esito reale di entrambi i passaggi. Serve a capire se il problema
// è la raccolta o la configurazione della CAPI, senza indovinare.
export async function POST() {
  const BRAND = await brandAttivo();
  const stamp = Date.now();
  const payload: TrackemPayload = {
    brand: BRAND,
    event_id: `test-${stamp}`,
    event_name: "view_content",
    session_id: `test-session-${stamp}`,
    visitor_id: "test-visitor",
    occurred_at: new Date().toISOString(),
    url: "https://jarvis.local/trackem/test",
    value: 0,
    currency: "EUR",
    props: { test: true },
    session: {
      landing_url: "https://jarvis.local/trackem/test",
      utm_source: "trackem-test",
      device: "desktop",
      started_at: new Date().toISOString(),
    },
  };

  const stored = await ingestEvent(payload, { userAgent: "Track'em self-test", country: "IT" });
  if (!stored.ok) {
    return NextResponse.json({ ok: false, step: "scrittura", error: stored.error }, { status: 500 });
  }

  const forwarded = await forwardToMeta(payload, { ip: null, userAgent: "Track'em self-test" });
  await markForwarded(BRAND, payload.event_id, forwarded);

  return NextResponse.json({
    ok: true,
    scrittura: "ok, evento salvato e riletto",
    meta: forwarded.ok
      ? `inoltrato (${forwarded.events_received ?? 1} evento ricevuto da Meta)`
      : forwarded.skipped
        ? `non inoltrato: ${forwarded.skipped}`
        : `errore Meta: ${forwarded.error}`,
    meta_ok: forwarded.ok,
    event_id: payload.event_id,
  });
}
