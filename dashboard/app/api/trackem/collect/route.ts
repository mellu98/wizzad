import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { ingestEvent, validate } from "@/lib/trackem/ingest";
import { forwardToMeta, markForwarded } from "@/lib/trackem/capi";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Collector pubblico: lo chiama il browser del negozio, quindi niente auth e
// CORS aperto. Non restituisce mai dati, accetta solo eventi.
//
// Le credenziali Meta restano server-side: il browser non sa nemmeno che
// esistono, manda l'evento a Jarvis e basta.

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip");
}

export async function POST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400, headers: CORS });
  }

  const parsed = validate(raw);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400, headers: CORS });
  }
  const payload = parsed.value;

  // ── L'ancoraggio allo store (multi-tenant) ─────────────────────────────
  // Il brand NON è una stringa di cui fidarsi: è il dominio che invia a
  // deciderlo. Se il dominio di origine è registrato su un account, l'evento
  // appartiene a QUEL brand, qualsiasi cosa dichiari il client. Se il brand
  // dichiarato ha domini registrati e l'origine non è fra quelli, l'evento
  // viene rifiutato. Lista vuota = nessun vincolo (single-tenant di oggi).
  const origine = (() => {
    const o = req.headers.get("origin") ?? req.headers.get("referer") ?? "";
    try { return o ? new URL(o).hostname.replace(/^www\./, "") : null; } catch { return null; }
  })();
  try {
    const supabase = getServerSupabase();
    if (origine) {
      const { data: perDominio } = await supabase.from("accounts")
        .select("brand").contains("allowed_domains", [origine]).maybeSingle();
      if (perDominio) {
        payload.brand = (perDominio as { brand: string }).brand;
      } else {
        const { data: acc } = await supabase.from("accounts")
          .select("allowed_domains").eq("brand", payload.brand ?? "onyx").maybeSingle();
        const domini = ((acc as { allowed_domains: string[] } | null)?.allowed_domains) ?? [];
        if (domini.length > 0) {
          return NextResponse.json(
            { ok: false, error: `dominio ${origine} non registrato per questo brand` },
            { status: 403, headers: CORS });
        }
      }
    }
  } catch { /* il vincolo non deve mai buttare giù la raccolta */ }

  const userAgent = req.headers.get("user-agent");
  const country = req.headers.get("x-vercel-ip-country");

  const stored = await ingestEvent(payload, { userAgent, country });
  if (!stored.ok) {
    return NextResponse.json({ ok: false, error: stored.error }, { status: 500, headers: CORS });
  }
  // Già visto: non lo rimando a Meta, altrimenti la deduplica la facciamo
  // fare a loro quando possiamo semplicemente non inviarlo.
  if (stored.duplicate) {
    return NextResponse.json({ ok: true, duplicate: true }, { headers: CORS });
  }

  // Inoltro server-side. Un errore qui non deve far fallire la raccolta:
  // l'evento è già salvato, l'esito dell'inoltro viene scritto sulla riga.
  const forwarded = await forwardToMeta(payload, { ip: clientIp(req), userAgent });
  await markForwarded(payload.brand ?? "onyx", payload.event_id, forwarded);

  return NextResponse.json(
    { ok: true, forwarded: forwarded.ok, skipped: forwarded.skipped ?? null },
    { headers: CORS }
  );
}
