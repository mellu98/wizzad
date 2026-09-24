// Prove di `lib/leggi-json.ts`: una risposta che non è JSON diventa un
// errore leggibile, mai un'eccezione.
//
// `npx tsx scripts/prova-leggi-json.ts` dalla cartella dashboard.

import { leggiJson } from "../lib/leggi-json";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const risposta = (corpo: string, status: number) => new Response(corpo, { status });

async function main() {
  console.log("\nIL JSON PASSA COM'È");
  const a = await leggiJson(risposta(JSON.stringify({ ok: true, n: 3 }), 200));
  prova("ok e campi intatti", a.ok === true && a.n === 3);
  const b = await leggiJson(risposta(JSON.stringify({ ok: false, error: "budget" }), 400));
  prova("l'errore della rotta resta il suo", b.ok === false && b.error === "budget");

  console.log("\nQUELLO CHE NON È JSON DIVENTA UN ERRORE, NON UN'ECCEZIONE");
  const c = await leggiJson(risposta("An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT", 504));
  prova("timeout di Vercel → ok:false", c.ok === false);
  prova("…e dice che è un timeout", /timeout/i.test(c.error));
  const d = await leggiJson(risposta("<html>Request Entity Too Large</html>", 413));
  prova("413 → dice che è troppo grande", d.ok === false && /troppo grande/.test(d.error));
  const e = await leggiJson(risposta("<html>boom</html>", 500));
  prova("500 in HTML → errore del server", e.ok === false && /HTTP 500/.test(e.error));
  const f = await leggiJson(risposta("", 502));
  prova("corpo vuoto con errore → ok:false", f.ok === false);
  const g = await leggiJson(risposta("", 200));
  prova("corpo vuoto riuscito → ok:true", g.ok === true);

  console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
  process.exit(ko === 0 ? 0 : 1);
}
void main();
