import { AsyncLocalStorage } from "node:async_hooks";
import { cookies } from "next/headers";
import { COOKIE_SESSIONE, segretoSessione, verifica, type Sessione } from "@/lib/sessione";
import { sceltaBrand, slugValido } from "@/lib/brand-conti";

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

// Il brand imposto dal contesto, per le richieste che un cookie non ce
// l'hanno: MCP (Claude Desktop non manda cookie) e webhook. Senza questo,
// ogni helper che risolve `brandAttivo()` in fondo alla catena — budget,
// prenotazioni, credenziali, voce — cadeva sul default e serviva ONYX a
// chiunque. L'alternativa era infilare il parametro brand in quindici firme:
// un punto dimenticato è un leak silenzioso, qui il default STESSO cambia
// per tutta la catena, anche per l'helper scritto domani.
const brandImposto = new AsyncLocalStorage<string>();

/**
 * Esegue `fn` con un brand imposto: dentro, `brandAttivo()` risponde questo,
 * a qualunque profondità della catena. Il chiamante è responsabile che il
 * brand sia VERIFICATO (per MCP: viene dalla chiave, non dalla richiesta).
 */
export async function conBrand<T>(brand: string, fn: () => Promise<T>): Promise<T> {
  return brandImposto.run(brand, fn);
}

/** Il brand attivo: il contesto imposto, poi il cookie se ti spetta. Altrimenti il tuo. */
export async function brandAttivo(): Promise<string> {
  const imposto = brandImposto.getStore();
  if (slugValido(imposto)) return imposto;

  let richiesto: string | undefined;
  try {
    richiesto = (await cookies()).get(COOKIE)?.value?.trim();
  } catch {
    return BRAND_DEFAULT;
  }

  // Le regole stanno in `sceltaBrand` (pura, provata): un brand non tuo ti
  // riporta sul tuo, e senza nessun brand tuo non si ricade su ONYX.
  return sceltaBrand(richiesto, await brandConsentiti(), BRAND_DEFAULT);
}

export const BRAND_COOKIE = COOKIE;
