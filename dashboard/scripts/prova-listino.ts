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
  scontoATermine, annuale, valoreCliente, valoreClienteConIntro, vitaMedia,
  commissione, margineDopoCommissione, commissioneMassima, margineMisto,
  prezzoPack, perEuroPack, marginePack, markupDecrescente, scontoPerBattereIlPack,
  type Piano, type Pack,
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

titolo("lo sconto d'ingresso a termine");
// Il trial: 49,90 per 6 cicli, poi il Piano A a 79,90.
const tr = scontoATermine(A, 30, 6);
eq("il trial costa 49,90",                 tr.prezzo, 49.90);
eq("sei cicli di sconto costano 180 €",    tr.costo, 180);
eq("durante, il margine è il 39,9%",       tr.durante.quota, 0.3988);
eq("dopo, torna il 62,5%",                 tr.dopo.quota, 0.625);
// Gli upgrade, con la finestra a 7 giorni e lo sconto a 3 cicli.
eq("3 cicli di sconto su B costano 60 €",  scontoATermine(B, 20, 3).costo, 60);
eq("3 cicli di sconto su C costano 300 €", scontoATermine(C, 100, 3).costo, 300);
eq("6 cicli su C ne costerebbero 600",     scontoATermine(C, 100, 6).costo, 600);
eq("zero cicli non costano niente",        scontoATermine(C, 100, 0).costo, 0);

titolo("l'annuale pagato in una volta");
// Un anno sono 13,04 cicli da 28 giorni, non 12: venderne dodici regala il
// tredicesimo, ed è uno sconto che nessuno ha deciso.
const annoA = annuale(A, 13, 0.10);
eq("A: tredici cicli fanno 1.038,70 €",    annoA.senzaSconto, 1038.70);
eq("A: col 10% si paga 934,83 €",          annoA.prezzo, 934.83);
eq("A: lo sconto costa 103,87 €",          annoA.costo, 103.87);
eq("A: il rubinetto di un anno è 390 €",   annoA.rubinettoAnno, 390);
eq("A: resta 544,83 €",                    annoA.margine.netto, 544.83);
eq("A: il margine scende dal 62,5 al 58,3%", annoA.margine.quota, 0.5828);
eq("B: col 10% si paga 1.402,83 €",        annuale(B, 13, 0.10).prezzo, 1402.83);
eq("C: col 10% si paga 4.444,83 €",        annuale(C, 13, 0.10).prezzo, 4444.83);
eq("vendere 12 cicli invece di 13 è già uno sconto del 7,7%",
   1 - annuale(A, 12, 0).prezzo / annuale(A, 13, 0).prezzo, 0.0769);
eq("senza sconto il margine annuale è quello mensile",
   annuale(B, 13, 0).margine.quota, pavimento(B).quota);

titolo("quanto vale un cliente");
eq("con un abbandono del 6% si resta 16,7 cicli", vitaMedia(0.06), 16.6667);
eq("A vale 831,67 €",   valoreCliente(A, 0.06),  831.6667);
eq("B vale 998,33 €",   valoreCliente(B, 0.06),  998.3333);
eq("C vale 3.015 €",    valoreCliente(C, 0.06), 3015.0000);
eq("senza abbandono il valore non è un numero", valoreCliente(A, 0), null);

titolo("il trial pesa più del suo costo nominale");
// Chi abbandona durante i sei cicli scontati non arriva mai al prezzo pieno.
const conTrial = valoreClienteConIntro(A, 30, 6, 0.06)!;
eq("un cliente entrato dal trial vale 676,60 €", conTrial, 676.6016);
eq("sono 155,07 € meno di uno a prezzo pieno",   valoreCliente(A, 0.06)! - conTrial, 155.0651);
eq("meno dei 180 € nominali, perché chi se ne va prima non li usa tutti",
   valoreCliente(A, 0.06)! - conTrial < 180, true);
// In euro lo sconto costa meno quando la gente se ne va prima — ma sul
// valore del cliente pesa il doppio, ed è quello il numero che conta.
eq("col 15% di abbandono costa 124,57 € in euro",
   valoreCliente(A, 0.15)! - valoreClienteConIntro(A, 30, 6, 0.15)!, 124.5701);
eq("ma passa dal 18,6% al 37,4% del valore del cliente",
   (valoreCliente(A, 0.15)! - valoreClienteConIntro(A, 30, 6, 0.15)!) / valoreCliente(A, 0.15)!, 0.3745);
eq("al 6% di abbandono era il 18,6%",
   155.0651 / valoreCliente(A, 0.06)!, 0.1865);
eq("zero cicli di intro valgono come nessuno sconto",
   valoreClienteConIntro(A, 30, 0, 0.06), valoreCliente(A, 0.06));

titolo("la commissione all'affiliato");
// Il 30% sul prezzo, la percentuale che gli affiliati SaaS si aspettano.
const trenta = { su: "prezzo", quota: 0.30 } as const;
eq("su A si pagano 23,97 €",  commissione(A, trenta), 23.97);
eq("su C si pagano 113,97 €", commissione(C, trenta), 113.97);
eq("ad A resta 25,93 € — il 32,5%", margineDopoCommissione(A, trenta).netto, 25.93);
eq("a B resta 23,93 € — il 20,0%",  margineDopoCommissione(B, trenta).quota, 0.1996);
eq("a C resta 66,93 € — il 17,6%",  margineDopoCommissione(C, trenta).quota, 0.1762);

