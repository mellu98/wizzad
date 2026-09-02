import { pianoSuperiore, type PianoRiga } from "../lib/piani-upgrade";

let ok = 0, ko = 0;
function prova(nome: string, cond: boolean, dettaglio?: string) {
  if (cond) { ok++; console.log("  ok ", nome); }
  else { ko++; console.log("  KO ", nome, dettaglio ? `— ${dettaglio}` : ""); }
}
const P: PianoRiga[] = [
  { slug: "beta", nome: "Beta", prezzo_mese: 0, tetto_ai: 35, attivo: true, pubblico: true },
  { slug: "piano_a", nome: "Piano A", prezzo_mese: 79.9, tetto_ai: 105, attivo: true, pubblico: true },
  { slug: "piano_b", nome: "Piano B", prezzo_mese: 119.9, tetto_ai: 210, attivo: true, pubblico: true },
  { slug: "piano_c", nome: "Piano C", prezzo_mese: 379.9, tetto_ai: 700, attivo: true, pubblico: true },
  { slug: "dev", nome: "Dev", prezzo_mese: 0, tetto_ai: 350, attivo: true, pubblico: false, gratuito: true },
  { slug: "legacy", nome: "Legacy", prezzo_mese: 0, tetto_ai: null, attivo: false, pubblico: false },
];
console.log("── il piano sopra");
prova("da A si propone B, non C", pianoSuperiore(P, "piano_a")?.slug === "piano_b");
prova("da B si propone C", pianoSuperiore(P, "piano_b")?.slug === "piano_c");
prova("da C non c'è niente sopra → null", pianoSuperiore(P, "piano_c") === null);
prova("da beta (gratis) si propone A", pianoSuperiore(P, "beta")?.slug === "piano_a");
prova("dev (privato, 350) → C, l'unico pubblico con più tetto: il piano di partenza può essere privato, quello proposto mai", pianoSuperiore(P, "dev")?.slug === "piano_c");
prova("non si propone mai un piano privato", (() => {
  const Q = [...P, { slug: "vip", nome: "VIP", prezzo_mese: 150, tetto_ai: 300, attivo: true, pubblico: false }];
  return pianoSuperiore(Q, "piano_b")?.slug === "piano_c";
})());
prova("piano ignoto → null", pianoSuperiore(P, "boh") === null);
prova("piano senza tetto → null", pianoSuperiore(P, "legacy") === null);
console.log("── il testo porta i numeri");
const s = pianoSuperiore(P, "piano_a")!;
prova("da 105 a 210 a 119,90", /da 105 a 210/.test(s.testo) && /119,90/.test(s.testo) && /Piano B/.test(s.testo), s.testo);
prova("non propone un piano più economico anche se ha più tetto", (() => {
  const Q = [...P, { slug: "x", nome: "X", prezzo_mese: 10, tetto_ai: 999, attivo: true, pubblico: true }];
  return pianoSuperiore(Q, "piano_a")?.slug === "piano_b";
})());
console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "FALLITE"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
