/**
 * Le prove dei conti del costo.
 *
 * Si esegue con `npx tsx scripts/prova-costi.ts`. Nessun database: il file
 * sotto prova è puro, e questo è il motivo per cui esiste separato dalle
 * query — un numero che decide un prezzo si verifica riproducendolo.
 */

import {
  prezzoValido, costoDaCrediti, solidita, abbina, verdetto, allarmeMargine, csv, num,
  type PrezzoUnitario, type RigaCosto,
} from "../lib/costi-conti";

let ok = 0, ko = 0;
function prova(nome: string, condizione: boolean) {
  if (condizione) { ok++; console.log(`  ✓ ${nome}`); }
  else { ko++; console.log(`  ✗ ${nome}`); }
}
function sezione(t: string) { console.log(`\n${t}`); }

// ─────────────────────────────────────────────────────────────
sezione("PREZZO VALIDO IN UNA DATA");

const LISTINO: PrezzoUnitario[] = [
  { prezzo_eur: 0.005, valid_from: "2026-01-01", valid_to: "2026-06-30" },
  { prezzo_eur: 0.0045, valid_from: "2026-07-01", valid_to: null },
];

prova("dentro la prima finestra vale il prezzo vecchio",
  prezzoValido(LISTINO, "2026-03-15") === 0.005);
prova("il giorno del cambio vale già il nuovo",
  prezzoValido(LISTINO, "2026-07-01") === 0.0045);
prova("l'ultimo giorno del vecchio vale ancora il vecchio",
  prezzoValido(LISTINO, "2026-06-30") === 0.005);
prova("una riga aperta (valid_to null) vale anche fra un anno",
  prezzoValido(LISTINO, "2027-12-31") === 0.0045);
prova("prima dell'inizio del listino non c'è prezzo, non c'è zero",
  prezzoValido(LISTINO, "2025-11-30") === null);
prova("listino vuoto: null",
  prezzoValido([], "2026-03-15") === null);

// Il buco fra due finestre è un buco dichiarato: se nessuno ha scritto il
// prezzo di quel periodo, il costo di quel periodo non lo sappiamo.
const CON_BUCO: PrezzoUnitario[] = [
  { prezzo_eur: 0.005, valid_from: "2026-01-01", valid_to: "2026-03-31" },
  { prezzo_eur: 0.004, valid_from: "2026-06-01", valid_to: null },
];
prova("in un buco fra due finestre non si inventa il prezzo",
  prezzoValido(CON_BUCO, "2026-04-15") === null);

// Il passato non si riscrive: aggiungere il prezzo di oggi non tocca ieri.
const DOPO_RITOCCO = [...LISTINO, { prezzo_eur: 0.009, valid_from: "2026-09-01", valid_to: null }];
prova("un prezzo nuovo non ri-prezza il passato",
  prezzoValido(DOPO_RITOCCO, "2026-03-15") === 0.005);
prova("…e vale da quando è stato dichiarato",
  prezzoValido(DOPO_RITOCCO, "2026-09-02") === 0.009);

// ─────────────────────────────────────────────────────────────
sezione("CREDITI → EURO");

prova("8 crediti a 0,0045 = 0,036 €", costoDaCrediti(8, 0.0045) === 0.036);
prova("160 crediti (clip da 8s) = 0,72 €", costoDaCrediti(160, 0.0045) === 0.72);
prova("senza prezzo il costo è null, NON i crediti",
  costoDaCrediti(160, null) === null);
prova("senza crediti il costo è null, non zero",
  costoDaCrediti(null, 0.0045) === null);
prova("zero crediti è zero euro, ed è un fatto diverso da «non lo so»",
  costoDaCrediti(0, 0.0045) === 0);

// ─────────────────────────────────────────────────────────────
sezione("QUANTA PARTE È IPOTESI");

const MISTO: RigaCosto[] = [
  { costo_eur: 0.72, fonte_costo: "listino" },
  { costo_eur: 0.72, fonte_costo: "listino" },
  { costo_eur: 0.5, fonte_costo: "stima" },
  { costo_eur: 0, fonte_costo: "nessuna" },
];
const s = solidita(MISTO);
prova("il totale somma reale e stimato", s.totale === 1.94);
prova("il reale è solo listino e fornitore", s.reale === 1.44);
prova("lo stimato è a parte", s.stimato === 0.5);
prova("la quota reale è dichiarata", s.quotaReale === 0.7423);
prova("le righe stimate si contano", s.righeStimate === 1);
prova("una riga «nessuna» non è una stima", s.righe === 4 && s.righeStimate === 1);

const TUTTO_STIMA = solidita([{ costo_eur: 2, fonte_costo: "stima" }]);
prova("tutto stimato: quota reale 0, non null", TUTTO_STIMA.quotaReale === 0);
prova("niente da pesare: quota null, non 1",
  solidita([]).quotaReale === null);

// ─────────────────────────────────────────────────────────────
sezione("RICONCILIAZIONE — ABBINAMENTO");

