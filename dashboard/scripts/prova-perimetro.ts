// Prove di `lib/perimetro.ts`: cosa resta raggiungibile a perimetro chiuso.
//
// `npx tsx scripts/prova-perimetro.ts` dalla cartella dashboard.
//
// Il perimetro è un elenco chiuso di prefissi, ed è il genere di dato che il
// typecheck non guarda: un prefisso scritto male apre una stanza o ne chiude
// una che serve, e nessuno dei due errori fa fallire la build.

import { nelPerimetro, restringiModuli, toolConcesso, moduloDiTool, DENTRO, FUORI, MODULI_APERTI } from "../lib/perimetro";
import { moduliEffettivi, copreModulo, soloStudio, moduloDiRotta } from "../lib/moduli";
import { NAV_STUDIO } from "../lib/studio/nav";
import { CASISTICHE, DI_SUPPORTO } from "../lib/studio/casistiche";
import { STRUMENTI, hrefStrumento } from "../lib/studio/strumenti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const chiuso = (p: string) => nelPerimetro(p, true);

console.log("\nCHIUSO: I DATI SENSIBILI NON RISPONDONO");
{
  const fuori = [
    "/panoramica", "/dashboard", "/finance/pnl", "/finance/cpd", "/vendite/ordini", "/ordini", "/fulfillment",
    "/trackem", "/trackem/ads", "/marketing", "/domande", "/analisi/2026-09-01", "/graph", "/piano/simulatore", "/simulatore",
    "/hermes", "/hermes/tasks/3", "/ai", "/clipping", "/clipping/1", "/procedure", "/procedure/x/y", "/coach", "/coach/compensi",
    "/api/costs", "/api/overrides", "/api/ads/sync", "/api/ads/soglie", "/api/sync", "/api/meta/backfill", "/api/shopify/oauth/start",
    "/api/widrop/import", "/api/trackem/attribute", "/api/trackem/test", "/api/trackem/domini", "/api/agents/analyst",
    "/api/hermes/chat", "/api/hermes/executor", "/api/hermes/task", "/api/hermes/config", "/api/delivery", "/api/coach",
    "/api/kb", "/api/clip/progetto", "/api/mercato",
    "/integrazioni/shopify", "/integrazioni/meta", "/integrazioni/widrop",
    "/admin/delivery", "/admin/delivery/coach/1", "/admin/procedure", "/admin/team", "/admin/mercato",
  ];
  const aperte = fuori.filter(chiuso);
  prova(`${fuori.length} rotte fuori dallo Studio restano chiuse`, aperte.length === 0);
  if (aperte.length) console.log("     aperte:", aperte.join(", "));
  prova("un prefisso non apre i suoi omonimi: /studiox non è /studio", !chiuso("/studiox") && !chiuso("/api/studiox"));
  prova("/admin-qualcosa non è la plancia", !chiuso("/admin-export"));
  prova("una rotta mai vista è chiusa: è un elenco chiuso, non di divieti", !chiuso("/nuova-sezione") && !chiuso("/api/nuova"));
}

console.log("\nCHIUSO: LO STUDIO E QUELLO CHE GLI SERVE RISPONDONO");
{
  const dentro = [
    "/studio", "/studio/12", "/studio/crea", "/api/studio/scene", "/bibbia", "/bibbia/01-product", "/api/bibbia/save",
    "/tools", "/tools/copy/advertorial", "/api/tools/run", "/integrazioni", "/integrazioni/kie", "/integrazioni/mcp",
    "/api/integrations", "/api/hermes/keys", "/api/hermes/notifications", "/api/hermes/proposals", "/hermes/approvazioni",
    "/impostazioni", "/crediti", "/api/crediti", "/invita", "/assistenza", "/scegli", "/api/brand", "/api/io",
    "/admin", "/admin/crescita", "/admin/pagamenti", "/admin/account/onyx", "/api/admin/studio",
  ];
  const chiuse = dentro.filter((p) => !chiuso(p));
  prova(`${dentro.length} rotte dello Studio e dell'account restano aperte`, chiuse.length === 0);
  if (chiuse.length) console.log("     chiuse:", chiuse.join(", "));
  prova("nessun prefisso è insieme dentro e fuori per intero", DENTRO.every((d) => !FUORI.includes(d)));
  prova("ogni stanza chiusa sta dentro una zona aperta (altrimenti non serve dichiararla)",
    FUORI.every((f) => DENTRO.some((d) => f.startsWith(d + "/"))));
}

