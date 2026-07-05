import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { SHOPIFY_SCOPES } from "@/lib/integrations";

export const dynamic = "force-dynamic";

// Avvia il flusso OAuth Dev Dashboard: reindirizza allo schermo di
// autorizzazione Shopify. Il token verrà ottenuto nel callback.
export async function GET(req: Request) {
  const supabase = getServerSupabase();
  const { data } = await supabase
    .from("integration_settings")
    .select("config, secrets")
    .eq("connector", "shopify")
    .single();

  const domain = (data?.config?.domain ?? "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const clientId = data?.config?.client_id;
  if (!domain || !clientId) {
    return NextResponse.redirect(
      new URL("/integrazioni?shopify=missing_config", req.url)
    );
  }

  // state anti-CSRF, salvato lato server
  const state = crypto.randomUUID();
  await supabase
    .from("integration_settings")
    .update({ config: { ...data?.config, oauth_state: state } })
    .eq("connector", "shopify");

  const origin = new URL(req.url).origin;
  const redirectUri = `${origin}/api/shopify/oauth/callback`;
  const authUrl =
    `https://${domain}/admin/oauth/authorize` +
    `?client_id=${encodeURIComponent(clientId)}` +
    `&scope=${encodeURIComponent(SHOPIFY_SCOPES.join(","))}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&state=${encodeURIComponent(state)}` +
    `&grant_options[]=`; // offline access token

  return NextResponse.redirect(authUrl);
}
