/**
 * Le prove del rubinetto.
 *
 * `npx tsx scripts/prova-erogazione.ts`. Nessun database.
 *
 * Qui dentro si decide quanto valore regaliamo a ogni cliente ogni sette
 * giorni. Un errore da questa parte non si vede in pagina: si vede sulla
 * fattura del fornitore, un mese dopo.
 */

import {
  posizione, chiaveQuota, quota, totaleCiclo, daFare, inScadenza, contoPiano,
} from "../lib/erogazione-conti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

// I tre piani come li ha scritti il CEO.
const A = [15, 5, 5, 5];
const B = [30, 10, 10, 10];
const C = [100, 33, 33, 33];

// ─────────────────────────────────────────────────────────────
sezione("DOVE SIAMO NEL CICLO");

const p0 = posizione("2026-08-01", "2026-08-01")!;
prova("il giorno dell'attivazione è la settimana 1", p0.settimana === 1);
prova("…ciclo 0", p0.ciclo === 0);
prova("…e la quota scade al settimo giorno", p0.fineSettimana === "2026-08-08");

prova("il giorno 6 è ancora settimana 1", posizione("2026-08-01", "2026-08-07")!.settimana === 1);
prova("il giorno 7 è settimana 2", posizione("2026-08-01", "2026-08-08")!.settimana === 2);
prova("il giorno 21 è settimana 4", posizione("2026-08-01", "2026-08-22")!.settimana === 4);
prova("il giorno 27 è ancora settimana 4", posizione("2026-08-01", "2026-08-28")!.settimana === 4);

const rinnovo = posizione("2026-08-01", "2026-08-29")!;
prova("il giorno 28 riparte: ciclo 1, settimana 1", rinnovo.ciclo === 1 && rinnovo.settimana === 1);
prova("…e l'inizio ciclo si sposta di 28 giorni", rinnovo.inizioCiclo === "2026-08-29");

prova("prima dell'inizio non si eroga niente", posizione("2026-08-10", "2026-08-01") === null);

// Un anno dopo il ciclo deve ancora tornare, senza che nessuno tocchi una data.
const lontano = posizione("2026-08-01", "2027-08-01")!;
prova("un anno dopo il ciclo torna da solo", lontano.ciclo === 13 && lontano.settimana === 1);

prova("la chiave di una quota è deterministica",
  chiaveQuota(posizione("2026-08-01", "2026-08-10")!) === "2026-08-01/s2");
prova("…e cambia al ciclo dopo",
  chiaveQuota(posizione("2026-08-01", "2026-08-29")!) === "2026-08-29/s1");

// ─────────────────────────────────────────────────────────────
sezione("QUANTO SPETTA");

prova("piano A settimana 1: 15 €", quota(A, 1) === 15);
prova("piano A settimana 2: 5 €", quota(A, 2) === 5);
prova("piano C settimana 1: 100 €", quota(C, 1) === 100);
prova("settimana 5 non esiste: zero, non l'ultima ripetuta", quota(A, 5) === 0);
prova("settimana 0 non esiste", quota(A, 0) === 0);
prova("tabella vuota: zero", quota([], 1) === 0);

prova("il totale del piano A è 30 €, non 25", totaleCiclo(A) === 30);
prova("il totale del piano B è 60 €", totaleCiclo(B) === 60);
prova("il totale del piano C è 199 €, non 200", totaleCiclo(C) === 199);

// ─────────────────────────────────────────────────────────────
sezione("COSA FARE ADESSO");

const base = { inizio: "2026-08-01", oggi: "2026-08-01", settimane: A, gia: [] as string[], attivo: true };

const primo = daFare(base);
prova("all'attivazione si eroga la settimana 1",
  primo.tipo === "eroga" && primo.importo === 15);
prova("…con la sua chiave", primo.tipo === "eroga" && primo.chiave === "2026-08-01/s1");
prova("…e la scadenza è la fine della SUA settimana, non «fra 7 giorni da adesso»",
  primo.tipo === "eroga" && primo.scadeIl === "2026-08-08");

