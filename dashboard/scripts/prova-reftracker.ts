/**
 * Le prove del Brandtracker.
 *
 * `npx tsx scripts/prova-reftracker.ts`. Nessun database.
 *
 * Qui si decide quando un'ad altrui vale come PROVA e quando è solo
 * un'impressione. Sbagliare da questa parte non produce un errore: produce un
 * copione costruito su un'ad che il competitor ha spento la settimana dopo.
 */

import {
  segnale, daFotografare, angoliOrdinati,
  GIORNI_PILASTRO, GIORNI_REGGE, GIORNI_STANTIO,
} from "../lib/studio/reftracker-conti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

// ─────────────────────────────────────────────────────────────
sezione("UNA FOTOGRAFIA SOLA NON È UNA DURATA");

prova("appena aggiunta: nuova, e non è una prova",
  segnale({ giorni: 0, avvistamenti: 1, attiva: true }).livello === "nuova" &&
  segnale({ giorni: 0, avvistamenti: 1, attiva: true }).prova === false);

prova("un solo avvistamento vince anche su giorni alti (dato incoerente, non si crede)",
  segnale({ giorni: 90, avvistamenti: 1, attiva: true }).livello === "nuova");

// ─────────────────────────────────────────────────────────────
sezione("LE SOGLIE");

prova("un giorno sotto le due settimane resta un indizio",
  segnale({ giorni: GIORNI_REGGE - 1, avvistamenti: 3, attiva: true }).livello === "indizio");
prova("due settimane esatte: regge",
  segnale({ giorni: GIORNI_REGGE, avvistamenti: 3, attiva: true }).livello === "regge");
prova("sei settimane esatte: pilastro",
  segnale({ giorni: GIORNI_PILASTRO, avvistamenti: 5, attiva: true }).livello === "pilastro");
prova("«regge» e «pilastro» sono prove, «indizio» no",
  segnale({ giorni: 20, avvistamenti: 3, attiva: true }).prova === true &&
  segnale({ giorni: 60, avvistamenti: 9, attiva: true }).prova === true &&
  segnale({ giorni: 3, avvistamenti: 3, attiva: true }).prova === false);

// ─────────────────────────────────────────────────────────────
sezione("SPENTA NON È UN FALLIMENTO, DIPENDE DA QUANTO È DURATA");

prova("spenta dopo due mesi: resta una prova (ha pagato finché è girata)",
  segnale({ giorni: 60, avvistamenti: 8, attiva: false }).livello === "spenta" &&
  segnale({ giorni: 60, avvistamenti: 8, attiva: false }).prova === true);
prova("spenta dopo tre giorni: non prova niente",
  segnale({ giorni: 3, avvistamenti: 2, attiva: false }).prova === false);

// ─────────────────────────────────────────────────────────────
sezione("QUELLO CHE NON GUARDI SMETTE DI CRESCERE");

const ads = [
  { id: 1, ultima_vista: "2026-08-24", attiva: true },   // ieri
  { id: 2, ultima_vista: "2026-08-10", attiva: true },   // 15 giorni fa
  { id: 3, ultima_vista: "2026-07-01", attiva: false },  // vecchia ma spenta
  { id: 4, ultima_vista: "2026-08-18", attiva: true },   // esattamente 7 giorni
];
const stantie = daFotografare(ads, "2026-08-25").map((a) => a.id);
prova("solo quella ferma da più di una settimana", stantie.join(",") === "2");
prova("il confine è escluso: sette giorni esatti non è ancora stantio",
  !stantie.includes(4) && GIORNI_STANTIO === 7);
prova("un'ad spenta non si rifotografa: non ha più una durata da far crescere",
  !stantie.includes(3));

// ─────────────────────────────────────────────────────────────
sezione("L'ANGOLO CHE PAGA, NON QUELLO CHE SI RIPETE");

const ord = angoliOrdinati([
  { angolo: "prezzo", ads: 6, giorni_totali: 12 },
  { angolo: "dolore", ads: 2, giorni_totali: 120 },
  { angolo: "novità", ads: 2, giorni_totali: 120 },
]).map((r) => r.angolo);
prova("due ads da due mesi battono sei ads da due giorni", ord[0] === "dolore");
prova("a parità, l'ordine è stabile e dichiarato (alfabetico)", ord[1] === "novità");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
