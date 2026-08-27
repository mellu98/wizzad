/**
 * Le prove del riconoscimento del modello Claude.
 *
 * `npx tsx scripts/prova-claude-modelli.ts`. Nessun database.
 *
 * Nasce da un caso vero: `opus-5` salvato in un connettore, e ogni chiamata
 * di quel brand che sarebbe finita in un rifiuto del provider.
 */

import { modelloClaude, modelloValido, MODELLO_DEFAULT } from "../lib/claude-modelli";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

console.log("\nCOME LO SCRIVE UNA PERSONA");

prova("un id esatto passa così com'è",
  modelloClaude("claude-opus-4-8").id === "claude-opus-4-8" && modelloValido("claude-opus-4-8"));

// Il caso vero da cui nasce il file.
prova("«opus-5» diventa claude-opus-5", modelloClaude("opus-5").id === "claude-opus-5");
prova("e viene dichiarato come scritto a mano, non spacciato per esatto",
  modelloClaude("opus-5").come === "scritto a mano" && modelloClaude("opus-5").scritto === "opus-5");
prova("«Opus 5» con la maiuscola e lo spazio", modelloClaude("Opus 5").id === "claude-opus-5");
prova("«sonnet5» attaccato", modelloClaude("sonnet5").id === "claude-sonnet-5");
prova("«claude-haiku-4.5» col punto", modelloClaude("claude-haiku-4.5").id === "claude-haiku-4-5");

prova("una versione che non esiste ricade sulla famiglia, non sul default",
  modelloClaude("opus-9").id.includes("opus"));

prova("il vuoto è il predefinito, e lo dice",
  modelloClaude("").come === "predefinito" && modelloClaude(null).id === MODELLO_DEFAULT);

// La regola che protegge: non inventare.
prova("una parola che non c'entra non diventa un modello a caso",
  modelloClaude("il mio modello").id === MODELLO_DEFAULT);
prova("e porta con sé cosa c'era scritto, per poterlo correggere",
  modelloClaude("il mio modello").scritto === "il mio modello");

prova("«opus-5» non è valido in salvataggio: va corretto alla fonte",
  !modelloValido("opus-5") && !modelloValido(""));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
