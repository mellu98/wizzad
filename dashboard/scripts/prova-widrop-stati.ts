// Prove di `lib/widrop-stati.ts`: come uno stato WiDrop diventa lo stato COD
// di un ordine. È la funzione che decide quando nasce il fatturato COD.
//
// `npx tsx scripts/prova-widrop-stati.ts` dalla cartella dashboard.
//
// Gli stati e le sequenze vengono dagli eventi veri (5/07–28/10/2026), non
// dai nomi: CLOSED arriva subito dopo NEW, RITIRATA prima di PARTITA.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { statoWidrop, passoCod, rigiocaStoria, type StatoCod } from "../lib/widrop-stati";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

// Ogni stato arrivato davvero, con quello che deve diventare.
const ARRIVATI: [string, StatoCod | null][] = [
  ["NEW", "pending"],
  ["WORKING", "pending"],
  ["CLOSED", "pending"],
  ["CANCELED", "cancelled"],
  ["DATI SPEDIZ. TRASMESSI A BRT", "shipped"],
  ["RITIRATA", "shipped"],
  ["PARTITA", "shipped"],
  ["ARRIVATA IN FILIALE", "shipped"],
  ["DA CONSEGNARE", "shipped"],
  ["IN CONSEGNA", "shipped"],
  ["Destin.Assente:LASCIATO AVVISO", "shipped"],
  ["ASSENTE DOPO LASCIATO AVVISO", "shipped"],
  ["RIMANDA LA CONSEGNA", "shipped"],
  ["DESTINATARIO CHIUSO", "shipped"],
  ["CHIUSO PER TURNO", "shipped"],
  ["CHIESTA CONSEGNA ALTRO INDIR.", "shipped"],
  ["CAUSA FORZA MAGGIORE", "shipped"],
  ["SCIOPERO", "shipped"],
  ["DESTINATAR.SCONOSC./INCOMPLETO", "shipped"],
  ["INDIRIZ.INESISTENTE/INCOMPLETO", "shipped"],
  ["NO_SHOW", "giacenza"],
  ["CONSEGNATA", "delivered"],
  ["RIFIUTA SENZA MOTIVAZIONE", "returned"],
  ["RIFIUTA:MERCE NON ORDINATA", "returned"],
  ["RIFIUTA:NON RICEVE C/ASSEGNO", "returned"],
  ["RESO MITTENTE", "returned"],
  ["", null],
];

console.log("\nGLI STATI ARRIVATI DAVVERO");
for (const [raw, atteso] of ARRIVATI) prova(`${raw || "(vuoto)"} → ${atteso ?? "niente"}`, statoWidrop(raw) === atteso);

console.log("\nIL FATTURATO NASCE SOLO DA UNA CONSEGNA");
prova("CLOSED è la conferma, non la consegna", statoWidrop("CLOSED") !== "delivered");
prova("RITIRATA è il ritiro del corriere, non del cliente", statoWidrop("RITIRATA") !== "delivered");
prova("«NON CONSEGNATO» non è una consegna", statoWidrop("NON CONSEGNATO") === "shipped");
prova("«MANCATA CONSEGNA» non è una consegna", statoWidrop("MANCATA CONSEGNA") === "shipped");
prova("EVASO non si traduce: nella logistica è «spedito dal magazzino»", statoWidrop("EVASO") === null);
prova("CONSEGNATO e DELIVERED sono consegne", statoWidrop("CONSEGNATO") === "delivered" && statoWidrop("delivered") === "delivered");
prova("«IN CONSEGNA» e «DA CONSEGNARE» sono viaggio", statoWidrop("IN CONSEGNA") === "shipped" && statoWidrop("DA CONSEGNARE") === "shipped");
prova("«PRESO IN CARICO» non è un reso", statoWidrop("PRESO IN CARICO") !== "returned");
prova("un rifiuto vince sulla parola consegna", statoWidrop("CONSEGNA RIFIUTATA") === "returned");

console.log("\nIL RIFIUTO È UN RESO, L'ANNULLATO NO");
prova("rifiutato alla porta: reso (il pacco è partito e torna, spedizione e rientro pagati)", statoWidrop("RIFIUTA SENZA MOTIVAZIONE") === "returned");
prova("annullato prima di partire: resta annullato (niente spedizione)", statoWidrop("CANCELED") === "cancelled" && statoWidrop("ANNULLATO") === "cancelled");
prova("spazi e minuscole non contano", statoWidrop("  closed ") === "pending");

console.log("\nUN EVENTO SU UN ORDINE");
prova("lo stesso stato non riscrive (la data resta la prima)", passoCod("shipped", "shipped") === "uguale");
prova("da consegnato a in viaggio si torna indietro", passoCod("delivered", "shipped") === "indietro");
prova("dalla giacenza a in viaggio si torna indietro", passoCod("giacenza", "shipped") === "indietro");
prova("un esito passa sopra un altro esito", passoCod("cancelled", "delivered") === "aggiorna" && passoCod("delivered", "returned") === "aggiorna");
prova("un ordine senza stato prende anche «in attesa»", passoCod(null, "pending") === "aggiorna");
prova("in viaggio → giacenza va avanti", passoCod("shipped", "giacenza") === "aggiorna");

