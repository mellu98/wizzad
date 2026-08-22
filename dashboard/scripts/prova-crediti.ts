/**
 * Le prove dei conti dei crediti.
 *
 * `npx tsx scripts/prova-crediti.ts`. Nessun database: il file sotto prova è
 * puro. Qui dentro si decide cosa promettere a un cliente che sta per pagare,
 * e una promessa si verifica riproducendola.
 */

import {
  resa, ilPiuConveniente, cosaCiFai, autonomia, consiglia, abbinaIntento, plurale,
  type Pacchetto, type CostoTipo, type Intento,
} from "../lib/crediti-conti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

// Il listino vero, oggi.
const PACKS: Pacchetto[] = [
  { slug: "starter", nome: "Ricarica 25", prezzo: 29, valore: 25 },
  { slug: "media", nome: "Ricarica 50", prezzo: 59, valore: 50 },
  { slug: "grande", nome: "Ricarica 100", prezzo: 109, valore: 110 },
  { slug: "pro", nome: "Ricarica 250", prezzo: 259, valore: 290 },
];

// ─────────────────────────────────────────────────────────────
sezione("RESA DI UN PACCHETTO");

const r1 = resa({ prezzo: 29, valore: 25 });
prova("29 € per 25 € di generazione: 0,86 € per euro", r1.perEuro === 0.8621);
prova("…non è un bonus negativo, è un ricarico del 16%", r1.ricarico === 0.16);
prova("…e il «regalo» è dichiarato negativo, non nascosto", r1.regalo === -4);

const r2 = resa({ prezzo: 259, valore: 290 });
prova("259 € per 290 €: qui il regalo c'è davvero", r2.regalo === 31);
prova("…e allora non c'è ricarico da dichiarare", r2.ricarico === null);
prova("un euro rende 1,12", r2.perEuro === 1.1197);

prova("prezzo zero non è una divisione da fare", resa({ prezzo: 0, valore: 10 }).perEuro === null);

prova("il più conveniente è quello che rende di più per euro",
  ilPiuConveniente(PACKS) === "pro");
prova("listino vuoto: nessun consiglio, non il primo della lista",
  ilPiuConveniente([]) === null);

// ─────────────────────────────────────────────────────────────
sezione("COSA CI FAI — dai costi MISURATI");

// I mediani veri, da v_costo_output.
const COSTI: CostoTipo[] = [
  { tipo: "clip 6-10s", mediano: 0.72727, campioni: 91 },
  { tipo: "immagine", mediano: 0.03636, campioni: 288 },
  { tipo: "clip 11-15s", mediano: 1.09091, campioni: 11 },
  { tipo: "clip oltre 15s", mediano: 1.36364, campioni: 1 },
];

const f = cosaCiFai(50, COSTI);
prova("50 € fanno 68 clip da 6-10s", f.find((x) => x.tipo === "clip 6-10s")?.quante === 68);
prova("…e 1375 immagini", f.find((x) => x.tipo === "immagine")?.quante === 1375);
prova("un tipo misurato una volta sola NON entra: sarebbe una promessa su un caso",
  !f.some((x) => x.tipo === "clip oltre 15s"));
prova("un tipo con 11 campioni entra (soglia 10)",
  f.some((x) => x.tipo === "clip 11-15s"));
prova("si legge dal più scarso al più abbondante", f[0].quante <= f[f.length - 1].quante);

prova("un valore che non compra nemmeno una clip non promette zero clip",
  !cosaCiFai(0.5, COSTI).some((x) => x.tipo === "clip 6-10s"));
prova("…ma le immagini sì", cosaCiFai(0.5, COSTI).some((x) => x.tipo === "immagine"));
prova("senza costi misurati non si promette niente", cosaCiFai(50, []).length === 0);
prova("un mediano nullo non diventa zero né infinito",
  cosaCiFai(50, [{ tipo: "x", mediano: null, campioni: 999 }]).length === 0);

// ─────────────────────────────────────────────────────────────
sezione("IL NOME AL PLURALE");

prova("«immagine» diventa «immagini»", plurale("immagine") === "immagini");
prova("«voce» diventa «voci»", plurale("voce") === "voci");
prova("«clip» e invariabile: non diventa «clipi»",
  plurale("clip 6-10s") === "clip 6-10s");
prova("un tipo nuovo non viene storpiato: resta com'e'",
  plurale("statica singola") === "statica singola");

// ─────────────────────────────────────────────────────────────
sezione("AUTONOMIA");

