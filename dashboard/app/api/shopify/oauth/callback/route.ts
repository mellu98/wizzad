import { NextResponse } from "next/server";
import { createHmac } from "crypto";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Callback OAuth: valida state + HMAC, scambia il `code` per un access token
// offline usando il client secret (che resta lato server), e lo salva.
export async function GET(req: Request) {
  const BRAND = await brandAttivo();
  const url = new URL(req.url);
  const params = url.searchParams;
  const code = params.get("code");
  const shop = params.get("shop");
  const state = params.get("state");
  const hmac = params.get("hmac");

  const back = (status: string) =>
    NextResponse.redirect(new URL(`/integrazioni?shopify=${status}`, req.url));

  if (!code || !shop || !state || !hmac) return back("oauth_bad_request");

  const supabase = getServerSupabase();
  const { data } = await supabase
    .from("integration_settings")
    .select("config, secrets")
    .eq("brand", BRAND)
    .eq("connector", "shopify")
    .single();

  const clientId = data?.config?.client_id as string | undefined;
  const clientSecret = data?.secrets?.client_secret as string | undefined;
  const savedState = data?.config?.oauth_state as string | undefined;
  if (!clientId || !clientSecret) return back("missing_config");
  if (!savedState || savedState !== state) return back("oauth_state_mismatch");

  // Verifica HMAC della query (tutti i parametri tranne hmac), firmata col secret
  const message = [...params.entries()]
    .filter(([k]) => k !== "hmac")
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("&");
  const digest = createHmac("sha256", clientSecret).update(message).digest("hex");
  if (digest !== hmac) return back("oauth_hmac_invalid");

  // Scambio code → access token
  const domain = shop.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  let tokenRes: Response;
  try {
    tokenRes = await fetch(`https://${domain}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
      }),
    });
  } catch {
    return back("oauth_unreachable");
  }
  if (!tokenRes.ok) return back("oauth_exchange_failed");
  const tokenJson = await tokenRes.json();
  const accessToken = tokenJson.access_token as string | undefined;
  if (!accessToken) return back("oauth_no_token");

  // Salva il token; azzera lo state usato
  const config = { ...(data?.config ?? {}), domain, oauth_state: null };
  const secrets = { ...(data?.secrets ?? {}), admin_token: accessToken };
  await supabase
    .from("integration_settings")
    .update({
      config,
      secrets,
      last_check_ok: true,
      last_check_detail: "App autorizzata via OAuth",
      last_check_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("brand", BRAND)
    .eq("connector", "shopify");

  return back("oauth_ok");
}