prova("erogata due volte nello stesso giorno: la seconda non fa niente",
  daFare({ ...base, gia: ["2026-08-01/s1"] }).tipo === "niente");

prova("un abbonamento non attivo non eroga",
  daFare({ ...base, attivo: false }).tipo === "niente");
prova("senza data di inizio non eroga",
  daFare({ ...base, inizio: null }).tipo === "niente");
prova("un piano senza tabella di marcia non eroga",
  daFare({ ...base, settimane: [] }).tipo === "niente");

// Il punto del modello: il cron fermo NON produce un recupero.
const saltate = daFare({ ...base, oggi: "2026-08-22", gia: ["2026-08-01/s1"] });
prova("tre settimane di cron fermo non si recuperano tutte insieme",
  saltate.tipo === "eroga" && saltate.importo === 5);
prova("…si eroga solo la settimana CORRENTE",
  saltate.tipo === "eroga" && saltate.chiave === "2026-08-01/s4");

// Il rinnovo riporta la quota grossa, senza intervento umano.
const dopoRinnovo = daFare({ ...base, oggi: "2026-08-29", gia: ["2026-08-01/s1", "2026-08-01/s2"] });
prova("al rinnovo torna la quota grossa", dopoRinnovo.tipo === "eroga" && dopoRinnovo.importo === 15);
prova("…con la chiave del ciclo nuovo",
  dopoRinnovo.tipo === "eroga" && dopoRinnovo.chiave === "2026-08-29/s1");

// ─────────────────────────────────────────────────────────────
sezione("COSA SCADE, E QUANDO");

const s = inScadenza(4.2, "2026-08-08", "2026-08-06");
prova("4,20 € che scadono fra 2 giorni", s?.importo === 4.2 && s?.giorni === 2);
prova("l'ultimo giorno: scade oggi", inScadenza(4.2, "2026-08-08", "2026-08-08")?.giorni === 0);
prova("niente da perdere: nessun avviso", inScadenza(0, "2026-08-08", "2026-08-06") === null);
prova("saldo negativo non è «in scadenza»", inScadenza(-3, "2026-08-08", "2026-08-06") === null);
prova("una data già passata non produce un avviso al contrario",
  inScadenza(4.2, "2026-08-01", "2026-08-06") === null);

// ─────────────────────────────────────────────────────────────
sezione("IL CONTO DEI TRE PIANI");

const ca = contoPiano(79.90, A);
prova("A: eroga 30 €", ca.erogato === 30);
prova("A: netto col cliente che usa tutto = 49,90 €", ca.nettoPieno === 49.9);
prova("A: netto col cliente che non genera = 79,90 €", ca.nettoVuoto === 79.9);
prova("A: margine peggiore 62%", ca.marginePeggiore === 0.6245);

const cb = contoPiano(119.90, B);
prova("B: eroga 60 €", cb.erogato === 60);
prova("B: netto pieno 59,90 €", cb.nettoPieno === 59.9);
prova("B: margine peggiore 50%", cb.marginePeggiore === 0.4996);

const cc = contoPiano(379.90, C);
prova("C: eroga 199 €", cc.erogato === 199);
prova("C: netto pieno 180,90 €", cc.nettoPieno === 180.9);
prova("C: margine peggiore 48%", cc.marginePeggiore === 0.4762);

// Un piano che regala più di quanto incassa deve dirlo, non nasconderlo.
const rotto = contoPiano(50, [30, 10, 10, 10]);
prova("un piano che eroga più del prezzo ha netto negativo", rotto.nettoPieno === -10);
prova("…e margine negativo, non zero", rotto.marginePeggiore === -0.2);
prova("prezzo zero: nessun margine da calcolare", contoPiano(0, A).marginePeggiore === null);

// ─────────────────────────────────────────────────────────────
console.log(`\n${ko === 0 ? "Tutte le prove passano." : `${ko} prove FALLITE su ${ok + ko}.`}`);
if (ko > 0) process.exit(1);
