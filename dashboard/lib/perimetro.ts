// Il perimetro: cosa di Jarvis esiste, oggi, per chiunque entri.
//
// File PURO ed edge-safe (lo legge il middleware) — prove in
// `scripts/prova-perimetro.ts`.
//
// Jarvis oggi è lo Studio. Il resto — P&L, ordini, Track'em, Hermes, delivery,
// procedure, Clipping, integrazioni commerce — contiene dati sensibili
// (ordini, clienti, margini, compensi, trascrizioni di call) e non serve.
// Non basta toglierlo dal menu: una voce tolta dal menu è una pagina che
// risponde lo stesso a chi conosce l'indirizzo. Quindi il perimetro vale in
// tre posti, e tutti e tre leggono questo file:
//
//  1. il MIDDLEWARE, davanti a tutto: fuori perimetro una pagina rimanda allo
//     Studio e un'API risponde 404 — non 403, che confermerebbe che la rotta
//     esiste. Vale per qualunque ruolo, superadmin compreso, e anche per chi
//     entra con la password di emergenza;
//  2. i MODULI: `moduliEffettivi` li restringe a `MODULI_APERTI`, così menu,
//     guscio dell'app, MCP e assistente si adeguano da soli invece di
//     ricordarsene uno per uno;
//  3. gli STRUMENTI che leggono i numeri (MCP, assistente, /tools): spariscono
//     anche se chiamati per nome.
//
// È un ELENCO CHIUSO e non un elenco di divieti, per la stessa ragione della
// porta dell'ospite: i divieti dimenticano sempre la pagina scritta domani.
//
// Si riapre SOLO con una variabile d'ambiente lato server,
// `JARVIS_SEZIONI_COMPLETE=1` (mai NEXT_PUBLIC_: il browser non deve poter
// sapere né decidere). Niente viene cancellato: dati, tabelle e codice restano
// dove sono, e riaprire è un deploy con la variabile accesa.

/** Vero finché nessuno ha riaperto esplicitamente le sezioni complete. */
export function perimetroChiuso(): boolean {
  return process.env.JARVIS_SEZIONI_COMPLETE !== "1";
}

/** I moduli che esistono a perimetro chiuso. */
export const MODULI_APERTI = ["studio"] as const;

/** I moduli di un account, ristretti al perimetro quando è chiuso. */
export function restringiModuli(moduli: Iterable<string>, chiuso = perimetroChiuso()): Set<string> {
  const tutti = new Set(moduli);
  if (!chiuso) return tutti;
  return new Set([...tutti].filter((m) => (MODULI_APERTI as readonly string[]).includes(m)));
}

const sotto = (path: string, pref: string) => path === pref || path.startsWith(pref + "/");

/**
 * Pagine e API che restano raggiungibili a perimetro chiuso: lo Studio, e
 * quello senza cui lo Studio non funziona — la Bibbia che legge, i tool di
 * copy, i collegamenti ai motori, l'account (impostazioni, crediti, inviti,
 * accesso, assistenza), la plancia del superadmin per i soldi e gli account.
 *
 * Le rotte pubbliche con la propria autenticazione (vetrina, MCP a token,
 * collettore dello Studio, cron, webhook firmati, script e collector di
 * Track'em che accettano solo scritture) passano PRIMA di questo controllo
 * nel middleware, e non sono qui.
 */
export const DENTRO: string[] = [
  "/studio", "/api/studio",
  // wizzad.ai, tappa 2: le schermate nuove della fabbrica delle ads.
  "/wizzad", "/api/wizzad",
  "/bibbia", "/api/bibbia",
  "/tools", "/api/tools",
  "/integrazioni", "/api/integrations", "/api/hermes/keys",
  // La campanella in alto e le proposte per la Bibbia: le proposte nascono
  // dai tool dello Studio (sezioni bloccate), e senza queste rotte — e il
  // Centro approvazioni, che legge solo sezioni e proposte — non ci sarebbe
  // modo di approvarle. A perimetro chiuso la campanella non legge
  // task né esecuzioni di Hermes.
  "/api/hermes/notifications", "/api/hermes/proposals", "/hermes/approvazioni",
  "/impostazioni", "/api/impostazioni",
  "/crediti", "/api/crediti",
  "/invita", "/api/invito", "/api/ruota",
  "/assistenza", "/api/assistenza",
  "/scegli", "/api/brand", "/api/account", "/api/io", "/api/auth",
  "/admin", "/api/admin",
];

/**
 * Dentro una zona aperta, le stanze che restano chiuse: i collegamenti
 * commerce (ordini, spesa ads, esiti di consegna) e le parti della plancia
 * che non riguardano lo Studio né i soldi degli account — delivery, coach,
 * procedure, team, mercato.
 */
export const FUORI: string[] = [
  "/integrazioni/shopify", "/integrazioni/meta", "/integrazioni/widrop",
  "/admin/delivery", "/admin/procedure", "/admin/team", "/admin/mercato",
];

/** Vero se la rotta resta raggiungibile. A perimetro aperto tutto lo è. */
export function nelPerimetro(path: string, chiuso = perimetroChiuso()): boolean {
  if (!chiuso) return true;
  if (FUORI.some((p) => sotto(path, p))) return false;
  return DENTRO.some((p) => sotto(path, p));
}

/**
 * Gli strumenti MCP (e dell'assistente) che leggono i numeri del business o
 * scrivono nei task di Hermes: il modulo che li copre. Quelli che iniziano
 * con `studio_` sono dello Studio; gli altri (Bibbia, budget AI, libreria)
 * servono allo Studio e non hanno modulo.
 */
const MODULO_PER_TOOL: Record<string, string> = {
  stato_business: "numeri", domande: "numeri", soglie_cpa: "numeri",
  ads_verdetti: "numeri", trackem_dati: "numeri",
  task_crea: "hermes",
};

export function moduloDiTool(nome: string): string | null {
  return MODULO_PER_TOOL[nome] ?? (nome.startsWith("studio_") ? "studio" : null);
}

/** Vero se lo strumento esiste per un account con questi moduli. */
export function toolConcesso(nome: string, moduli: Set<string>): boolean {
  const m = moduloDiTool(nome);
  return !m || moduli.has(m);
}
