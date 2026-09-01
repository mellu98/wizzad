/**
 * Prove del prezzo dei crediti e del confronto fra piani
 * (`lib/crediti-prezzo.ts`).
 *
 * `npx tsx scripts/prova-crediti-prezzo.ts`. Nessun database, nessuna rete.
 *
 * Il numero che queste prove tengono fermo è uno: **quando un piano superiore
 * si ripaga davvero**. È l'unico punto del prodotto in cui il sistema consiglia
 * al cliente di spendere di più, e un consiglio del genere o è aritmetica
 * verificabile o è una spinta a comprare travestita da consiglio.
 */
import {
  prezzoPack, ricarico, volumeCoerente, confrontaPiani, rigaRisparmio,
  perche, giorniAllaFine, ritmoSettimana, CICLI_ANNO,
  type Pack, type Piano,
} from "../lib/crediti-prezzo";

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.005 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${n}`); }
  else { ko++; console.log(`  ✗ ${n}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);

// Un listino con lo sconto a volume fatto bene: il costo per euro generato
// scende al crescere del pacchetto.
const PACKS: Pack[] = [
  { slug: "s", nome: "Starter", prezzo_eur: 29, valore_eur: 25 },
  { slug: "m", nome: "Medio", prezzo_eur: 99, valore_eur: 90 },
  { slug: "l", nome: "Grande", prezzo_eur: 249, valore_eur: 240 },
];

const BASE: Piano = { slug: "a", nome: "Base", prezzo_mese: 97, sconto_crediti: 0 };
const PRO: Piano = { slug: "b", nome: "Pro", prezzo_mese: 197, sconto_crediti: 0.10 };
const TOP: Piano = { slug: "c", nome: "Studio", prezzo_mese: 397, sconto_crediti: 0.20 };

titolo("il prezzo con lo sconto del piano");
const senza = prezzoPack(PACKS[1]);
eq("senza piano si paga il listino", senza.finale, 99);
eq("e non si risparmia niente",      senza.risparmio, 0);
const con = prezzoPack(PACKS[1], PRO.sconto_crediti);
eq("col 10% si pagano 89,10",        con.finale, 89.10);
eq("e il risparmio è dichiarato",    con.risparmio, 9.90);
eq("il costo per euro generato scende",
   con.perEuroGenerato! < senza.perEuroGenerato!, true);
eq("uno sconto negativo non aumenta il prezzo", prezzoPack(PACKS[1], -0.5).finale, 99);
eq("uno sconto assurdo si taglia",             prezzoPack(PACKS[1], 5).sconto, 0.95);
eq("un pacchetto senza valore non ha prezzo unitario",
   prezzoPack({ ...PACKS[0], valore_eur: 0 }).perEuroGenerato, null);

titolo("il ricarico: negativo vuol dire che stiamo regalando");
eq("29 su 25 è un ricarico del 16%", ricarico(PACKS[0]), 0.16);
eq("249 su 240 è più magro",         ricarico(PACKS[2])! < ricarico(PACKS[0])!, true);
eq("un pacchetto che dà più di quanto costa è in perdita",
   ricarico({ slug: "x", nome: "x", prezzo_eur: 50, valore_eur: 60 })! < 0, true);
eq("senza valore non c'è ricarico",  ricarico({ slug: "x", nome: "x", prezzo_eur: 50, valore_eur: 0 }), null);

titolo("lo sconto a volume deve scendere, o insegna a comprare piccolo");
eq("il listino di prova regge",      volumeCoerente(PACKS).ok, true);
// Il caso che nessun cliente scopre da solo: il pacchetto grande costa di piu'
// all'unita'.
const storto = [...PACKS, { slug: "xl", nome: "XL", prezzo_eur: 600, valore_eur: 500 }];
eq("un pacchetto grande più caro all'unità si vede", volumeCoerente(storto).ok, false);
eq("e viene nominato",
   volumeCoerente(storto).rilievi[0].includes("XL"), true);
eq("l'ordine non dipende da come sono elencati",
   volumeCoerente([...storto].reverse()).ok, false);
eq("un listino con un pacchetto solo regge sempre",
   volumeCoerente([PACKS[0]]).ok, true);
eq("i pacchetti senza prezzo non entrano nel controllo",
   volumeCoerente([{ slug: "z", nome: "z", prezzo_eur: 0, valore_eur: 0 }]).ok, true);

titolo("conviene salire di piano? dipende da quanto consumi");
// A 20 € al mese, il 10% vale 24 € l'anno e il canone in piu' ne costa 1.304.
const poco = confrontaPiani(BASE, [PRO, TOP], 20)!;
eq("due piani a confronto",      poco.length, 2);
eq("nessuno dei due si ripaga",  poco.every((c) => !c.conviene), true);
eq("il canone in più è su 13,04 cicli l'anno",
   poco.find((c) => c.piano.slug === "b")!.canoneInPiu, Math.round((197 - 97) * CICLI_ANNO * 100) / 100);