titolo("la commissione che un piano regge SCENDE al crescere del piano");
// È il risultato controintuitivo: il rubinetto pesa di più sui piani grossi,
// quindi resta meno spazio per la commissione. Con una percentuale sola per
// tutto il listino si perde sul piano più caro senza accorgersene.
eq("A regge il 32,5% restando sopra il 30%", commissioneMassima(A, 0.30), 0.3250);
eq("B ne regge il 20,0%",                    commissioneMassima(B, 0.30), 0.1996);
eq("C ne regge solo il 17,6%",               commissioneMassima(C, 0.30), 0.1762);
eq("e il trial, appena il 9,9%",             commissioneMassima(TRIAL, 0.30), 0.0988);
eq("sopra il 40% C ne regge il 7,6%",        commissioneMassima(C, 0.40), 0.0762);
eq("una soglia sopra il pavimento non lascia niente", commissioneMassima(C, 0.60), 0);

titolo("la commissione sul margine non si inverte");
// Il 30% del margine: l'affiliato prende di più in euro sui piani grossi, e
// noi teniamo sempre il 70% del pavimento, su ogni riga del listino.
const sulMargine = { su: "margine", quota: 0.30 } as const;
eq("su A l'affiliato prende 14,97 €",  commissione(A, sulMargine), 14.97);
eq("su C ne prende 54,27 €",           commissione(C, sulMargine), 54.27);
eq("più che sul piano piccolo",        commissione(C, sulMargine) > commissione(A, sulMargine), true);
eq("ad A resta il 70% del pavimento",  margineDopoCommissione(A, sulMargine).netto, 34.93);
eq("a C resta il 70% del pavimento",   margineDopoCommissione(C, sulMargine).netto, 126.63);
eq("la quota tenuta è la stessa su A e su C",
   margineDopoCommissione(A, sulMargine).netto / pavimento(A).netto,
   margineDopoCommissione(C, sulMargine).netto / pavimento(C).netto);

titolo("il parco misto: 70% affiliati, 30% organico");
eq("su B il margine medio scende a 47,32 €", margineMisto(B, sulMargine, 0.70).netto, 47.321);
eq("cioè il 79% del pavimento",              margineMisto(B, sulMargine, 0.70).netto / pavimento(B).netto, 0.79);
eq("senza affiliati resta il pavimento",     margineMisto(B, sulMargine, 0).netto, pavimento(B).netto);
eq("con tutti affiliati è il margine scontato",
   margineMisto(B, sulMargine, 1).netto, margineDopoCommissione(B, sulMargine).netto);

titolo("i pack col markup decrescente: 30% alla base, meno al salire");
const PACKS: Pack[] = [
  { nome: "Ricarica 25",  valore:  25, markup: 0.30 },
  { nome: "Ricarica 50",  valore:  50, markup: 0.26 },
  { nome: "Ricarica 100", valore: 110, markup: 0.22 },
  { nome: "Ricarica 250", valore: 290, markup: 0.18 },
];
eq("il 25 si vende a 32,50 €",   prezzoPack(PACKS[0]), 32.50);
eq("il 50 a 63,00 €",            prezzoPack(PACKS[1]), 63.00);
eq("il 100 a 134,20 €",          prezzoPack(PACKS[2]), 134.20);
eq("il 250 a 342,20 €",          prezzoPack(PACKS[3]), 342.20);
eq("la scala è davvero decrescente", markupDecrescente(PACKS), true);
eq("un markup che risale viene visto",
   markupDecrescente([...PACKS, { nome: "x", valore: 400, markup: 0.25 }]), false);

titolo("quanto si guadagna, contro il listino di oggi");
eq("il 25 rende 7,50 €",    marginePack(PACKS[0]),  7.50);
eq("il 250 rende 52,20 €",  marginePack(PACKS[3]), 52.20);
eq("i quattro insieme rendono 96,90 €",
   PACKS.reduce((t, x) => t + marginePack(x), 0), 96.90);
// Oggi gli stessi quattro rendono 4 + 9 − 1 − 31 = −19 €.
eq("oggi ne renderebbero −19", 4 + 9 - 1 - 31, -19);
eq("il markup nullo non è un'offerta", marginePack({ nome: "z", valore: 100, markup: 0 }), 0);

titolo("il pack grande è ciò che tiene un cliente fermo sul suo piano");
eq("il 25 costa 1,30 € per euro di generazione", perEuroPack(PACKS[0]), 1.30);
eq("il 250 ne costa 1,18",                       perEuroPack(PACKS[3]), 1.18);
// Sul piano piccolo il markup alto fa il suo lavoro: salire costa quasi
// come ricaricare, e lo sconto che serve diventa quasi nulla.
eq("A → B: bastano 1,00 € di sconto per battere il pack piccolo",
   scontoPerBattereIlPack(A, B, PACKS[0]), 1.00);
eq("contro i 4,60 € che servirebbero col pack al 18%",
   scontoCheParaggia(A, B, 1.18), 4.60);
// Sul piano grande il markup basso lavora contro la scala: il conto non
// cambia, e i 100 € di sconto restano necessari.
eq("B → C: servono ancora 95,98 € di sconto",
   scontoPerBattereIlPack(B, C, PACKS[3]), 95.98);
eq("col markup fermo al 30% ne servirebbero 79,30",
   scontoCheParaggia(B, C, 1.30), 79.30);
eq("ma per stare sopra il 40% il massimo resta 48,23",
   scontoMassimo(C, 0.40), 48.2333);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
