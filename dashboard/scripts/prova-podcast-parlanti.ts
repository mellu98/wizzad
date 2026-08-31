/**
 * Prove della mappa dei parlanti di un podcast
 * (`lib/studio/podcast-parlanti.ts`).
 *
 * `npx tsx scripts/prova-podcast-parlanti.ts`. Nessun database, nessuna rete.
 *
 * Il numero che queste prove tengono fermo è uno solo: **quante generazioni
 * si pagano**. Una clip per battuta costa il triplo e cambia voce a ogni
 * taglio; il piano deve dimostrare di non farlo.
 */
import {
  parole, mappaParlanti, secondiPerParole, generazioniDi, pianoPodcast, pronto, vociDiscordi,
  MIN_S, MAX_S, BUFFER_S, SCAMBI_MIN, SCAMBI_MAX,
  type Battuta,
} from "../lib/studio/podcast-parlanti";

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.005 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${n}`); }
  else { ko++; console.log(`  ✗ ${n}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);

const b = (chi: string, testo: string): Battuta => ({ chi, testo });
const rip = (n: number) => Array.from({ length: n }, () => "parola").join(" ");

titolo("le parole di una battuta");
eq("tre parole",            parole("una due tre"), 3);
eq("gli spazi non contano", parole("  una   due  "), 2);
eq("vuota vale zero",       parole("   "), 0);

titolo("la mappa tiene l'ordine di prima comparsa");
const conv: Battuta[] = [
  b("Sara", "non riuscivamo proprio a dormire in camper"),
  b("Giulia", "oh sì, avevamo lo stesso identico problema"),
  b("Sara", "e tu come l'hai risolto?"),
  b("Giulia", "con un materasso che si adatta, provato sessanta notti"),
];
const m = mappaParlanti(conv);
eq("due parlanti",            m.length, 2);
eq("Sara viene prima",        m[0].chi, "Sara");
eq("Sara ha due battute",     m[0].battute.length, 2);
eq("Giulia ne ha due",        m[1].battute.length, 2);
eq("le parole si sommano",    m[0].parole, parole(conv[0].testo) + parole(conv[2].testo));
eq("una battuta vuota si scarta", mappaParlanti([...conv, b("Marco", "  ")]).length, 2);
eq("un parlante senza nome si scarta", mappaParlanti([b("", "ciao")]).length, 0);

titolo("da parole a secondi, con la tabella che c'è già");
eq("zero parole, zero secondi", secondiPerParole(0), 0);
eq("più parole non durano meno",
   secondiPerParole(40) >= secondiPerParole(10), true);
// Il respiro sta FRA le battute: con una sola non c'è nulla in mezzo.
eq("una battuta non porta respiro",
   secondiPerParole(20, "it", 1) + BUFFER_S, secondiPerParole(20, "it", 2));
eq("tre battute portano due respiri",
   secondiPerParole(20, "it", 3) - secondiPerParole(20, "it", 1), 2 * BUFFER_S);
// L'inglese ne fa stare di più nello stesso tempo: la tabella è per lingua.
eq("l'italiano ci mette di più dell'inglese, o almeno lo stesso",
   secondiPerParole(50, "it", 1) >= secondiPerParole(50, "en", 1), true);

titolo("un parlante = una generazione, finché ci sta");
const g = generazioniDi(m[0]);
eq("Sara sta in una sola",  g.length, 1);
eq("porta tutte le sue battute", g[0].battute.length, 2);
eq("ed è dentro la finestra",    g[0].dentro, true);

titolo("il parlante logorroico si spezza — ma alla battuta");
const lungo = mappaParlanti([
  b("Ospite", rip(30)), b("Ospite", rip(30)), b("Ospite", rip(30)),
])[0];
const gl = generazioniDi(lungo);
eq("più di una generazione", gl.length > 1, true);
eq("nessuna sfora il tetto", gl.every((x) => x.secondi <= MAX_S), true);
eq("nessuna battuta si perde",
   gl.reduce((t, x) => t + x.battute.length, 0), 3);
