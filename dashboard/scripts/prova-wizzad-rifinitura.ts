// Prove della rifinitura di wizzad.ai: la regia scritta dalle scelte e la
// stima prenotata uguale al preventivo.
//
// `npx tsx scripts/prova-wizzad-rifinitura.ts` dalla cartella dashboard.
import { regiaPersona } from "../lib/wizzad/regia";
import { EURO_PER_CREDITO, MODELLO_ALLUNGA, MODELLO_OMNI, RIPRESA_PERSONA, euroParte, stimaRipresa } from "../lib/wizzad/ripresa";

let ok = 0, ko = 0;
const prova = (nome: string, v: boolean) => { if (v) ok++; else { ko++; console.error("  ✗", nome); } };

const r = regiaPersona({ luogo: "Ufficio, scrivania", vestito: "Camicia scura", inquadratura: "Mezzo busto" });
prova("la regia nomina il luogo", /office/.test(r) && /desk/.test(r));
prova("la regia nomina il vestito", /dark button-up shirt/.test(r));
prova("la regia nomina l'inquadratura", /medium shot/.test(r));
prova("la regia è in inglese e non ha la battuta", !/[àèìòù]/.test(r));
prova("senza scelte c'è comunque una regia", regiaPersona(null).length > 40);
prova("una scelta sconosciuta si salta", !/undefined/.test(regiaPersona({ luogo: "Marte", vestito: "?" })));

prova("la stima prenotata della ripresa è quella del preventivo", stimaRipresa(MODELLO_OMNI) === euroParte(RIPRESA_PERSONA, "base"));
prova("la stima prenotata dell'allungamento è quella del preventivo", stimaRipresa(MODELLO_ALLUNGA) === euroParte(RIPRESA_PERSONA, "allunga"));
prova("ripresa 0,62 e allungamento 0,41 al credito di listino", stimaRipresa(MODELLO_OMNI, EURO_PER_CREDITO) === 0.62 && stimaRipresa(MODELLO_ALLUNGA, EURO_PER_CREDITO) === 0.41);
prova("un altro motore non ha stima propria", stimaRipresa("google/nano-banana") === null);

import { CASA, rimbalzoWizzad } from "../lib/wizzad/casa";
prova("la casa è wizzad", CASA === "/wizzad");
prova("/studio rimbalza su wizzad", rimbalzoWizzad("/studio") === "/wizzad");
prova("/integrazioni rimbalza su quelle dentro wizzad", rimbalzoWizzad("/integrazioni") === "/wizzad/integrazioni");
prova("lo Studio dietro non rimbalza", rimbalzoWizzad("/studio/avatar") === null && rimbalzoWizzad("/wizzad/libreria") === null);

console.log(`${ok} passate, ${ko} fallite`);
process.exit(ko === 0 ? 0 : 1);
