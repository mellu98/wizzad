import { regolaInserto, SEZIONI_CON_REGOLA } from "../lib/studio/broll-regole";
import { SEZIONI } from "../lib/studio/flows";

let ok = 0, ko = 0;
function prova(nome: string, cond: boolean, dettaglio?: string) {
  if (cond) { ok++; console.log("  ok ", nome); }
  else { ko++; console.log("  KO ", nome, dettaglio ? `— ${dettaglio}` : ""); }
}
console.log("── per sezione");
prova("meccanismo → sì con cosa", regolaInserto("meccanismo_unico").inserto === "si" && !!regolaInserto("meccanismo_unico").cosa);
prova("testimonianza → no", regolaInserto("testimonianze").inserto === "no");
prova("sconto → no (card del montaggio)", regolaInserto("sconto").inserto === "no");
prova("cta → no", regolaInserto("cta").inserto === "no");
prova("problema → forse", regolaInserto("problema").inserto === "forse");
prova("ogni hook_* → no anche senza regola esplicita", regolaInserto("hook_immagina").inserto === "no" && regolaInserto("hook_paradosso").inserto === "no");
prova("hook_dimostrazione è l'eccezione: sì", regolaInserto("hook_dimostrazione").inserto === "si");
console.log("── per beat");
prova("beat hook → no", regolaInserto(null, "hook").inserto === "no");
prova("beat prova → sì", regolaInserto(null, "prova").inserto === "si");
prova("beat offerta → no", regolaInserto(null, "offerta").inserto === "no");
prova("beat maiuscolo", regolaInserto(null, "CTA").inserto === "no");
prova("la sezione vince sul beat", regolaInserto("meccanismo_unico", "cta").inserto === "si");
console.log("── senza niente");
prova("nessuna sezione né beat → forse", regolaInserto(null, null).inserto === "forse");
prova("sezione ignota → forse", regolaInserto("boh").inserto === "forse");
console.log("── copertura del catalogo");
const senza = SEZIONI.filter((s) => !s.id.startsWith("hook_") && regolaInserto(s.id).motivo.startsWith("nessuna regola")).map((s) => s.id);
prova(`sezioni non-hook senza regola dichiarata: ${senza.length} (${SEZIONI_CON_REGOLA} con regola)`, senza.length === 0, senza.join(", "));
console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "FALLITE"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
