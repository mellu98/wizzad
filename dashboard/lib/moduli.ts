// I moduli di un piano, e quale modulo copre ogni rotta.
//
// Solo dati e funzioni pure: attraversa il confine client/server.
//
// Il principio: Hermes e le integrazioni commerce sono ADDON. Chi ha solo lo
// Studio non deve vederli — non «vederli spenti», proprio non vederli: una
// stanza chiusa a chiave in casa d'altri fa venire domande, una parete no.

export const TUTTI_I_MODULI = ["studio", "clipping", "numeri", "hermes", "commerce"] as const;
export type Modulo = (typeof TUTTI_I_MODULI)[number];

/**
 * I moduli effettivi di un piano.
 *
 * `billing_plans.moduli` comanda; se è vuota (piani legacy mai compilati) si
 * cade sulla mappa per slug, e in fondo su «tutto» — un piano sconosciuto è
 * quasi certamente uno vecchio di un cliente pagante, e chiudergli le stanze
 * per un dato mancante è il torto peggiore dei due.
 */
export function moduliDiPiano(slug: string, daCatalogo?: string[] | null): Set<string> {
  if (daCatalogo && daCatalogo.length) return new Set(daCatalogo);
  // Chi ha la fabbrica creativa ha anche il tavolo di montaggio: fabbricare
  // un'ad e tagliare un long-form sono lo stesso mestiere visto da due lati.
  if (slug === "ads_ai" || slug === "dev") return new Set(["studio", "clipping"]);
  return new Set(TUTTI_I_MODULI);
}

/**
 * Il modulo che copre una rotta. `null` = fuori dai moduli: impostazioni,
 * crediti, inviti, accesso e vetrina non si chiudono mai — sono il rapporto
 * fra il cliente e il suo account, non una funzione del piano.
 */
export function moduloDiRotta(pathname: string): Modulo | null {
  const p = (pref: string) => pathname === pref || pathname.startsWith(pref + "/");

  // Le chiavi Claude vivono storicamente sotto /api/hermes/keys ma servono a
  // TUTTI i piani (le usa la pagina Integrazioni → Claude): non sono Hermes.
  if (p("/api/hermes/keys")) return null;
  if (p("/hermes") || p("/api/hermes")) return "hermes";

  if (["/dashboard", "/finance", "/vendite", "/fulfillment", "/trackem",
       "/marketing", "/domande", "/analisi", "/graph", "/ordini", "/piano"].some(p)) return "numeri";

  if (["/integrazioni/shopify", "/integrazioni/meta", "/integrazioni/widrop"].some(p)) return "commerce";

  if (["/clipping", "/api/clip"].some(p)) return "clipping";

  if (["/studio", "/tools", "/bibbia"].some(p)) return "studio";

  return null;
}

/** I connettori della pagina Integrazioni che appartengono al modulo commerce. */
export const CONNETTORI_COMMERCE = new Set(["shopify", "meta", "widrop"]);
