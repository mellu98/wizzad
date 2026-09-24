// Prove di `lib/studio/sostituisci-conti.ts`: dove nascono le scene nuove
// quando sostituiscono le vecchie.
//
// `npx tsx scripts/prova-sostituisci.ts` dalla cartella dashboard.

import { offsetSostituzione } from "../lib/studio/sostituisci-conti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

/** Simula i tre passi e dice se l'indice unico sarebbe stato violato. */
function simula(vecchi: number[], nuovi: number[]): boolean {
  const off = offsetSostituzione(vecchi, nuovi);
  const occupati = new Set(vecchi);
  // 1. le nuove nascono accanto alle vecchie
  for (const n of nuovi) { if (occupati.has(n + off)) return false; occupati.add(n + off); }
  // 2. le vecchie se ne vanno
  for (const v of vecchi) occupati.delete(v);
  // 3. le nuove tornano al loro posto, in qualunque ordine
  for (const n of [...nuovi].reverse()) {
    occupati.delete(n + off);
    if (occupati.has(n)) return false;
    occupati.add(n);
  }
  return true;
}

console.log("\nUN PROGETTO VUOTO NON PAGA IL RIORDINO");
prova("nessuna scena vecchia → offset zero", offsetSostituzione([], [1, 2, 3]) === 0);

console.log("\nL'INDICE UNICO NON SI TOCCA MAI");
prova("stesse posizioni (1..5 → 1..5)", simula([1, 2, 3, 4, 5], [1, 2, 3, 4, 5]));
prova("copione più lungo (3 → 40)", simula([1, 2, 3], Array.from({ length: 40 }, (_, i) => i + 1)));
prova("copione più corto (40 → 3)", simula(Array.from({ length: 40 }, (_, i) => i + 1), [1, 2, 3]));
prova("vecchie con buchi e indici alti", simula([2, 7, 900], [1, 2, 3, 4]));
prova("nuove che partono da zero", simula([1, 2], [0, 1, 2, 3]));
prova("l'offset supera sia le vecchie sia le nuove",
  offsetSostituzione([5], [1, 2, 3, 2000]) > 2000 && offsetSostituzione([3000], [1]) > 3000);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
