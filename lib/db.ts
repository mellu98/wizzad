import { createClient } from "@supabase/supabase-js";
import { config } from "./config.js";

// Client Supabase con service role key (solo per script locali/ingestione,
// mai lato browser). Nessuna sessione persistente.
export const db = createClient(config.supabaseUrl, config.supabaseServiceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
