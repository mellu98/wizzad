import { cookies } from "next/headers";
import { COOKIE_SESSIONE, segretoSessione, verifica, type Sessione } from "@/lib/sessione";

// Il brand attivo della sessione.
//
// Il tenant È il brand: ogni tabella operativa ha la colonna. Il brand attivo
// vive in un cookie, perché è una scelta di lavoro — «su quale brand sto
// lavorando adesso».
//
// Ma un cookie lo scrive il browser, e finché il confine non è verificato è
// una preferenza, non un permesso: chiunque avesse una sessione poteva
// scriversi il brand di un altro e leggerne i dati. Da qui in poi il cookie
// viene confrontato con i brand che stanno nel **biglietto firmato**: se
// chiedi un brand che non è tuo, non ricevi un errore — ricevi il tuo.
//
// Il superadmin è l'eccezione dichiarata: li vede tutti, ed è il suo mestiere.
//
// Resta fuori la RLS per brand (Fase 2 della spec multi-tenant): questo è il
// confine applicativo, non quello del database.

export const BRAND_DEFAULT = "onyx";
const COOKIE = "jarvis_brand";

const slugValido = (v: string | undefined | null): v is string =>
  !!v && /^[a-z0-9_-]{1,32}$/.test(v);

async function sessioneCorrente(): Promise<Sessione | null> {
  try {
    const c = await cookies();
    return await verifica(c.get(COOKIE_SESSIONE)?.value, segretoSessione());
  } catch {
    return null;
  }
}

/**
 * I brand su cui l'utente corrente può lavorare.
 *
 * `null` significa «nessun limite»: o è il superadmin, o non c'è ancora una
 * sessione (ambiente non configurato) — e in quel caso il limite non lo pone
 * questa funzione, lo pone il fatto che non si dovrebbe entrare affatto.
 */
export async function brandConsentiti(): Promise<string[] | null> {
  const s = await sessioneCorrente();
  if (!s) return null;
  if (s.ruolo === "superadmin") return null;
  const elenco = (s.brands ?? []).filter(slugValido);
  return elenco.length ? elenco : s.brand && slugValido(s.brand) ? [s.brand] : [];
}

/** Il brand attivo: il cookie, se ti spetta. Altrimenti il tuo. */
export async function brandAttivo(): Promise<string> {
  let richiesto: string | undefined;
  try {
    richiesto = (await cookies()).get(COOKIE)?.value?.trim();
  } catch {
    return BRAND_DEFAULT;
  }

  const consentiti = await brandConsentiti();
  if (consentiti === null) {
    // Nessun limite: vale il cookie, se è uno slug sensato (finisce in query).
    return slugValido(richiesto) ? richiesto : BRAND_DEFAULT;
  }
  if (slugValido(richiesto) && consentiti.includes(richiesto)) return richiesto;
  // Chiesto un brand non tuo, o nessuno: ti riporto sul primo che è tuo.
  return consentiti[0] ?? BRAND_DEFAULT;
}

export const BRAND_COOKIE = COOKIE;
