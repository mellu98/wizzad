// Prove del tetto AI nel motore (`scripts/motore/tetto.ts`): quanto vale di solito,
// come si alza con --tetto e dove la richiesta si ferma. Solo funzioni pure: il
// database e i fornitori non si toccano. Il resto del lancio («prepara» che scrive
// il tetto sul brand) lo prova la catena finta del motore.

import { TETTO_FINTO_EUR, TETTO_MAX_EUR, TETTO_VERO_EUR, leggiTetto, tettoDelBrand } from "./motore/tetto";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);
const errore = (f: () => unknown): string => {
  try { f(); return ""; } catch (e) { return e instanceof Error ? e.message : String(e); }
};

sezione("I TETTI DI SEMPRE");
prova("nel vero il tetto di sempre è 7 €", TETTO_VERO_EUR === 7);
prova("nel finto è 50 €: la rete è chiusa, non si spende niente", TETTO_FINTO_EUR === 50);
prova("senza --tetto «prepara» scrive 7 € nel vero", tettoDelBrand("prepara", true, null) === 7);
prova("senza --tetto «prepara» scrive 50 € nel finto", tettoDelBrand("prepara", false, null) === 50);
prova("senza --tetto ogni altro comando ha lo stesso tetto di sempre", tettoDelBrand("scene", true, null) === 7 && tettoDelBrand("clip", false, null) === 50);

sezione("--TETTO: IL VALORE");
prova("«20» è venti euro", leggiTetto("20") === 20);
prova("la virgola decimale si legge: «20,5»", leggiTetto("20,5") === 20.5);
prova("il punto decimale si legge: «7.25»", leggiTetto("7.25") === 7.25);
prova("gli spazi attorno non contano", leggiTetto(" 20 ") === 20);
prova("1 centesimo è il minimo", leggiTetto("0,01") === 0.01);
prova("il massimo è accettato", leggiTetto(String(TETTO_MAX_EUR)) === TETTO_MAX_EUR);
prova("il massimo è sopra i 20 € di questo lavoro", TETTO_MAX_EUR >= 20);
for (const x of [undefined, "", "abc", "0", "0,00", "-3", "25,01", "26", "200", "20 euro", "1e1", "7,123", "NaN", "Infinity"]) {
  const e = errore(() => leggiTetto(x));
  prova(`«${x ?? "(niente)"}» si rifiuta, e il messaggio dice cosa serve`, e.includes("--tetto vuole un importo in euro") && e.includes(String(TETTO_MAX_EUR)));
}

sezione("--TETTO: DOVE VALE");
prova("«prepara» nel vero scrive il tetto chiesto", tettoDelBrand("prepara", true, 20) === 20);
prova("anche un tetto più basso di quello di sempre", tettoDelBrand("prepara", true, 3.5) === 3.5);
const altro = errore(() => tettoDelBrand("scene", true, 20));
prova("un altro comando si ferma, e dice che vale solo per «prepara»", altro.includes("solo per «prepara»"));
for (const comando of ["voci", "immagini", "confronta", "personaggio", "clip", "allunga", "monta", "conto", "stato", "tutto"]) {
  prova(`«${comando}» con --tetto si ferma`, errore(() => tettoDelBrand(comando, true, 20)).includes("solo per «prepara»"));
}
const finto = errore(() => tettoDelBrand("prepara", false, 20));
prova("nel finto «prepara» con --tetto si ferma, e dice che serve --vero", finto.includes("--vero"));
prova("senza --tetto nessuna di queste regole si accende", errore(() => { tettoDelBrand("scene", false, null); tettoDelBrand("prepara", false, null); }) === "");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
