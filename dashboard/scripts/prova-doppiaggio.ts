/**
 * Prove del framework «Doppia un video» (`lib/studio/doppiaggio.ts`).
 *
 * `npx tsx scripts/prova-doppiaggio.ts`. Nessun database, nessuna rete.
 *
 * I numeri delle prove sul campo vengono da un'ad vera — NØRD BODY,
 * anti-cellulite, 27,9 s, 720×1280 — analizzata il 28 agosto 2026.
 */
import {
  blocchi, durata, capienza, tenuta, fasciaCopertura, testoDentroLaFascia,
  piano, pronto, sottotitoliDoppiati, linguaValida,
  haParlato, comeCoprire, fondoLibero,
  REGIONE_TIPICA, ACCELERAZIONE_MAX, QUOTA_INVADENTE, COSTO_LIPSYNC,
  type Parola, type Voce,
} from "../lib/studio/doppiaggio";

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.005 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${n}`); }
  else { ko++; console.log(`  ✗ ${n}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);

const p = (testo: string, da: number, a: number): Parola => ({ testo, da, a });

titolo("i blocchi si spezzano al silenzio, non a un conteggio");
const parlato = [
  p("This", 0.0, 0.3), p("oil", 0.3, 0.6), p("works", 0.6, 1.0),
  // pausa di 0,8 s: qui la voce ha respirato
  p("try", 1.8, 2.1), p("it", 2.1, 2.3), p("today", 2.3, 2.9),
];
const b = blocchi(parlato);
eq("due blocchi",                b.length, 2);
eq("il primo è la prima frase",  b[0].testo, "This oil works");
eq("il secondo la seconda",      b[1].testo, "try it today");
eq("il primo dura 1 s",          durata(b[0]), 1.0);
eq("e ha 0,8 s di silenzio dopo", b[0].silenzioDopo, 0.8);
eq("l'ultimo non ha silenzio dopo", b[1].silenzioDopo, 0);
eq("una pausa breve non spezza",
   blocchi([p("a", 0, 0.3), p("b", 0.5, 0.8)]).length, 1);
eq("senza parole non ci sono blocchi", blocchi([]).length, 0);
eq("le parole vuote si scartano",
   blocchi([p("  ", 0, 0.3), p("vera", 0.4, 0.8)])[0].testo, "vera");
eq("un blocco troppo lungo si spezza comunque",
   blocchi(Array.from({ length: 40 }, (_, i) => p("x", i * 0.4, i * 0.4 + 0.35))).length > 1, true);

titolo("la capienza cambia con la lingua, ed è già misurata");
eq("in inglese 10 s reggono più parole che in tedesco",
   capienza(10, "en") > capienza(10, "de"), true);
eq("il francese sta in mezzo",
   capienza(10, "fr") > capienza(10, "de") && capienza(10, "fr") < capienza(10, "en"), true);

titolo("la tenuta: la battuta tradotta ci sta?");
const b1 = { da: 0, a: 5, testo: "x", silenzioDopo: 0 };
eq("una battuta corta ci sta",     tenuta(b1, "trois mots ici", "fr").rimedio, "sta");
eq("e non sfora",                  tenuta(b1, "trois mots ici", "fr").sforo <= 0, true);
const lunga = Array.from({ length: 40 }, () => "mot").join(" ");
eq("una battuta lunghissima va spezzata", tenuta(b1, lunga, "fr").rimedio, "spezza");
eq("con il silenzio dopo, si allunga invece",
   tenuta({ ...b1, silenzioDopo: 30 }, lunga, "fr").rimedio, "allunga");
// Uno sforo piccolo si riscrive: costa millesimi ed è testo.
const cap5 = capienza(5, "fr");
const poco = Array.from({ length: cap5 + 1 }, () => "mot").join(" ");
eq("uno sforo di una parola si stringe", tenuta(b1, poco, "fr").rimedio, "stringi");
eq("la soglia di accelerazione è dichiarata", ACCELERAZIONE_MAX, 1.08);
eq("una battuta vuota non sfora", tenuta(b1, "", "fr").parole, 0);

titolo("la fascia si dimensiona sul VECCHIO, non sul nuovo");
const f = fasciaCopertura({ da: 0.74, a: 0.92 });
eq("deborda sopra",   f.da, 0.72);
eq("e sotto",         f.a,  0.94);
eq("copre il 22%",    f.quota, 0.22);
eq("non è invadente", f.invadente, false);
eq("il testo nuovo ci sta se è più basso", testoDentroLaFascia(f, 0.10), true);
eq("non ci sta se è più alto",             testoDentroLaFascia(f, 0.30), false);
eq("una regione enorme produce una fascia invadente",
   fasciaCopertura({ da: 0.20, a: 0.80 }).invadente, true);
eq("la soglia di invadenza è un quarto",   QUOTA_INVADENTE, 0.25);
eq("la fascia non esce dal fotogramma",
   fasciaCopertura({ da: 0.0, a: 1.0 }).da >= 0 && fasciaCopertura({ da: 0.0, a: 1.0 }).a <= 1, true);
eq("una regione al contrario si raddrizza",
   fasciaCopertura({ da: 0.92, a: 0.74 }).quota, fasciaCopertura({ da: 0.74, a: 0.92 }).quota);

