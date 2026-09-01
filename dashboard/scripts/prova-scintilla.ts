/**
 * Prove del bagliore della card (`lib/studio/scintilla.ts`).
 *
 * `npx tsx scripts/prova-scintilla.ts`. Nessun database, nessuna rete.
 *
 * Un bagliore che non parte non produce nessun errore: si scopre guardando, e
 * solo se ci si fa caso. Per questo la regola sta qui e non dentro un
 * `onChange`.
 */
import { inserito, scintilla, puntoCaldo, puoRiaccendere, PAUSA_MS } from "../lib/studio/scintilla";

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.005 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${n}`); }
  else { ko++; console.log(`  ✗ ${n}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);

titolo("cosa è stato inserito");
eq("una lettera in coda",     inserito("cas", "casa"), "a");
eq("una lettera in mezzo",    inserito("csa", "casa"), "a");
eq("una lettera in testa",    inserito("asa", "casa"), "c");
eq("un incollaggio",          inserito("", "un prompt intero"), "un prompt intero");
eq("niente, se si cancella",  inserito("casa", "cas"), "");
eq("niente, se è uguale",     inserito("casa", "casa"), "");
// Il caso che rompe un diff ingenuo: la stessa lettera ripetuta.
eq("una doppia si riconosce", inserito("caa", "caaa"), "a");

titolo("la regola: tutto accende, tranne lo spazio");
eq("una lettera accende",        scintilla("cas", "casa"), true);
eq("uno spazio NO",              scintilla("casa", "casa "), false);
eq("un a capo nemmeno",          scintilla("casa", "casa\n"), false);
eq("una tabulazione nemmeno",    scintilla("casa", "casa\t"), false);
eq("due spazi di fila nemmeno",  scintilla("casa ", "casa  "), false);
// Uno spazio DENTRO un incollaggio non conta come spazio: e' un incollaggio.
eq("un incollaggio con spazi accende", scintilla("casa", "casa e giardino"), true);
eq("una parola dopo lo spazio accende", scintilla("casa ", "casa v"), true);
eq("cancellare accende",         scintilla("casa", "cas"), true);
eq("cancellare uno spazio accende", scintilla("casa ", "casa"), true);
eq("svuotare accende",           scintilla("casa", ""), true);
eq("niente non accende",         scintilla("casa", "casa"), false);
eq("da vuoto a vuoto nemmeno",   scintilla("", ""), false);
eq("da vuoto a spazio nemmeno",  scintilla("", " "), false);
eq("da vuoto a lettera accende", scintilla("", "c"), true);

titolo("il punto caldo si muove, e resta dentro la card");
const punti = [0, 0.17, 0.33, 0.5, 0.71, 0.99].map(puntoCaldo);
eq("sei punti diversi in orizzontale", new Set(punti.map((p) => p.x)).size, 6);
eq("restano dentro i bordi",
   punti.every((p) => p.x >= 18 && p.x <= 82 && p.y >= 34 && p.y <= 66), true);
eq("lo stesso caso dà lo stesso punto", puntoCaldo(0.42), puntoCaldo(0.42));
eq("un caso fuori scala non esce dalla card",
   puntoCaldo(9).x <= 82 && puntoCaldo(-3).x >= 18, true);

titolo("la pausa fra due bagliori");
eq("subito dopo non si riaccende", puoRiaccendere(1000, 1000 + PAUSA_MS - 1), false);
eq("passata la pausa sì",          puoRiaccendere(1000, 1000 + PAUSA_MS), true);
eq("molto dopo sì",                puoRiaccendere(1000, 5000), true);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
