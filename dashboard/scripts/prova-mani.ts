import { deduciMani } from "../lib/studio/mani";

let ok = 0, ko = 0;
function prova(nome: string, cond: boolean, dettaglio?: string) {
  if (cond) { ok++; console.log("  ok ", nome); }
  else { ko++; console.log("  KO ", nome, dettaglio ? `— ${dettaglio}` : ""); }
}
const base = { scelta: null, speech: "", regia: "", tipoAttivita: "ecommerce" };

console.log("── scelte esplicite");
prova("prodotto esplicito resta", deduciMani({ ...base, scelta: "prodotto", tipoAttivita: "infobusiness" }).mani === "prodotto" && !deduciMani({ ...base, scelta: "prodotto" }).dedotta);
prova("libere esplicito resta anche se la battuta mostra", deduciMani({ ...base, scelta: "libere", speech: "Ti mostro questo bite" }).mani === "libere");
prova("non_specificato si deduce", deduciMani({ ...base, scelta: "non_specificato" }).dedotta === true);

console.log("── contesto");
prova("infobusiness → libere sempre", deduciMani({ ...base, tipoAttivita: "infobusiness", speech: "Ti mostro questo prodotto" }).mani === "libere");
prova("oggetto parlante → libere", deduciMani({ ...base, prodottoComeVolto: true, speech: "Ti mostro questo prodotto" }).mani === "libere");
prova("ecommerce senza segnali → libere", deduciMani(base).mani === "libere");
prova("Tipo attività maiuscolo/spazi", deduciMani({ ...base, tipoAttivita: " Infobusiness " }).mani === "libere");

console.log("── segnali nella battuta (italiano)");
prova("«ti mostro» → prodotto", deduciMani({ ...base, speech: "Ti mostro come si usa." }).mani === "prodotto");
prova("«guarda qui» → prodotto", deduciMani({ ...base, speech: "Guarda qui, è piccolissimo." }).mani === "prodotto");
prova("«in mano» → prodotto", deduciMani({ ...base, speech: "Ce l'ho in mano adesso." }).mani === "prodotto");
prova("«questo bite» → prodotto", deduciMani({ ...base, speech: "Questo bite si mette prima di dormire." }).mani === "prodotto");
prova("battuta emotiva → libere", deduciMani({ ...base, speech: "Mi svegliavo ogni notte e non capivo perché." }).mani === "libere");
prova("«mostrare» in senso generico… aggancia lo stesso (dichiarato)", deduciMani({ ...base, speech: "Voglio mostrare cosa succede" }).mani === "prodotto");

console.log("── segnali nella regia (inglese)");
prova("«holding the bottle» → prodotto", deduciMani({ ...base, regia: "She is holding the bottle up to camera, warm light." }).mani === "prodotto");
prova("«holds up» → prodotto", deduciMani({ ...base, regia: "He holds up the device and smiles." }).mani === "prodotto");
prova("«unboxing» → prodotto", deduciMani({ ...base, regia: "Unboxing on a kitchen table." }).mani === "prodotto");
prova("regia senza prodotto → libere", deduciMani({ ...base, regia: "Medium shot, she leans in, gestures with both hands." }).mani === "libere");

console.log("── inserti b-roll: il testo dice cosa si VEDE (misurato dal vivo il 29/09)");
const ins = { ...base, inserto: true };
prova("«il bite nella custodia sul comodino» → prodotto (era libere: le foto vere restavano fuori)",
  deduciMani({ ...ins, regia: "Macro del bite trasparente nella custodia aperta sul comodino, luce calda di notte" }).mani === "prodotto");
prova("«la confezione sul tavolo» → prodotto", deduciMani({ ...ins, regia: "La confezione appoggiata sul tavolo della cucina" }).mani === "prodotto");
prova("regia inglese di un inserto: «night guard in its case» → prodotto", deduciMani({ ...ins, regia: "Macro of a clear night guard in its case on a bedside table." }).mani === "prodotto");
prova("inserto di anatomia → libere (niente foto del prodotto in una sezione dei denti)",
  deduciMani({ ...ins, regia: "Sezione 3D della mandibola, i muscoli masseteri che si contraggono" }).mani === "libere");
prova("«in mano» nella regia italiana vale anche fuori dagli inserti", deduciMani({ ...base, regia: "Lei con il bite in mano davanti allo specchio" }).mani === "prodotto");
prova("una battuta parlata che NOMINA la crema non la mette in mano", deduciMani({ ...base, speech: "La crema che usavo non funzionava." }).mani === "libere");
prova("…e nemmeno una regia di scena madre che la nomina", deduciMani({ ...base, regia: "Close-up, a cream jar blurred in the background" }).mani === "libere");
prova("infobusiness vince anche sull'inserto", deduciMani({ ...ins, tipoAttivita: "infobusiness", regia: "La confezione sul tavolo" }).mani === "libere");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "FALLITE"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
