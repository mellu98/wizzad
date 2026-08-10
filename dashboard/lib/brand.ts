import { cookies } from "next/headers";

// Il brand attivo della sessione.
//
// Il tenant È il brand: ogni tabella operativa ha la colonna. Finora il brand
// era una costante ("onyx") ripetuta in ogni file; da qui in poi il brand
// attivo vive in un cookie e le superfici multi-brand (Studio, Bibbia) lo
// leggono a ogni richiesta. Le superfici non ancora migrate restano su ONYX:
// meglio un default esplicito che un tenant sbagliato.
//
// Il cookie è una scelta di lavoro, non di sicurezza: l'autenticazione
// per-utente e la RLS per brand arrivano con Supabase Auth (Fase 1 della
// spec multi-tenant). Qui si decide solo "su quale brand sto lavorando".

export const BRAND_DEFAULT = "onyx";
const COOKIE = "jarvis_brand";

/** Il brand attivo, dal cookie di sessione. Fuori da una richiesta: default. */
export async function brandAttivo(): Promise<string> {
  try {
    const c = (await cookies()).get(COOKIE)?.value?.trim();
    // Solo slug semplici: il valore finisce nelle query.
    return c && /^[a-z0-9_-]{1,32}$/.test(c) ? c : BRAND_DEFAULT;
  } catch {
    return BRAND_DEFAULT;
  }
}

export const BRAND_COOKIE = COOKIE;
