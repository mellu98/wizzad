/**
 * Prove del catalogo dei modelli.
 *
 *   npx tsx scripts/prova-modelli.ts
 */
import { pronta, vetrina, oltreIlTetto, unisci, tettiDelPiano } from "../lib/studio/modelli";
import type { Modello } from "../lib/studio/modelli";

let ko = 0;
const ok = (c: boolean, m: string) => { if (!c) { ko++; console.log("  ✗", m); } else console.log("  ✓", m); };
const eq = (a: unknown, b: unknown, m: string) => {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) { ko++; console.log("  ✗", m, "\n      atteso", sb, "\n      reale ", sa); } else console.log("  ✓", m);
};

const M = (p: Partial<Modello> & { id: number }): Modello => ({
  brand: null, tipo: "organico", nome: `m${p.id}`, descrizione: null,
  video_url: "https://v/x.mp4", cover_url: null, fonte: null, flow: null,
  durata_s: null, tag: [], attivo: true, sort: 100, ...p,
});

console.log("\nQUANDO UNA CARD È PRONTA");
ok(pronta({ attivo: true, video_url: "https://v/a.mp4" }), "attiva e col video: pronta");
ok(!pronta({ attivo: true, video_url: null }), "attiva senza video: NON pronta — promette un modello e dà un titolo");
ok(!pronta({ attivo: true, video_url: "   " }), "video di soli spazi non è un video");
ok(!pronta({ attivo: false, video_url: "https://v/a.mp4" }), "col video ma non pubblicata: resta una bozza di chi cura");

console.log("\nLA VETRINA DI UN PIANO");
{
  const tutti = [
    M({ id: 3, sort: 10 }), M({ id: 1, sort: 20 }), M({ id: 2, sort: 10 }),
    M({ id: 4, sort: 5, video_url: null }),          // non pronta
    M({ id: 5, sort: 1, tipo: "ads" }),              // altro tipo
  ];
  eq(vetrina(tutti, "organico", null).map((m) => m.id), [2, 3, 1],
     "ordine per sort e poi per id: chi apre due volte vede le stesse card nello stesso ordine");
  eq(vetrina(tutti, "organico", 2).map((m) => m.id), [2, 3], "il tetto taglia le PRIME, non a caso");
  eq(vetrina(tutti, "ads", null).map((m) => m.id), [5], "i tipi non si mescolano");
  eq(vetrina(tutti, "organico", 0).map((m) => m.id), [], "tetto zero: nessuna card, non un errore");
  eq(vetrina(tutti, "organico", -3).map((m) => m.id), [], "tetto negativo non fa esplodere lo slice");
  ok(!vetrina(tutti, "organico", null).some((m) => m.id === 4), "le card senza video non entrano mai in vetrina");
}
{
  const stabile = [M({ id: 7, sort: 10 }), M({ id: 8, sort: 10 })];
  eq(vetrina(stabile, "organico", 1).map((m) => m.id), [7], "a parità di sort decide l'id, non l'ordine di arrivo");
  eq(vetrina([...stabile].reverse(), "organico", 1).map((m) => m.id), [7], "e non cambia se la lista arriva al contrario");
}

console.log("\nQUANTE RESTANO FUORI");
{
  const tutti = [M({ id: 1 }), M({ id: 2 }), M({ id: 3 }), M({ id: 4, video_url: null })];
  eq(oltreIlTetto(tutti, "organico", 2), 1, "tre pronte, tetto due: una fuori");
  eq(oltreIlTetto(tutti, "organico", null), 0, "nessun tetto: niente fuori");
  eq(oltreIlTetto(tutti, "organico", 10), 0, "tetto più alto delle card: niente fuori, non un numero negativo");
  eq(oltreIlTetto(tutti, "ads", 5), 0, "conta solo il tipo chiesto");
}

console.log("\nPIATTAFORMA E BRAND");
{
  const piatta = [M({ id: 1, nome: "Unboxing", descrizione: "generico" }), M({ id: 2, nome: "Testimonial" })];
  const suoi = [M({ id: 9, nome: "unboxing", brand: "onyx", descrizione: "il mio" })];
  const u = unisci(piatta, suoi);
  eq(u.length, 2, "stesso nome non produce due card");
  eq(u.find((m) => m.nome.toLowerCase() === "unboxing")?.descrizione, "il mio",
     "la card del brand vince su quella di piattaforma");
  ok(u.some((m) => m.nome === "Testimonial"), "le altre di piattaforma restano");
}
{
  const u = unisci([M({ id: 1, nome: "X" })], [M({ id: 2, nome: "X", tipo: "ads", brand: "onyx" })]);
  eq(u.length, 2, "stesso nome ma tipo diverso sono due card diverse");
}

console.log("\nTETTI DEL PIANO");
eq(tettiDelPiano({ max_modelli_organici: 15, max_modelli_ads: 5 }), { organico: 15, ads: 5 }, "i tetti si leggono dal piano");
eq(tettiDelPiano({}), { organico: null, ads: null }, "piano senza tetti = nessun limite");
eq(tettiDelPiano(null), { organico: null, ads: null }, "nessun piano = nessun limite, non zero card");

console.log(ko === 0 ? "\nTutte le prove passano.\n" : `\n${ko} prove fallite.\n`);
process.exit(ko === 0 ? 0 : 1);