eq("nessuna battuta si spezza a metà",
   gl.every((x) => x.battute.every((bb) => parole(bb.testo) === 30)), true);
eq("restano tutte dello stesso parlante",
   gl.every((x) => x.chi === "Ospite"), true);

titolo("una battuta sola più lunga del tetto non si può spezzare");
const enorme = generazioniDi(mappaParlanti([b("Tizio", rip(400))])[0]);
eq("resta una sola",         enorme.length, 1);
eq("ed è dichiarata lunga",  enorme[0].fuori, "lunga");
eq("quindi non è dentro",    enorme[0].dentro, false);

titolo("una battuta troppo corta è dichiarata, non nascosta");
const corta = generazioniDi(mappaParlanti([b("Tizio", "sì")])[0]);
eq("sotto il minimo",     corta[0].secondi < MIN_S, true);
eq("ed è detto perché",   corta[0].fuori, "corta");

titolo("il conto che giustifica tutto il formato");
const lunga: Battuta[] = [
  b("Sara", "non riuscivamo a dormire"), b("Giulia", "avevamo lo stesso problema"),
  b("Sara", "e allora cosa hai fatto"),  b("Giulia", "ho cambiato materasso"),
  b("Sara", "e ha funzionato davvero"),  b("Giulia", "sessanta notti di prova"),
  b("Sara", "quindi lo consigli"),       b("Giulia", "a chiunque dorma male"),
  b("Sara", "lo proviamo anche noi"),
];
const p = pianoPodcast(lunga);
eq("nove battute",                       p.seUnaPerBattuta, 9);
eq("ma due sole generazioni",            p.quante, 2);
eq("cioè meno di una per battuta",       p.quante < p.seUnaPerBattuta, true);
eq("ed è pronto",                        pronto(p), true);
eq("nessun avviso su una conversazione sana", p.avvisi.length, 0);

titolo("quello che il piano si rifiuta di far passare");
eq("un parlante solo non è un podcast",
   pianoPodcast([b("Tizio", rip(20)), b("Tizio", rip(20))]).avvisi
     .some((a) => a.includes("monologo")), true);
eq("tre volti sono tre generazioni in più",
   pianoPodcast([b("A", rip(20)), b("B", rip(20)), b("C", rip(20))]).avvisi
     .some((a) => a.includes("3 parlanti")), true);
eq(`sotto le ${SCAMBI_MIN} battute è uno scambio`,
   pianoPodcast([b("A", rip(20)), b("B", rip(20))]).avvisi
     .some((a) => a.includes("uno scambio")), true);
eq(`sopra le ${SCAMBI_MAX} esce dal formato`,
   pianoPodcast(Array.from({ length: 14 }, (_, i) => b(i % 2 ? "A" : "B", rip(6)))).avvisi
     .some((a) => a.includes("esce dal formato")), true);
eq("una battuta oltre il tetto ferma il piano",
   pronto(pianoPodcast([b("A", rip(400)), b("B", rip(20))])), false);
eq("un piano vuoto non è pronto", pronto(pianoPodcast([])), false);

titolo("la voce si ricopia identica, o il parlante spezzato cambia persona");
const voci = new Map([["Sara", "Voce femminile calda, quarant'anni, italiana, colloquiale"]]);
eq("chi non ha una voce dichiarata viene segnalato",
   vociDiscordi(p.generazioni, voci), ["Giulia"]);
eq("con tutte le voci non manca nessuno",
   vociDiscordi(p.generazioni, new Map([...voci, ["Giulia", "Voce sicura, quarant'anni"]])), []);
eq("una voce vuota vale come mancante",
   vociDiscordi(p.generazioni, new Map([...voci, ["Giulia", "   "]])), ["Giulia"]);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
