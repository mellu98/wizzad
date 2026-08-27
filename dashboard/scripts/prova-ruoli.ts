/**
 * Le prove del ruolo.
 *
 * `npx tsx scripts/prova-ruoli.ts`. Nessun database.
 *
 * Nasce da un bug vero: chi aveva due posti riceveva il ruolo della prima
 * riga di una query senza ordinamento — cioè a caso.
 */

import { ruoloPiuAlto } from "../lib/ruoli";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

console.log("\nQUALE RUOLO, CON PIÙ POSTI");

prova("un posto solo: quello", ruoloPiuAlto(["coach"]) === "coach");
prova("vince il più alto, non il primo",
  ruoloPiuAlto(["coach", "owner"]) === "owner" && ruoloPiuAlto(["owner", "coach"]) === "owner");
prova("il superadmin vince su tutto",
  ruoloPiuAlto(["ospite", "superadmin", "owner"]) === "superadmin");
prova("l'ordine non cambia il risultato: era esattamente il bug",
  ruoloPiuAlto(["ospite", "member"]) === ruoloPiuAlto(["member", "ospite"]));

// Un ruolo sconosciuto non deve diventare il ruolo di nessuno per caso, ma
// nemmeno sparire: se è l'unico che c'è, resta.
prova("un ruolo fuori scala non batte uno conosciuto",
  ruoloPiuAlto(["inventato", "member"]) === "member");
prova("ma se è l'unico, resta lui", ruoloPiuAlto(["inventato"]) === "inventato");

prova("nessun posto: nessun ruolo", ruoloPiuAlto([]) === null && ruoloPiuAlto([null, ""]) === null);
prova("maiuscole e spazi non contano", ruoloPiuAlto([" Owner ", "coach"]) === "owner");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
