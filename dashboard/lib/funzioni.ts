import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

/**
 * Le FUNZIONI di un piano: gli interruttori fini che i moduli non coprono.
 *
 * I moduli aprono le stanze (studio, clipping, numeri…); le funzioni aprono
 * i gesti dentro una stanza già aperta — l'autoediting nel montaggio, la
 * corsia preferenziale nella coda. Stavano scritte in `billing_plans.funzioni`
 * e non le leggeva nessuno: un piano B pagava l'autoediting e un piano A lo
 * usava uguale, perché l'etichetta non era un interruttore.
 *
 * La lettura è per-brand e al momento dell'uso, non nel biglietto firmato:
 * un upgrade di piano deve accendere la funzione al prossimo clic, non al
 * prossimo login. Costa una query sulla rotta gated — rotte rare, di quelle
 * che valgono un piano.
 *
 * Le funzioni consegnate da persone (onboarding, call, corso, whatsapp,
 * sconto_agency) restano etichette di verità commerciale: le fa rispettare
 * chi le consegna, non un if.
 */

export type Funzione =
  | "autoediting"
  | "metatracker"
  | "onboarding"
  | "call_founder"
  | "corso"
  | "whatsapp"
  | "corsia_preferenziale"
  | "sconto_agency";

/**
 * Le funzioni che nel codice sono un INTERRUTTORE, e dove.
 *
 * Serve al controllo di coerenza del listino: una funzione scritta in un piano
 * che nessuna rotta guarda è un'etichetta, e un'etichetta venduta come una
 * funzione è la stessa famiglia di bugie di un audit che tace. `metatracker`
 * è stato per settimane esattamente questo — dichiarato da tre piani e
 * controllato da nessuno.
 *
 * Le altre non sono buchi: sono consegnate da persone (onboarding, call,
 * corso, whatsapp, sconto) e le fa rispettare chi le consegna, non un `if`.
 */
export const FUNZIONI_CON_GATE: Record<string, string> = {
  autoediting: "il render MP4 sul server (/api/studio/render, /api/studio/montaggio)",
  corsia_preferenziale: "il turno nella coda delle generazioni (lib/studio/coda.ts)",
  metatracker: "il Brandtracker (/api/studio/brandtracker)",
};

/** Consegnate da una persona: l'assenza di un gate è voluta, non un buco. */
export const FUNZIONI_UMANE = new Set([
  "onboarding", "call_founder", "corso", "whatsapp", "sconto_agency",
]);

/** Le funzioni del piano del brand. Vuoto quando il piano non ne ha o non esiste. */
export async function funzioniDelBrand(brand?: string): Promise<Set<string>> {
  const b = brand ?? (await brandAttivo());
  const supabase = getServerSupabase();
  const acc = await supabase.from("accounts").select("plan").eq("brand", b).maybeSingle();
  const piano = (acc.data as { plan: string | null } | null)?.plan;
  if (!piano) return new Set();
  const bp = await supabase.from("billing_plans").select("funzioni").eq("slug", piano).maybeSingle();
  const f = (bp.data as { funzioni: string[] | null } | null)?.funzioni ?? [];
  return new Set(f);
}

/** true quando il piano del brand include la funzione. */
export async function haFunzione(funzione: Funzione, brand?: string): Promise<boolean> {
  return (await funzioniDelBrand(brand)).has(funzione);
}

/**
 * I brand con una funzione, fra quelli dati: la domanda della coda
 * («chi ha la corsia?») si fa una volta per giro, non una volta per voce.
 */
export async function brandConFunzione(funzione: Funzione, brands: string[]): Promise<Set<string>> {
  if (brands.length === 0) return new Set();
  const supabase = getServerSupabase();
  // audit-tenant: ok — mappa brand→piano per i soli brand della coda in giro; nessun dato esce verso un tenant
  const accs = await supabase.from("accounts").select("brand, plan").in("brand", brands);
  const piani = [...new Set(((accs.data as { brand: string; plan: string | null }[]) ?? [])
    .map((a) => a.plan).filter((p): p is string => !!p))];
  if (piani.length === 0) return new Set();
  const bps = await supabase.from("billing_plans").select("slug, funzioni").in("slug", piani);
  const conF = new Set(((bps.data as { slug: string; funzioni: string[] | null }[]) ?? [])
    .filter((b) => (b.funzioni ?? []).includes(funzione)).map((b) => b.slug));
  return new Set(((accs.data as { brand: string; plan: string | null }[]) ?? [])
    .filter((a) => a.plan && conF.has(a.plan)).map((a) => a.brand));
}
