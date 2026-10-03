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
  segnale, daFotografare, angoliOrdinati, arena, arenaOrdinata,
  GIORNI_PILASTRO, GIORNI_REGGE, GIORNI_STANTIO, ADS_PER_VARCO,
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

sezione("DOVE VIVE UN ANGOLO — la ragione per cui diretti e indiretti si separano");

// Il caso che rende utile la distinzione: lo stesso angolo, letto in tre
// popolazioni diverse, e' tre consigli diversi.
{
  const a = arena({ ads_dirette: 3, ads_indirette: 2, ads_riferimento: 0, giorni_max_diretti: 40, giorni_max_indiretti: 30 });
  prova("diretti + indiretti = verita' di categoria", a.tipo === "categoria");
  prova("e dice che non distingue nessuno", a.mossa.includes("non ti distingue"));
}
{
  const a = arena({ ads_dirette: 4, ads_indirette: 0, ads_riferimento: 0, giorni_max_diretti: 50 });
  prova("solo diretti = scontro frontale", a.tipo === "posizionamento");
  prova("e nomina l'offerta, non l'ad", a.mossa.includes("offerta migliore"));
}
{
  const a = arena({ ads_dirette: 0, ads_indirette: 3, ads_riferimento: 0, giorni_max_indiretti: 45 });
  prova("solo indiretti = varco", a.tipo === "varco");
  prova("con tre ads e' solido", a.solido === true);
  prova("ed e' il primo da testare", a.mossa.includes("per primo"));
}
{
  // Un varco costruito su una sola ad vista una volta NON e' una scoperta.
  const a = arena({ ads_dirette: 0, ads_indirette: 1, ads_riferimento: 0, giorni_max_indiretti: 2 });
  prova("un'ad sola non fa un varco", a.solido === false);
  prova("e lo dichiara invece di promuoversi", a.mossa.includes("indizio"));
  // Ma una sola ad che regge da due settimane si', ed e' la stessa soglia
  // che decide `segnale()`: una prova non cambia definizione a seconda di
  // chi la guarda.
  const b = arena({ ads_dirette: 0, ads_indirette: 1, ads_riferimento: 0, giorni_max_indiretti: GIORNI_REGGE });
  prova("ma una che regge due settimane si'", b.solido === true);
  prova("e la soglia e' quella di sempre", ADS_PER_VARCO === 2);
}
{
  const a = arena({ ads_dirette: 0, ads_indirette: 0, ads_riferimento: 5, giorni_max_diretti: 0 });
  prova("solo riferimenti = fuori categoria", a.tipo === "fuori");
  prova("mai solido: non e' una prova", a.solido === false);
  prova("e distingue mestiere da argomento", a.mossa.includes("mestiere"));
}
prova("nessuna ad non inventa una lettura",
  arena({ ads_dirette: 0, ads_indirette: 0, ads_riferimento: 0 }).tipo === "vuoto");

sezione("L'ordine: prima quello che non sapevi");
{
  const ord = arenaOrdinata([
    { angolo: "prezzo",   ads_dirette: 5, ads_indirette: 3, ads_riferimento: 0, giorni_max: 60 },
    { angolo: "vergogna", ads_dirette: 0, ads_indirette: 3, ads_riferimento: 0, giorni_max_indiretti: 40, giorni_max: 40 },
    { angolo: "garanzia", ads_dirette: 4, ads_indirette: 0, ads_riferimento: 0, giorni_max_diretti: 50, giorni_max: 50 },
    { angolo: "montaggio", ads_dirette: 0, ads_indirette: 0, ads_riferimento: 9, giorni_max: 90 },
  ]).map((r) => r.angolo);
  prova("il varco solido viene per primo", ord[0] === "vergogna");
  prova("poi lo scontro frontale", ord[1] === "garanzia");
  prova("poi la verita' di categoria", ord[2] === "prezzo");
  prova("il fuori categoria chiude, anche con 90 giorni", ord[3] === "montaggio");
}
{
  // «Forse» non batte «misurato»: un varco fragile scende sotto uno scontro
  // frontale provato.
  const ord = arenaOrdinata([
    { angolo: "fragile", ads_dirette: 0, ads_indirette: 1, ads_riferimento: 0, giorni_max_indiretti: 1, giorni_max: 1 },
    { angolo: "provato", ads_dirette: 6, ads_indirette: 0, ads_riferimento: 0, giorni_max_diretti: 70, giorni_max: 70 },
  ]).map((r) => r.angolo);
  prova("un varco fragile non scavalca una prova", ord[0] === "provato");
}

sezione("LA DATA DI META È UN FATTO");
prova("con «in onda dal» dichiarato da Meta, una fotografia sola basta: 60 giorni sono un pilastro",
  segnale({ giorni: 60, avvistamenti: 1, attiva: true, certa: true }).livello === "pilastro");
prova("…e 20 giorni reggono", segnale({ giorni: 20, avvistamenti: 1, attiva: true, certa: true }).livello === "regge");
prova("senza la data di Meta, la stessa fotografia resta «da confermare»",
  segnale({ giorni: 60, avvistamenti: 1, attiva: true }).livello === "nuova");
prova("una spenta resta spenta anche con la data certa", segnale({ giorni: 60, avvistamenti: 1, attiva: false, certa: true }).livello === "spenta");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