const FATTURA = [
  { external_id: "task-1", importo: 0.04 },
  { external_id: "task-2", importo: 0.72 },
  { external_id: "task-ignoto", importo: 0.6 },
];
const NOSTRE = [
  { external_id: "task-1", spend_id: 1, job_id: 11, costo_eur: 0.036 },
  { external_id: "task-2", spend_id: 2, job_id: 12, costo_eur: 0.72 },
  { external_id: "task-3", spend_id: 3, job_id: 13, costo_eur: 0.36 },
];
const a = abbina(FATTURA, NOSTRE);
prova("due righe si agganciano", a.agganciate.length === 2);
prova("la riga che il sistema non conosce è orfana",
  a.orfane.length === 1 && a.orfane[0].external_id === "task-ignoto");
prova("la nostra generazione che la fattura non ha è dichiarata",
  a.senzaFattura.length === 1 && a.senzaFattura[0].spend_id === 3);
prova("l'abbinata porta i due importi affiancati",
  a.agganciate[0].fattura === 0.04 && a.agganciate[0].nostro === 0.036);

// Senza chiave non si aggancia: l'alternativa sarebbe abbinare sull'importo,
// e due clip da 60 centesimi si scambierebbero senza che nessuno lo veda.
const SENZA_ID = abbina(
  [{ external_id: null, importo: 0.6 }],
  [{ external_id: null, spend_id: 9, job_id: null, costo_eur: 0.6 }],
);
prova("una riga di fattura senza id resta orfana", SENZA_ID.orfane.length === 1);
prova("…e la nostra resta senza fattura", SENZA_ID.senzaFattura.length === 1);
prova("nessun aggancio inventato sull'importo", SENZA_ID.agganciate.length === 0);

// ─────────────────────────────────────────────────────────────
sezione("RICONCILIAZIONE — VERDETTO");

prova("scarto 2% chiude", verdetto(102, 100).stato === "chiusa");
prova("scarto 4% no", verdetto(104, 100).stato === "fuori_soglia");
prova("esattamente il 3% chiude (la soglia è il limite, non il primo scarto)",
  verdetto(103, 100).stato === "chiusa");
prova("contare più del fornitore è «sovrastimiamo»",
  verdetto(110, 100).verso === "sovrastimiamo");
prova("contare meno è «sottostimiamo» — è il verso che brucia margine",
  verdetto(90, 100).verso === "sottostimiamo");
prova("lo scarto sotto soglia è comunque calcolato",
  verdetto(102, 100).scarto === 0.02);
prova("senza totale del fornitore la riconciliazione resta aperta",
  verdetto(100, null).stato === "aperta");
prova("…e non produce uno scarto finto", verdetto(100, null).scarto === null);
prova("fornitore a zero non è una divisione da fare",
  verdetto(100, 0).stato === "aperta");
prova("una soglia più stretta si può chiedere",
  verdetto(102, 100, 0.01).stato === "fuori_soglia");

// ─────────────────────────────────────────────────────────────
sezione("ALLARME MARGINE");

prova("metà del canone in generazione: attenzione",
  allarmeMargine("x", 40, 79.9).livello === "attenzione");
prova("un decimo del canone: ok",
  allarmeMargine("x", 8, 79.9).livello === "ok");
prova("costa più di quanto paga: in perdita",
  allarmeMargine("x", 90, 79.9).livello === "in_perdita");
prova("esattamente il canone è già perdita (non ci guadagni niente)",
  allarmeMargine("x", 79.9, 79.9).livello === "in_perdita");
prova("un account senza canone che consuma non è «ok»: è il costo della prova",
  allarmeMargine("x", 12, null).livello === "senza_ricavo");
prova("…e la sua quota è null, non zero",
  allarmeMargine("x", 12, null).quota === null);
prova("un account senza canone che non consuma non allarma nessuno",
  allarmeMargine("x", 0, null).livello === "ok");
prova("la soglia si può alzare",
  allarmeMargine("x", 40, 79.9, 0.8).livello === "ok");
prova("la quota è dichiarata, non solo il livello",
  allarmeMargine("x", 40, 80).quota === 0.5);

// ─────────────────────────────────────────────────────────────
sezione("CSV");

const testo = csv(["tipo", "costo"], [["clip 6-10s", "0,72"], ['un "modello"', "1,00"]]);
prova("le intestazioni sono citate", testo.startsWith('"tipo";"costo"'));
prova("le virgolette interne si raddoppiano", testo.includes('"un ""modello"""'));
prova("le righe finiscono con CRLF", testo.split("\r\n").length === 3);

const conVirgola = csv(["a"], [["uno, due"]]);
prova("una virgola nel testo non spezza la colonna",
  conVirgola.split("\r\n")[1] === '"uno, due"');

prova("i numeri escono con la virgola decimale", num(0.7259) === "0,7259");
prova("null resta vuoto, non diventa zero", num(null) === "");
prova("zero resta zero", num(0) === "0,0000");
prova("i decimali si scelgono", num(0.7259, 2) === "0,73");

// ─────────────────────────────────────────────────────────────
console.log(`\n${ko === 0 ? "Tutte le prove passano." : `${ko} prove FALLITE su ${ok + ko}.`}`);
if (ko > 0) process.exit(1);
