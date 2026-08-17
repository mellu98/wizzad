import { db } from "./db.js";

// Legge le credenziali di un connettore da integration_settings (gestite dalla
// pagina Integrazioni), con fallback sulle variabili d'ambiente.
//
// Il brand è obbligatorio, e non è formalità: `integration_settings` ha una
// riga per brand per connettore. Senza il filtro, `maybeSingle()` prendeva la
// prima riga qualsiasi — cioè le credenziali di un altro cliente — e appena due
// brand configurano lo stesso connettore smetteva di funzionare del tutto,
// perché due righe non sono un singolo risultato. Il backfill di un brand deve
// leggere l'account pubblicitario di QUEL brand.
export async function getCreds(connector: string, brand: string): Promise<{
  secrets: Record<string, string>;
  config: Record<string, string>;
}> {
  const { data } = await db
    .from("integration_settings")
    .select("secrets, config")
    .eq("brand", brand)
    .eq("connector", connector)
    .maybeSingle();

  const secrets: Record<string, string> = { ...((data?.secrets as Record<string, string>) ?? {}) };
  const config: Record<string, string> = { ...((data?.config as Record<string, string>) ?? {}) };

  if (connector === "meta") {
    config.account_id ||= process.env.META_ACCOUNT_ID ?? "";
    secrets.access_token ||= process.env.META_ACCESS_TOKEN ?? "";
  } else if (connector === "shopify") {
    config.domain ||= process.env.SHOPIFY_STORE_DOMAIN ?? "";
    secrets.admin_token ||= process.env.SHOPIFY_ADMIN_TOKEN ?? "";
  }
  return { secrets, config };
}