titolo("il passo zero: c'è una voce da doppiare?");
// I numeri misurati sull'ad vera: 75% di bassi, 0,6% di silenzio.
eq("l'ad provata NON ha parlato", haParlato({ bassi: 0.753, silenzio: 0.006 }), false);
eq("un parlato normale sì",       haParlato({ bassi: 0.20, silenzio: 0.22 }), true);
eq("una voce sopra la musica non basta: i bassi la smentiscono",
   haParlato({ bassi: 0.70, silenzio: 0.20 }), false);
eq("nemmeno un audio pieno senza pause",
   haParlato({ bassi: 0.20, silenzio: 0.01 }), false);

titolo("come si copre, deciso su quello che il video è");
eq("niente testo → non si copre niente",
   comeCoprire(null).modo, "niente");
eq("testo su una pillola → si ridisegna la pillola",
   comeCoprire({ regione: { da: 0.6, a: 0.7 }, animato: false, suFondo: true }).modo, "sostituisci");
eq("testo nudo e fermo → fascia opaca",
   comeCoprire({ regione: { da: 0.6, a: 0.7 }, animato: false, suFondo: false }).modo, "fascia");
eq("testo nudo e ANIMATO → non si copre con una fascia ferma",
   comeCoprire({ regione: { da: 0.6, a: 0.7 }, animato: true, suFondo: false }).modo, "impossibile");
eq("un testo animato SU FONDO si sostituisce lo stesso",
   comeCoprire({ regione: { da: 0.6, a: 0.7 }, animato: true, suFondo: true }).modo, "sostituisci");
const cop = comeCoprire({ regione: { da: 0.25, a: 0.72 }, animato: false, suFondo: false });
eq("e dichiara quanto fotogramma costa",
   cop.modo === "fascia" ? Math.round(cop.costoFotogramma * 100) : -1, 51);

titolo("il fondo libero è il risultato migliore: non si copre niente");
// L'ad provata: testo fra il 20% e l'80%, fondo libero il 100% del tempo.
eq("con il testo tutto sopra l'80%, il fondo è libero",
   fondoLibero([{ da: 0.20, a: 0.42 }, { da: 0.55, a: 0.73 }]), true);
eq("un testo che scende sotto lo occupa",
   fondoLibero([{ da: 0.74, a: 0.92 }]), false);
eq("senza testo il fondo è libero", fondoLibero([]), true);

titolo("il piano si guarda prima di incidere l'audio");
const voci: Voce[] = [
  { blocco: b[0], tradotto: "cette huile marche", tenuta: tenuta(b[0], "cette huile marche", "fr") },
  { blocco: b[1], tradotto: "essayez-la aujourd'hui", tenuta: tenuta(b[1], "essayez-la aujourd'hui", "fr") },
];
const pi = piano(voci, { linguaArrivo: "fr", lipSync: false });
eq("due blocchi",                     pi.blocchi, 2);
eq("senza lip-sync non costa niente", pi.costo, 0);
eq("col lip-sync costa 0,73 €",       piano(voci, { linguaArrivo: "fr", lipSync: true }).costo, 2 * COSTO_LIPSYNC);
eq("e avvisa che le labbra non seguono",
   pi.avvisi.some((a) => a.includes("labbra")), true);
eq("col lip-sync non avvisa più",
   piano(voci, { linguaArrivo: "fr", lipSync: true }).avvisi.some((a) => a.includes("labbra")), false);
eq("è pronto",                        pronto(pi), true);
const rotto = piano(
  [{ blocco: b1, tradotto: lunga, tenuta: tenuta(b1, lunga, "fr") }],
  { linguaArrivo: "fr", lipSync: true },
);
eq("un blocco che non ci sta blocca la consegna", pronto(rotto), false);
eq("e lo dice in chiaro", rotto.avvisi.some((a) => a.includes("non ci sta")), true);
eq("una fascia invadente viene dichiarata",
   piano(voci, { linguaArrivo: "fr", lipSync: true, fascia: fasciaCopertura({ da: 0.2, a: 0.8 }) })
     .avvisi.some((a) => a.includes("barra")), true);
eq("un sottotitolo più alto della fascia viene dichiarato",
   piano(voci, { linguaArrivo: "fr", lipSync: true, fascia: fasciaCopertura(REGIONE_TIPICA), altezzaTesto: 0.4 })
     .avvisi.some((a) => a.includes("più alto della fascia")), true);
eq("un piano vuoto non è pronto", pronto(piano([], { linguaArrivo: "fr" })), false);

titolo("i sottotitoli seguono il doppiaggio");
const sub = sottotitoliDoppiati(voci);
eq("uno per blocco",              sub.length, 2);
eq("portano il testo NUOVO",      sub[0].testo, "cette huile marche");
eq("e partono dove parte la voce", sub[0].da, b[0].da);
// Dove il rimedio era «allunga», la finestra si estende con la voce.
const allunga: Voce[] = [{
  blocco: { da: 0, a: 5, testo: "x", silenzioDopo: 30 },
  tradotto: lunga,
  tenuta: tenuta({ da: 0, a: 5, testo: "x", silenzioDopo: 30 }, lunga, "fr"),
}];
eq("la finestra allungata allunga anche il sottotitolo",
   sottotitoliDoppiati(allunga)[0].a > 5, true);
eq("ma non oltre il silenzio disponibile",
   sottotitoliDoppiati(allunga)[0].a <= 35, true);

titolo("una lingua inventata non passa");
eq("il francese esiste",   linguaValida("fr"), true);
eq("il klingon no",        linguaValida("kl"), false);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