console.log("\nCHIUSO: OGNI LINK DELLO STUDIO PORTA DENTRO");
{
  const pulito = (h: string) => h.split("?")[0].split("#")[0];
  const nav = NAV_STUDIO.filter((v) => !chiuso(pulito(v.href)));
  prova("ogni voce della navigazione dello Studio è raggiungibile", nav.length === 0);
  if (nav.length) console.log("     fuori:", nav.map((v) => v.href).join(", "));
  const cas = [...CASISTICHE.map((c) => c.href), ...DI_SUPPORTO.map((d) => d.href)].filter((h) => !chiuso(pulito(h)));
  prova("ogni casistica e ogni link di supporto è raggiungibile", cas.length === 0);
  prova("ogni strumento singolo è raggiungibile", STRUMENTI.every((s) => chiuso(hrefStrumento(s.id))));
}

console.log("\nAPERTO: NIENTE CAMBIA");
{
  prova("a perimetro aperto ogni rotta passa", ["/panoramica", "/hermes", "/api/costs", "/coach"].every((p) => nelPerimetro(p, false)));
  prova("a perimetro aperto i moduli restano quelli del piano",
    restringiModuli(["studio", "numeri", "hermes"], false).size === 3);
}

console.log("\nI MODULI");
{
  prova("chiuso: dei moduli di un piano completo resta solo lo Studio",
    [...restringiModuli(["studio", "clipping", "numeri", "hermes", "commerce"], true)].join() === MODULI_APERTI.join());
  prova("chiuso: un piano senza Studio resta senza niente", restringiModuli(["numeri"], true).size === 0);
  // Le funzioni sotto leggono l'ambiente: qui gira senza JARVIS_SEZIONI_COMPLETE, cioè chiuso.
  const eff = moduliEffettivi("pro", ["studio", "numeri", "hermes", "commerce", "clipping"], null);
  prova("moduliEffettivi rispetta il perimetro (è la strada di menu, MCP e assistente)", [...eff].join() === "studio");
  prova("…anche con lo sblocco per account del superadmin", [...moduliEffettivi("pro", null, ["numeri", "studio"])].join() === "studio");
  prova("copreModulo: il P&L non è coperto nemmeno da un biglietto che lo contiene", !copreModulo(["studio", "numeri"], "numeri"));
  prova("copreModulo: Hermes nemmeno", !copreModulo(["hermes", "studio"], "hermes"));
  prova("copreModulo: il Clipping non passa per implicazione dallo Studio", !copreModulo(["studio"], "clipping"));
  prova("copreModulo: un biglietto vecchio senza moduli non apre il P&L", !copreModulo(undefined, "numeri"));
  prova("copreModulo: lo Studio resta coperto", copreModulo(["studio"], "studio") && copreModulo(undefined, "studio"));
  prova("il guscio diventa quello dello Studio per tutti", soloStudio([...eff]));
}

console.log("\nGLI STRUMENTI MCP E DELL'ASSISTENTE");
{
  const studio = new Set(["studio"]);
  for (const t of ["stato_business", "domande", "soglie_cpa", "ads_verdetti", "trackem_dati"]) {
    prova(`${t} è dei numeri e sparisce`, moduloDiTool(t) === "numeri" && !toolConcesso(t, studio));
  }
  prova("task_crea è di Hermes e sparisce", !toolConcesso("task_crea", studio));
  prova("gli strumenti dello Studio restano", toolConcesso("studio_genera_immagine", studio) && toolConcesso("studio_stato", studio));
  prova("Bibbia, budget e libreria restano: servono allo Studio",
    ["bibbia_leggi", "bibbia_scrivi", "budget_ai", "libreria_cerca"].every((t) => toolConcesso(t, studio)));
  prova("senza moduli (conto illeggibile) spariscono anche quelli dello Studio", !toolConcesso("studio_genera_video", new Set()));
}

console.log("\nLA CAMPANELLA E LE APPROVAZIONI NON SONO HERMES");
{
  // Un piano solo-Studio scrive nella Bibbia (sezioni bloccate → proposte):
  // senza queste tre rotte la campanella risponde 403 su ogni pagina e il sì
  // non ha dove darsi.
  prova("campanella, proposte e centro approvazioni fuori dal modulo hermes",
    ["/api/hermes/notifications", "/api/hermes/proposals", "/hermes/approvazioni"].every((p) => moduloDiRotta(p) === null));
  prova("il resto di Hermes resta sotto il suo modulo",
    ["/hermes", "/hermes/tasks", "/api/hermes/chat", "/hermes/approvazioni-false"].every((p) => moduloDiRotta(p) === "hermes"));
  prova("a perimetro chiuso il resto di Hermes resta fuori", !nelPerimetro("/hermes/tasks", true) && !nelPerimetro("/hermes", true));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
