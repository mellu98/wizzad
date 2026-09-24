// Prove di `lib/studio/meta-legame.ts`: il filo fra un'ad e le sue inserzioni.
//
// `npx tsx scripts/prova-meta-legame.ts` dalla cartella dashboard.

import { etichettaAd, progettoDaNomeAd, legamiProgetti } from "../lib/studio/meta-legame";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

console.log("\nL'ETICHETTA");
prova("il tag viene per primo", etichettaAd(66, "Dieci volte meno") === "J66 · Dieci volte meno");
prova("le parentesi quadre e gli spazi doppi spariscono", etichettaAd(7, " [ONYX]   bite ") === "J7 · ONYX bite");
prova("senza nome resta il tag", etichettaAd(3, "") === "J3");
prova("un nome lungo si accorcia", etichettaAd(1, "x".repeat(200)).length === "J1 · ".length + 60);

console.log("\nDAL NOME AL PROGETTO");
prova("l'etichetta torna al suo progetto", progettoDaNomeAd(etichettaAd(66, "Dieci volte meno")) === 66);
prova("anche dopo le copie di Meta", progettoDaNomeAd("J66 · Dieci volte meno - Copia 2") === 66);
prova("anche in mezzo al nome", progettoDaNomeAd("IT_broad_J12_statica") === 12);
prova("J66v2 non si indovina", progettoDaNomeAd("J66v2") === null);
prova("AJ66 e J2EE non sono tag", progettoDaNomeAd("AJ66 test") === null && progettoDaNomeAd("J2EE") === null);
prova("due tag diversi: nessun legame", progettoDaNomeAd("J12 vs J13") === null);
prova("lo stesso tag due volte vale", progettoDaNomeAd("J12 · J12 copia") === 12);
prova("senza nome: nessun legame", progettoDaNomeAd(null) === null && progettoDaNomeAd("Bite ad nuova") === null);

console.log("\nI LEGAMI");
{
  const m = legamiProgetti([
    { entity_id: "a1", level: "ad", name: "J66 · Dieci volte meno" },
    { entity_id: "a2", level: "ad", name: "J66 · Dieci volte meno - Copia" },
    { entity_id: "a3", level: "ad", name: "Vecchia ad" },
    { entity_id: "c1", level: "campaign", name: "J66 campagna" },
    { entity_id: "a4", level: "ad", name: "J70 · Ponte" },
  ]);
  prova("le inserzioni si raccolgono per progetto", m.get(66)?.join() === "a1,a2" && m.get(70)?.join() === "a4");
  prova("una campagna col tag non è un'inserzione", !(m.get(66) ?? []).includes("c1"));
  prova("un'inserzione senza tag resta fuori", m.size === 2);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