// A 1.500 € al mese vince il piano DI MEZZO, non quello piu' caro: il 20% del
// top vale 3.600 € l'anno e il suo canone in piu' ne costa 3.913. E' il caso
// che rende la funzione utile — «sali al massimo» sarebbe stato un consiglio
// che non serviva calcolare.
const tanto = confrontaPiani(BASE, [PRO, TOP], 1500)!;
eq("a questo ritmo vince il piano di mezzo", tanto[0].piano.slug, "b");
eq("ed è dichiarato conveniente",            tanto[0].conviene, true);
eq("il piano più caro NON si ripaga",        tanto[1].conviene, false);
eq("l'ordine è per netto",                   tanto[0].netto >= tanto[1].netto, true);
eq("il risparmio è il consumo annuo per il delta di sconto",
   tanto[0].rispamioCrediti, 1500 * 12 * 0.10);
// Raddoppiando il consumo, il sorpasso avviene: e' il momento in cui il
// consiglio cambia da solo, senza che nessuno tocchi il listino.
const tantissimo = confrontaPiani(BASE, [PRO, TOP], 3000)!;
eq("a 3.000 al mese passa avanti il top",    tantissimo[0].piano.slug, "c");
eq("e si ripagano tutti e due",              tantissimo.every((c) => c.conviene), true);

titolo("la soglia: non «non conviene», ma «da quanto conviene»");
const s = poco.find((c) => c.piano.slug === "b")!;
eq("la soglia esiste",              s.soglia != null, true);
eq("ed è il pareggio", Math.abs((s.soglia! * 12 * 0.10) - s.canoneInPiu) < 0.5, true);
eq("sopra la soglia conviene davvero",
   confrontaPiani(BASE, [PRO], s.soglia! + 10)![0].conviene, true);
eq("sotto no",
   confrontaPiani(BASE, [PRO], s.soglia! - 10)![0].conviene, false);
// Senza un delta di sconto non ci si arriva spendendo di piu'.
eq("un piano senza sconto migliore non ha soglia",
   confrontaPiani(PRO, [{ ...TOP, sconto_crediti: 0.10 }], 500)![0].soglia, null);

titolo("senza ritmo non si consiglia niente");
eq("nessun ritmo, nessun confronto", confrontaPiani(BASE, [PRO], null), null);
eq("ritmo zero nemmeno",             confrontaPiani(BASE, [PRO], 0), null);
eq("e nessuna riga in pagina",       rigaRisparmio(null), null);
// «Non lo so» e «non conviene» non sono la stessa risposta: la seconda non si
// puo' mostrare al posto della prima.
eq("il piano attuale non si confronta con se stesso",
   confrontaPiani(PRO, [PRO, TOP], 500)!.length, 1);

titolo("la riga che va in pagina");
eq("quando conviene, dice quanto resta in tasca",
   rigaRisparmio(tanto)!.includes("in tasca"), true);
eq("e nomina il piano",
   rigaRisparmio(tanto)!.includes("Pro"), true);
eq("e a ritmo doppio nomina quello sopra",
   rigaRisparmio(tantissimo)!.includes("Studio"), true);
eq("quando non conviene, dice da quanto converrebbe",
   rigaRisparmio(poco)!.includes("in su"), true);
eq("senza soglia e senza convenienza non si scrive niente",
   rigaRisparmio(confrontaPiani(PRO, [{ ...TOP, sconto_crediti: 0.10 }], 500)), null);

titolo("perché una generazione non parte: due bottoni diversi");
eq("i crediti finiti mandano a ricaricare", perche("saldo", 2, 5).dove, "/crediti");
eq("e lo dicono in chiaro",
   perche("saldo", 2, 5).testo.includes("Alzare il tetto non serve"), true);
eq("il tetto manda ai motori",              perche("tetto", 2, 5).dove, "/studio/motori");
eq("e dice quanto manca",                   perche("tetto", 2, 5).testo.includes("3.00"), true);

titolo("quanto dura il pool della settimana");
// Il ritmo si misura sui giorni TRASCORSI: a martedi' su sette giorni direbbe
// che il pool dura un mese.
eq("martedì, 20 € spesi in 2 giorni → 10 al giorno", ritmoSettimana(20, 2), 10);
eq("con zero giorni non c'è ritmo",                  ritmoSettimana(20, 0), null);
eq("50 € di residuo a 10 al giorno durano 5 giorni", giorniAllaFine(50, 10), 5);
eq("senza ritmo non si dice «mai»",                  giorniAllaFine(50, 0), null);
eq("residuo zero finisce oggi",                      giorniAllaFine(0, 10), 0);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