console.log("\nLE STORIE VERE, RIGIOCATE");
const storia = (...stati: string[]) => stati.map((raw, i) => ({ raw, at: `2026-07-${String(i + 1).padStart(2, "0")}T10:00:00Z` }));
{
  const s = storia("NEW", "CLOSED", "", "", "DATI SPEDIZ. TRASMESSI A BRT", "RITIRATA", "RITIRATA", "PARTITA", "ARRIVATA IN FILIALE", "IN CONSEGNA", "CONSEGNATA", "CONSEGNATA");
  const r = rigiocaStoria(null, s);
  prova("conferma → viaggio → consegna: consegnato", r?.stato === "delivered");
  prova("la data è la PRIMA consegna, non la ripetizione", r?.dal === s[10].at);
}
{
  const r = rigiocaStoria(null, storia("NEW", "CLOSED", "", "PARTITA", "ARRIVATA IN FILIALE"));
  prova("confermato e partito, mai consegnato: in viaggio (prima era fatturato)", r?.stato === "shipped");
}
prova("confermato e basta: in attesa", rigiocaStoria(null, storia("NEW", "WORKING", "CLOSED"))?.stato === "pending");
prova("annullato alla telefonata: annullato", rigiocaStoria(null, storia("NEW", "CANCELED"))?.stato === "cancelled");
prova("annullato e poi NEW di nuovo: resta annullato", rigiocaStoria(null, storia("NEW", "CANCELED", "NEW"))?.stato === "cancelled");
prova("assente → giacenza → reso: reso", rigiocaStoria(null, storia("PARTITA", "Destin.Assente:LASCIATO AVVISO", "ASSENTE DOPO LASCIATO AVVISO", "NO_SHOW", "RESO MITTENTE"))?.stato === "returned");
prova("giacenza e poi di nuovo in viaggio: resta giacenza", rigiocaStoria(null, storia("PARTITA", "NO_SHOW", "IN CONSEGNA"))?.stato === "giacenza");
prova("rifiutato e il pacco torna indietro: resta reso", rigiocaStoria(null, storia("IN CONSEGNA", "RIFIUTA SENZA MOTIVAZIONE", "PARTITA", "ARRIVATA IN FILIALE"))?.stato === "returned");
{
  const s = storia("PARTITA", "RIFIUTA SENZA MOTIVAZIONE", "RESO MITTENTE");
  const r = rigiocaStoria(null, s);
  prova("rifiutato e poi reso al mittente: un reso solo, datato al rifiuto", r?.stato === "returned" && r?.dal === s[1].at);
}
prova("rifiutato e consegnato al secondo giro: consegnato", rigiocaStoria(null, storia("RIFIUTA SENZA MOTIVAZIONE", "IN CONSEGNA", "CONSEGNATA"))?.stato === "delivered");
{
  const s = storia("CANCELED", "CONSEGNATA", "CANCELED");
  const r = rigiocaStoria(null, s);
  prova("l'ultimo esito vince, con la sua data", r?.stato === "cancelled" && r?.dal === s[2].at);
}
prova("solo stati vuoti: niente da dire", rigiocaStoria(null, storia("", "", "")) === null);
prova("dall'ordine com'è: un «consegnato» sbagliato non si corregge da solo (serve il ricalcolo)", rigiocaStoria("delivered", storia("NEW", "CLOSED", "PARTITA")) === null);

// Le copie: il webhook non può importare da dashboard/, il ricalcolo è SQL.
console.log("\nLE COPIE DICONO LA STESSA COSA");
const radice = join(__dirname, "..", "..");
const blocco = (testo: string, da: string, a: string): string[] => {
  const out: string[] = [];
  let i = testo.indexOf(da);
  while (i >= 0) {
    const j = testo.indexOf(a, i);
    if (j < 0) break;
    out.push(testo.slice(i + da.length, j).trim().replace(/,$/, ""));
    i = testo.indexOf(da, j);
  }
  return out;
};
{
  const lib = readFileSync(join(radice, "dashboard/lib/widrop-stati.ts"), "utf8");
  const hook = readFileSync(join(radice, "supabase/functions/widrop-webhook/index.ts"), "utf8");
  const [a] = blocco(lib, "// <stati-widrop>", "// </stati-widrop>");
  const [b] = blocco(hook, "// <stati-widrop>", "// </stati-widrop>");
  prova("il webhook ha il blocco degli stati", !!b && b.length > 200);
  prova("il blocco del webhook è identico a quello della libreria", !!a && a === b);
  prova("il webhook non ha più la vecchia traduzione", !/CLOSED\|EVASO/.test(hook) && !/function mapStatus/.test(hook));
}
{
  const sql = readFileSync(join(radice, "supabase/data/widrop-ricalcolo.sql"), "utf8");
  const tabelle = blocco(sql, "with traduzione(raw, stato) as (values", "\n),");
  prova("il ricalcolo ha la traduzione nei tre passi", tabelle.length === 3);
  prova("le tre traduzioni sono identiche", tabelle.every((t) => t === tabelle[0]));
  const righe = [...(tabelle[0] ?? "").matchAll(/\('([^']+)',\s*'([a-z]+)'\)/g)].map((m) => [m[1], m[2]] as const);
  prova("ogni stato arrivato è nella traduzione SQL", ARRIVATI.filter(([r]) => r).every(([r]) => righe.some(([x]) => x === r.toUpperCase())));
  prova("ogni riga SQL è maiuscola (si confronta con upper(trim(...)))", righe.length > 0 && righe.every(([x]) => x === x.toUpperCase()));
  const sbagliate = righe.filter(([x, s]) => statoWidrop(x) !== s);
  prova(`ogni riga SQL traduce come la libreria${sbagliate.length ? ` — diverse: ${sbagliate.map(([x]) => x).join(", ")}` : ""}`, sbagliate.length === 0);
  const rigiochi = blocco(sql, "-- <rigioco>", "-- </rigioco>");
  prova("il rigioco è uguale nei tre passi", rigiochi.length === 3 && rigiochi.every((r) => r === rigiochi[0]));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
