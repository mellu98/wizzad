/**
 * Prove dell'economia del listino (`lib/listino-conti.ts`).
 *
 * I piani sono quelli veri, letti dalla lavagna del CEO e già in
 * `billing_plans`. Il costo mediano di un'ad è misurato su 21 progetti
 * (`v_costo_progetto`, 28 agosto 2026): 5,64 €.
 */
import {
  rubinetto, tapDiscorde, margine, pavimento, prezzoMinimo, scontoMassimo,
  adAlMese, salto, convieneSalire, scontoCheParaggia, recupero, cannibalizza,
  type Piano,
} from "../lib/listino-conti";

let ok = 0, ko = 0;
const eq = (nome: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.005 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${nome}`); }
  else { ko++; console.log(`  ✗ ${nome}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);

const COSTO_AD = 5.64;          // mediana misurata
const PACK = 339 / 290;         // pack «pro» al prezzo corretto: 1,169 €/€

const A:     Piano = { slug: "piano_a", nome: "A",           prezzo:  79.90, settimane: [15, 5, 5, 5] };
const B:     Piano = { slug: "piano_b", nome: "B",           prezzo: 119.90, settimane: [30, 10, 10, 10] };
const C:     Piano = { slug: "piano_c", nome: "C",           prezzo: 379.90, settimane: [100, 33, 33, 33] };
const TRIAL: Piano = { slug: "trial",   nome: "Trial",       prezzo:  49.90, settimane: [15, 5, 5, 5] };
const Bs:    Piano = { slug: "b_sc",    nome: "B scontato",  prezzo:  99.90, settimane: [30, 10, 10, 10] };
const Cs:    Piano = { slug: "c_sc",    nome: "C scontato",  prezzo: 279.90, settimane: [100, 33, 33, 33] };

titolo("il rubinetto è la somma delle settimane");
eq("A eroga 30 €, non 25",        rubinetto(A), 30);
eq("B eroga 60 €",                rubinetto(B), 60);
eq("C eroga 199 €, non 200",      rubinetto(C), 199);
eq("il trial eroga come A",       rubinetto(TRIAL), rubinetto(A));

titolo("i totali dichiarati sulla lavagna non tornano");
eq("A: dichiarati 25, erogati 30 → +5",   tapDiscorde(A, 25), 5);
eq("C: dichiarati 200, erogati 199 → −1", tapDiscorde(C, 200), -1);
eq("B: 60 dichiarati e 60 erogati",       tapDiscorde(B, 60), null);

titolo("il pavimento: il cliente consuma tutto");
eq("A resta 49,90",   pavimento(A).netto,  49.90);
eq("A è il 62,5%",    pavimento(A).quota,  0.625);
eq("B resta 59,90",   pavimento(B).netto,  59.90);
eq("B è il 50,0%",    pavimento(B).quota,  0.4996);
eq("C resta 180,90",  pavimento(C).netto,  180.90);
eq("C è il 47,6%",    pavimento(C).quota,  0.4762);

titolo("i piani scontati, allo stesso pavimento");
eq("trial resta 19,90",           pavimento(TRIAL).netto, 19.90);
eq("trial è il 39,9%",            pavimento(TRIAL).quota, 0.3988);
eq("B scontato resta 39,90",      pavimento(Bs).netto, 39.90);
eq("B scontato è il 39,9%",       pavimento(Bs).quota, 0.3994);
eq("C scontato resta 80,90",      pavimento(Cs).netto, 80.90);
eq("C scontato è il 28,9% — il peggiore del listino", pavimento(Cs).quota, 0.2890);

titolo("il consumo non può superare il rubinetto");
eq("u = 2 vale come u = 1", margine(A, 2).netto, pavimento(A).netto);
eq("u negativo vale 0",     margine(A, -1).netto, A.prezzo);
eq("u = 0,6 su B",          margine(B, 0.6).netto, 83.90);

titolo("quanto si può scontare restando sopra una soglia");
eq("B a 40%: prezzo minimo 100 €",   prezzoMinimo(B, 0.40), 100);
eq("B regge uno sconto di 19,90",    scontoMassimo(B, 0.40), 19.90);
eq("C a 40%: prezzo minimo 331,67",  prezzoMinimo(C, 0.40), 331.6667);
eq("C regge 48,23, non 100",         scontoMassimo(C, 0.40), 48.2333);
eq("una soglia del 100% non ha un prezzo", prezzoMinimo(C, 1), null);
eq("e quindi nemmeno uno sconto", scontoMassimo(C, 1), null);

titolo("il rubinetto tradotto in ad");
eq("A: 5,3 ad al mese",      adAlMese(A, COSTO_AD),     5.3191);
eq("B: 10,6 ad",             adAlMese(B, COSTO_AD),    10.6383);
eq("C: 35,3 ad",             adAlMese(C, COSTO_AD),    35.2837);
eq("senza costo non si sa",  adAlMese(A, 0),           null);

titolo("salire di piano, o ricaricare");
eq("A→B costa 40 € per 30 € di rubinetto",  salto(A, B).perEuro, 1.3333);
eq("B→C costa 260 € per 139 €",             salto(B, C).perEuro, 1.8705);
eq("a prezzo pieno A→B non conviene",       convieneSalire(salto(A, B), PACK), false);
eq("a prezzo pieno B→C non conviene",       convieneSalire(salto(B, C), PACK), false);
eq("con lo sconto A→B conviene",            convieneSalire(salto(A, Bs), PACK), true);
eq("con lo sconto B→C conviene",            convieneSalire(salto(B, Cs), PACK), true);

titolo("lo sconto che pareggia la ricarica");
eq("A→B: serve almeno 4,93 €",   scontoCheParaggia(A, B, PACK), 4.9310);
eq("A→B: i 20 € della lavagna bastano", scontoCheParaggia(A, B, PACK)! <= 20, true);
eq("B→C: serve almeno 97,50 €",  scontoCheParaggia(B, C, PACK), 97.5138);
eq("B→C: i 100 € della lavagna bastano di misura", scontoCheParaggia(B, C, PACK)! <= 100, true);

titolo("uno sconto di un ciclo, in quanto rientra");
eq("20 € su B rientrano in 0,33 cicli",  recupero(B, 20).cicli, 0.3339);
eq("100 € su C rientrano in 0,55 cicli", recupero(C, 100).cicli, 0.5528);
eq("un piano senza margine non recupera mai",
   recupero({ slug: "x", nome: "x", prezzo: 30, settimane: [30] }, 10).cicli, null);

titolo("il trial cannibalizza il piano A");
eq("stesso rubinetto e stesse funzioni a meno soldi", cannibalizza(TRIAL, A, true), true);
eq("con funzioni diverse non è più aritmetica",       cannibalizza(TRIAL, A, false), false);
eq("B non cannibalizza C",                            cannibalizza(B, C, true), false);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
