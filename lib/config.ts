import "dotenv/config";

// Lettura env centralizzata con errori chiari. I getter leggono solo quando
// servono, così uno script che non usa Shopify non fallisce se manca il token.

function req(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) {
    throw new Error(
      `Variabile d'ambiente mancante: ${name}. ` +
        `Copiala in .env (vedi .env.example) prima di rilanciare.`
    );
  }
  return v.trim();
}

export const config = {
  get supabaseUrl() {
    return req("SUPABASE_URL");
  },
  get supabaseServiceKey() {
    return req("SUPABASE_SERVICE_ROLE_KEY");
  },
  get shopifyDomain() {
    // normalizza: niente https:// né slash finale
    return req("SHOPIFY_STORE_DOMAIN")
      .replace(/^https?:\/\//, "")
      .replace(/\/+$/, "");
  },
  get shopifyToken() {
    return req("SHOPIFY_ADMIN_TOKEN");
  },
};
