// I moduli di un piano, e quale modulo copre ogni rotta.
//
// Solo dati e funzioni pure: attraversa il confine client/server.
//
// Il principio: Hermes e le integrazioni commerce sono ADDON. Chi ha solo lo
// Studio non deve vederli — non «vederli spenti», proprio non vederli: una
// stanza chiusa a chiave in casa d'altri fa venire domande, una parete no.

import { restringiModuli } from "@/lib/perimetro";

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
  // La campanella e le approvazioni della Bibbia: le proposte nascono dai tool
  // dello Studio (sezioni bloccate), quindi servono a ogni piano che scrive
  // nella Bibbia. Chiuse sotto «hermes», un piano solo-Studio vedeva la
  // campanella rispondere 403 su ogni pagina e non poteva approvare niente.
  if (p("/api/hermes/notifications") || p("/api/hermes/proposals") || p("/hermes/approvazioni")) return null;
  if (p("/hermes") || p("/api/hermes")) return "hermes";

  if (["/dashboard", "/finance", "/vendite", "/fulfillment", "/trackem",
       "/marketing", "/domande", "/analisi", "/graph", "/ordini", "/piano"].some(p)) return "numeri";

  if (["/integrazioni/shopify", "/integrazioni/meta", "/integrazioni/widrop"].some(p)) return "commerce";

  if (["/clipping", "/api/clip"].some(p)) return "clipping";

  if (["/studio", "/tools", "/bibbia", "/wizzad", "/api/wizzad"].some(p)) return "studio";

  return null;
}

/**
 * I moduli VERI di un account: il piano, salvo quando il superadmin ha
 * deciso diversamente per quel cliente.
 *
 * `accounts.moduli` non è un elenco di aggiunte: quando è pieno è la verità
 * completa per quell'account. Additivo sembrava più gentile e invece toglie
 * una leva — con l'aggiunta non si può CHIUDERE un ramo a un cliente senza
 * cambiargli il piano, e «tutto sotto controllo» vuol dire poter fare
 * entrambe le cose. Vuoto significa «segui il piano», ed è il default.
 */
export function moduliEffettivi(
  slug: string,
  daCatalogo?: string[] | null,
  perAccount?: string[] | null,
): Set<string> {
  // Il perimetro vale sopra piano e sblocchi: finché è chiuso, nessun
  // account ha più dello Studio (vedi lib/perimetro.ts).
  const suoi = (perAccount ?? []).filter((m) => (TUTTI_I_MODULI as readonly string[]).includes(m));
  if (suoi.length) return restringiModuli(suoi);
  return restringiModuli(moduliDiPiano(slug, daCatalogo));
}

/**
 * I moduli che un modulo posseduto porta con sé.
 *
 * Serve a una cosa concreta: i moduli viaggiano FIRMATI nel biglietto di
 * sessione, e un biglietto emesso prima che un modulo esistesse non lo
 * contiene. Senza questa mappa, il giorno in cui nasce un ramo nuovo ogni
 * cliente già collegato lo trova chiuso finché non rifà l'accesso — e non
 * capisce perché.
 *
 * Non è una scorciatoia: è la regola di prodotto scritta una volta sola.
 * Fabbricare un'ad e tagliare un long-form sono lo stesso mestiere visto da
 * due lati, e chi ha lo Studio ha il Clipping.
 */
const IMPLICA: Partial<Record<Modulo, Modulo[]>> = {
  studio: ["clipping"],
};

/** Vero se questi moduli coprono la rotta, implicazioni comprese. */
export function copreModulo(moduli: string[] | undefined, modulo: Modulo): boolean {
  // Biglietto vecchio senza il campo: passa — ma mai oltre il perimetro.
  if (!Array.isArray(moduli)) return restringiModuli(TUTTI_I_MODULI).has(modulo);
  moduli = [...restringiModuli(moduli)];
  if (moduli.includes(modulo)) return true;
  // Anche un modulo portato da un altro resta dentro il perimetro.
  return restringiModuli([modulo]).size > 0
    && moduli.some((m) => (IMPLICA[m as Modulo] ?? []).includes(modulo));
}

/** I connettori della pagina Integrazioni che appartengono al modulo commerce. */
export const CONNETTORI_COMMERCE = new Set(["shopify", "meta", "widrop"]);

/**
 * Vero quando questo account vive SOLO nella fabbrica creativa.
 *
 * Per lui lo Studio non è «un posto a parte» dentro Jarvis: è l'app intera.
 * La distinzione decide quale guscio si monta — la barra in alto con la porta
 * d'uscita per i piani completi, la sidebar unica con dentro anche
 * integrazioni, crediti e impostazioni per chi non ha nessun altro posto dove
 * uscire. Si guarda ai MODULI e non allo slug del piano: lo sblocco per
 * account del superadmin vince sul piano, e il guscio deve seguire la stessa
 * verità del middleware.
 */
export function soloStudio(moduli: string[] | null | undefined): boolean {
  if (!Array.isArray(moduli) || moduli.length === 0) return false;
  return moduli.includes("studio") && !moduli.includes("numeri") && !moduli.includes("hermes");
}
