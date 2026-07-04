import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds, CONNECTORS } from "@/lib/integrations";

export const dynamic = "force-dynamic";

// POST { action: 'save', connector, secrets?, config? }
// POST { action: 'verify', connector }

export async function POST(req: Request) {
  let body: {
    action?: string;
    connector?: string;
    secrets?: Record<string, string>;
    config?: Record<string, string>;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON non valido" }, { status: 400 });
  }

  const { action, connector } = body;
  if (!connector || !CONNECTORS.some((c) => c.id === connector && c.managed)) {
    return NextResponse.json({ error: "Connettore non valido" }, { status: 400 });
  }

  const supabase = getServerSupabase();

  if (action === "save") {
    // merge non distruttivo: i campi secret vuoti NON sovrascrivono l'esistente
    const { data: existing } = await supabase
      .from("integration_settings")
      .select("secrets, config")
      .eq("connector", connector)
      .single();

    const secrets = { ...(existing?.secrets ?? {}) };
    for (const [k, v] of Object.entries(body.secrets ?? {})) {
      if (v && v.trim()) secrets[k] = v.trim();
    }
    const config = { ...(existing?.config ?? {}), ...(body.config ?? {}) };

    const { error } = await supabase
      .from("integration_settings")
      .update({ secrets, config, updated_at: new Date().toISOString() })
      .eq("connector", connector);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === "verify") {
    const result = await verify(connector);
    await supabase
      .from("integration_settings")
      .update({
        last_check_at: new Date().toISOString(),
        last_check_ok: result.ok,
        last_check_detail: result.detail,
      })
      .eq("connector", connector);
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "Azione sconosciuta" }, { status: 400 });
}

type VerifyResult = { ok: boolean; detail: string };

async function verify(connector: string): Promise<VerifyResult> {
  try {
    if (connector === "shopify") return await verifyShopify();
    if (connector === "meta") return await verifyMeta();
    if (connector === "widrop") return await verifyWidrop();
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
  return { ok: false, detail: "Connettore non supportato" };
}

async function verifyShopify(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("shopify");
  const domain = config.domain?.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const token = secrets.admin_token;
  if (!domain) return { ok: false, detail: "Store domain mancante" };
  if (!token) return { ok: false, detail: "Admin token mancante" };

  const res = await fetch(`https://${domain}/admin/api/2025-01/graphql.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": token,
    },
    body: JSON.stringify({ query: "{ shop { name } ordersCount { count } }" }),
  });
  if (res.status === 401 || res.status === 403) {
    return { ok: false, detail: `Token rifiutato (HTTP ${res.status})` };
  }
  if (!res.ok) return { ok: false, detail: `HTTP ${res.status}` };
  const json = await res.json();
  if (json.errors) {
    return { ok: false, detail: `GraphQL: ${JSON.stringify(json.errors).slice(0, 140)}` };
  }
  const name = json.data?.shop?.name ?? "?";
  return { ok: true, detail: `Connesso a "${name}"` };
}

async function verifyMeta(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("meta");
  const token = secrets.access_token;
  const account = config.account_id;
  if (!token) return { ok: false, detail: "Access token mancante" };

  const target = account
    ? `https://graph.facebook.com/v21.0/${account}?fields=name,account_status,currency`
    : `https://graph.facebook.com/v21.0/me?fields=name`;
  const res = await fetch(`${target}${target.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(token)}`);
  const json = await res.json();
  if (json.error) {
    return { ok: false, detail: `Meta: ${json.error.message?.slice(0, 140) ?? "errore"}` };
  }
  if (account) {
    const status = json.account_status === 1 ? "attivo" : `stato ${json.account_status}`;
    return { ok: true, detail: `Account "${json.name}" (${status})` };
  }
  return { ok: true, detail: `Token valido (${json.name ?? "ok"})` };
}

async function verifyWidrop(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("widrop");
  const key = secrets.api_key;
  const base = config.base_url?.replace(/\/+$/, "");
  if (!key) return { ok: false, detail: "API key mancante" };
  if (!base) {
    return {
      ok: false,
      detail: "Key salvata, ma manca il Base URL per testare la connessione",
    };
  }
  // Tentativo generico: GET base con Authorization. WiDrop è a webhook, quindi
  // qui verifichiamo solo che l'endpoint risponda con la key (non 401/403).
  const res = await fetch(base, {
    headers: { Authorization: `Bearer ${key}`, "X-Api-Key": key },
  });
  if (res.status === 401 || res.status === 403) {
    return { ok: false, detail: `Key rifiutata (HTTP ${res.status})` };
  }
  return { ok: true, detail: `Endpoint raggiungibile (HTTP ${res.status})` };
}
