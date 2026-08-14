import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;


const SYSTEM_PROMPT =
  "Sei l'analista dati di Jarvis, il tracker P&L del brand ONYX (DTC italiano, pagamenti carta + contrassegno/COD). " +
  "Rispondi SOLO usando i dati forniti, in italiano, conciso e concreto. " +
  "Ricorda: il fatturato COD si riconosce solo alla consegna. " +
  "Se un dato non è disponibile, dillo chiaramente.";

// Contesto dati compatto passato al modello: mese per mese, ultimi 30 giorni,
// stati COD, tasso di incasso, copertura WiDrop.
async function buildContext(BRAND: string): Promise<string> {
  const supabase = getServerSupabase();
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const sinceIso = since.toISOString().slice(0, 10);

  const [monthlyRes, dailyRes, statusRes, collectionRes, refsRes, mapRes] = await Promise.all([
    supabase.from("v_monthly_pnl").select("*").eq("brand", BRAND).order("month", { ascending: false }),
    supabase
      .from("v_daily_pnl")
      .select("*")
      .eq("brand", BRAND)
      .gte("date", sinceIso)
      .order("date", { ascending: true }),
    supabase.from("orders").select("cod_status").eq("brand", BRAND).eq("channel", "cod"),
    supabase.from("v_cod_collection_rate").select("*").eq("brand", BRAND).maybeSingle(),
    supabase.from("widrop_events").select("order_ref").not("order_ref", "is", null).limit(3000),
    supabase.from("widrop_order_map").select("widrop_id").eq("brand", BRAND).limit(3000),
  ]);

  const codCounts: Record<string, number> = {};
  for (const r of (statusRes.data as { cod_status: string | null }[] | null) ?? []) {
    const key = r.cod_status ?? "null";
    codCounts[key] = (codCounts[key] ?? 0) + 1;
  }

  const refs = new Set(((refsRes.data as { order_ref: string }[] | null) ?? []).map((r) => r.order_ref));
  const mapped = new Set(((mapRes.data as { widrop_id: string }[] | null) ?? []).map((r) => r.widrop_id));
  const widropUnmatched = [...refs].filter((r) => !mapped.has(r)).length;

  const context = {
    monthly_pnl: monthlyRes.data ?? [],
    daily_pnl_last_30d: dailyRes.data ?? [],
    cod_status_counts: codCounts,
    cod_collection_rate: collectionRes.data ?? null,
    widrop_orders_unmatched: widropUnmatched,
  };
  return JSON.stringify(context);
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { message?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }

  const message = (body.message ?? "").trim();
  if (!message || message.length > 2000) {
    return NextResponse.json(
      { ok: false, error: "Messaggio vuoto o troppo lungo (max 2000 caratteri)" },
      { status: 400 }
    );
  }

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" },
      { status: 400 }
    );
  }

  const context = await buildContext(BRAND);

  let json: {
    error?: { message?: string };
    content?: { text?: string }[];
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: config.model || "claude-sonnet-5",
        max_tokens: 1000,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: "DATI:\n" + context + "\n\nDOMANDA: " + message }],
      }),
    });
    json = await res.json();
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 502 }
    );
  }

  if (json.error) {
    return NextResponse.json(
      { ok: false, error: json.error.message ?? "Errore API Claude" },
      { status: 502 }
    );
  }

  const reply = (json.content ?? [])
    .map((b) => (typeof b.text === "string" ? b.text : ""))
    .filter(Boolean)
    .join("\n")
    .trim();
  if (!reply) {
    return NextResponse.json(
      { ok: false, error: "Risposta vuota dal modello (solo blocchi non testuali): riprova" },
      { status: 502 }
    );
  }
  const tokens = json.usage
    ? (json.usage.input_tokens ?? 0) + (json.usage.output_tokens ?? 0)
    : null;

  const supabase = getServerSupabase();
  await supabase.from("chat_messages").insert([
    { role: "user", content: message },
    { role: "assistant", content: reply, tokens },
  ]);
  await supabase.from("ai_usage").insert({
    provider: "claude",
    action: "chat",
    model: config.model || "claude-sonnet-5",
    tokens,
  });

  return NextResponse.json({ ok: true, reply, tokens });
}
