import "server-only";
import { createClient } from "@supabase/supabase-js";

// Client server-only: la service role key non deve MAI arrivare al browser.
// Le pagine che lo usano sono Server Components renderizzate su Vercel.
export function getServerSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Config mancante: imposta SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nelle env di Vercel"
    );
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