const a1 = autonomia(50, 30, 10);   // 3 €/giorno
prova("50 € a 3 €/giorno durano 16 giorni", a1.giorni === 16);
prova("il ritmo è dichiarato, non solo il risultato", a1.ritmo === 3);
prova("16 giorni è «ok»", a1.livello === "ok");
prova("8 giorni è «poco»", autonomia(24, 30, 10).livello === "poco");
prova("2 giorni è «agli sgoccioli»", autonomia(6, 30, 10).livello === "agli_sgoccioli");

const fermo = autonomia(50, 0, 10);
prova("chi non consuma non ha un saldo infinito: ha giorni null", fermo.giorni === null);
prova("…ed è dichiarato «fermo», non «ok»", fermo.livello === "fermo");
prova("saldo esaurito con consumo in corso: zero giorni, non null",
  autonomia(0, 30, 10).giorni === 0);

// ─────────────────────────────────────────────────────────────
sezione("QUALE PACCHETTO CONSIGLIARE");

prova("1,5 €/giorno → servono 45 €/mese → «media» da 50",
  consiglia(PACKS, 1.5) === "media");
prova("0,5 €/giorno → 15 €/mese → il più piccolo",
  consiglia(PACKS, 0.5) === "starter");
prova("20 €/giorno → oltre il più grande → il più grande",
  consiglia(PACKS, 20) === "pro");
prova("senza ritmo non si consiglia: sarebbe una spinta a comprare travestita",
  consiglia(PACKS, 0) === null);
prova("listino vuoto: nessun consiglio", consiglia([], 5) === null);
prova("la finestra si può cambiare (una settimana invece di un mese)",
  consiglia(PACKS, 1.5, 7) === "starter");

// ─────────────────────────────────────────────────────────────
sezione("ABBINARE UN PAGAMENTO AL SUO INTENTO");

const APERTI: Intento[] = [
  { id: 1, brand: "max", pack_slug: "media", riferimento: "rif-a", creato_il: "2026-08-22T10:00:00Z" },
  { id: 2, brand: "max", pack_slug: "media", riferimento: "rif-b", creato_il: "2026-08-22T11:00:00Z" },
  { id: 3, brand: "onyx", pack_slug: "pro", riferimento: "rif-c", creato_il: "2026-08-22T11:30:00Z" },
];

const perRif = abbinaIntento(
  { brand: "max", pack_slug: "media", riferimento: "rif-a", quando: "2026-08-22T12:00:00Z" }, APERTI);
prova("col riferimento si aggancia l'intento esatto, non il più recente",
  perRif?.id === 1 && perRif.come === "riferimento");

const perIpotesi = abbinaIntento(
  { brand: "max", pack_slug: "media", riferimento: null, quando: "2026-08-22T12:00:00Z" }, APERTI);
prova("senza riferimento si prende il più recente dello stesso brand e pacchetto",
  perIpotesi?.id === 2);
prova("…e si dichiara «ipotesi», non certezza", perIpotesi?.come === "ipotesi");

prova("un brand diverso non si aggancia mai",
  abbinaIntento({ brand: "altro", pack_slug: "media", riferimento: null, quando: "2026-08-22T12:00:00Z" }, APERTI) === null);
prova("un pacchetto diverso non si aggancia mai",
  abbinaIntento({ brand: "max", pack_slug: "pro", riferimento: null, quando: "2026-08-22T12:00:00Z" }, APERTI) === null);
prova("fuori dalla finestra non si aggancia: un intento di ieri non è questo pagamento",
  abbinaIntento({ brand: "max", pack_slug: "media", riferimento: null, quando: "2026-08-23T12:00:00Z" }, APERTI) === null);
prova("un intento successivo al pagamento non lo può aver causato",
  abbinaIntento({ brand: "onyx", pack_slug: "pro", riferimento: null, quando: "2026-08-22T11:00:00Z" }, APERTI) === null);

// Un riferimento che non corrisponde a niente non deve zittire l'ipotesi:
// Whop potrebbe rimandarci un id suo invece del nostro.
const rifSconosciuto = abbinaIntento(
  { brand: "max", pack_slug: "media", riferimento: "rif-mai-visto", quando: "2026-08-22T12:00:00Z" }, APERTI);
prova("un riferimento sconosciuto ricade sull'ipotesi invece di arrendersi",
  rifSconosciuto?.id === 2 && rifSconosciuto.come === "ipotesi");

prova("nessun intento aperto: null, e il pagamento resta una riga sua",
  abbinaIntento({ brand: "max", pack_slug: "media", riferimento: null, quando: "2026-08-22T12:00:00Z" }, []) === null);

// ─────────────────────────────────────────────────────────────
console.log(`\n${ko === 0 ? "Tutte le prove passano." : `${ko} prove FALLITE su ${ok + ko}.`}`);
if (ko > 0) process.exit(1);
