import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds, CONNECTORS, SHOPIFY_SCOPES } from "@/lib/integrations";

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
    // Validazione Shopify: il campo Admin token non deve contenere un client secret
    if (connector === "shopify") {
      const t = body.secrets?.admin_token?.trim();
      if (t && t.startsWith("shpss_")) {
        return NextResponse.json(
          {
            error:
              "Questo è un Client Secret, non un Admin API token. Usa la modalità Client ID + Secret.",
          },
          { status: 400 }
        );
      }
    }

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
    if (connector === "claude") return await verifyClaude();
    if (connector === "kie") return await verifyKie();
    if (connector === "elevenlabs") return await verifyElevenLabs();
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
  return { ok: false, detail: "Connettore non supportato" };
}

function normalizeDomain(d?: string): string {
  return (d ?? "").replace(/^https?:\/\//, "").replace(/\/+$/, "").trim();
}

async function verifyShopify(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("shopify");
  const mode = config.mode === "oauth" ? "oauth" : "legacy";
  const domain = normalizeDomain(config.domain);
  const token = secrets.admin_token;

  // 1. store domain
  if (!domain) return { ok: false, detail: "Store domain mancante." };
  if (!domain.endsWith(".myshopify.com")) {
    return {
      ok: false,
      detail:
        "Store domain errato: usa il dominio .myshopify.com (non il dominio pubblico del negozio).",
    };
  }

  // 2. credenziali/token
  if (!token) {
    if (mode === "oauth") {
      return {
        ok: false,
        detail:
          "Credenziali salvate, ma app non ancora autorizzata. Premi «Connetti Shopify» per completare l'accesso.",
      };
    }
    return { ok: false, detail: "Admin API token mancante." };
  }

  // 3. chiamata Admin API + scope
  let res: Response;
  try {
    res = await fetch(`https://${domain}/admin/api/2025-01/graphql.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": token,
      },
      body: JSON.stringify({
        query:
          "{ shop { name } currentAppInstallation { accessScopes { handle } } }",
      }),
    });
  } catch {
    return { ok: false, detail: "Shopify API non raggiungibile (errore di rete)." };
  }

  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      detail:
        mode === "oauth"
          ? "Token rifiutato: riautorizza l'app con «Connetti Shopify»."
          : "Token rifiutato: credenziali non valide.",
    };
  }
  if (res.status === 404) {
    return { ok: false, detail: "Store domain errato: negozio non trovato." };
  }
  if (!res.ok) {
    return { ok: false, detail: `Shopify ha risposto HTTP ${res.status}.` };
  }

  const json = await res.json();
  if (json.errors) {
    return {
      ok: false,
      detail: `Errore Shopify: ${JSON.stringify(json.errors).slice(0, 140)}`,
    };
  }

  const name = json.data?.shop?.name ?? "?";
  const scopes: string[] = (
    json.data?.currentAppInstallation?.accessScopes ?? []
  ).map((s: { handle: string }) => s.handle);
  const missing = SHOPIFY_SCOPES.filter((s) => !scopes.includes(s));
  if (missing.length) {
    return {
      ok: false,
      detail: `Scope mancanti: servono ${SHOPIFY_SCOPES.join(", ")} per il backfill ordini (mancano: ${missing.join(", ")}).`,
    };
  }

  return { ok: true, detail: `Connessione attiva — negozio "${name}", scope ok.` };
}

async function verifyMeta(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("meta");
  const token = secrets.access_token;
  const account = config.account_id;
  if (!token) return { ok: false, detail: "Access token mancante" };

  const target = account
    ? `https://graph.facebook.com/v21.0/${account}?fields=name,account_status,currency`
    : `https://graph.facebook.com/v21.0/me?fields=name`;
  const res = await fetch(
    `${target}${target.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(token)}`
  );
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
  const { secrets } = await resolveCreds("widrop");
  const key = secrets.api_key;
  if (!key) return { ok: false, detail: "API key mancante" };

  // WiDrop non ha pull API: la connessione è "attiva" quando il webhook
  // riceve eventi. Contiamo gli eventi ricevuti (ultimi 30 giorni).
  const supabase = getServerSupabase();
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const { count, error } = await supabase
    .from("widrop_events")
    .select("*", { count: "exact", head: true })
    .gte("received_at", since.toISOString());
  if (error) return { ok: false, detail: `Errore lettura eventi: ${error.message}` };

  if (!count) {
    return {
      ok: false,
      detail:
        "Nessun evento ricevuto. Incolla l'URL webhook (in fondo alla card) nel campo «URL Webhook» del pannello WiDrop.",
    };
  }
  const { count: matchedCount } = await supabase
    .from("widrop_events")
    .select("*", { count: "exact", head: true })
    .eq("matched", true)
    .gte("received_at", since.toISOString());
  return {
    ok: true,
    detail: `Webhook attivo: ${count} eventi ricevuti (${matchedCount ?? 0} abbinati) negli ultimi 30 giorni.`,
  };
}

async function verifyClaude(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("claude");
  const key = secrets.api_key;
  if (!key) return { ok: false, detail: "API key mancante" };
  const model = config.model || "claude-sonnet-5";
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ model, max_tokens: 8, messages: [{ role: "user", content: "ping" }] }),
    });
    const json = await res.json();
    if (!res.ok) {
      return { ok: false, detail: `Claude: ${json?.error?.message?.slice(0, 140) ?? `HTTP ${res.status}`}` };
    }
    return { ok: true, detail: `Chiave valida · modello ${model}` };
  } catch (e) {
    return { ok: false, detail: `Rete Claude: ${e instanceof Error ? e.message : String(e)}` };
  }
}

async function verifyElevenLabs(): Promise<VerifyResult> {
  const { secrets } = await resolveCreds("elevenlabs");
  const key = secrets.api_key;
  if (!key) return { ok: false, detail: "API key mancante" };
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/user", { headers: { "xi-api-key": key } });
    if (!res.ok) return { ok: false, detail: `ElevenLabs: HTTP ${res.status} — chiave non valida?` };
    const j = await res.json() as { subscription?: { tier?: string; character_count?: number; character_limit?: number } };
    const sub = j.subscription;
    return { ok: true, detail: sub ? `Piano ${sub.tier} · ${sub.character_count?.toLocaleString("it-IT")}/${sub.character_limit?.toLocaleString("it-IT")} caratteri` : "Chiave valida" };
  } catch (e) {
    return { ok: false, detail: `Rete ElevenLabs: ${e instanceof Error ? e.message : String(e)}` };
  }
}

async function verifyKie(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("kie");
  const key = secrets.api_key;
  if (!key) return { ok: false, detail: "API key mancante" };
  // KIE non è ancora usato per generare: la chiave è salvata e pronta.
  // Il monitoraggio consumi vive nella pagina dedicata (tabella ai_usage).
  return { ok: true, detail: `Chiave salvata · base ${config.base_url || "https://api.kie.ai"} (usata al bisogno)` };
}
