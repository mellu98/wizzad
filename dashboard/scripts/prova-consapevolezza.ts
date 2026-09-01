/**
 * Le prove di consapevolezza e sofisticazione.
 *
 * `npx tsx scripts/prova-consapevolezza.ts`. Nessun database.
 *
 * Qui si decide il COMPITO di un'ad. Sbagliare da questa parte non produce un
 * errore: produce un'ad che gira, spende e non converte — e un rapporto che
 * dice «creatività debole» quando il difetto era che parlava a qualcuno che
 * non era lì.
 */

import {
  LIVELLI, STADI, livelloById, stadioByN, briefing, ordineLivelli,
  stadioDaMercato, ADS_PER_LEGGERE,
} from "../lib/studio/consapevolezza";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

sezione("I CINQUE LIVELLI");
prova("sono cinque e in ordine", LIVELLI.length === 5 && LIVELLI.every((l, i) => l.n === i + 1));
prova("ognuno ha UN lavoro, non tre", LIVELLI.every((l) => l.lavoro.length > 0 && !l.lavoro.includes(" e poi ")));
prova("ognuno dichiara cosa si rompe", LIVELLI.every((l) => l.errore.length > 20));
// Volume e intenzione sono inversi: e' la ragione per cui «quale livello
// per primo» e' una domanda vera e non una preferenza.
prova("l'ignaro ha volume alto e intenzione bassa",
  livelloById("ignaro")?.volume === "alto" && livelloById("ignaro")?.intento === "basso");
prova("il pronto ha volume basso e intenzione alta",
  livelloById("pronto")?.volume === "basso" && livelloById("pronto")?.intento === "alto");

sezione("I CINQUE STADI");
prova("sono cinque", STADI.length === 5);
prova("il terzo sposta sul meccanismo", (stadioByN(3)?.mossa ?? "").toUpperCase().includes("MECCANISMO"));
// L'errore tipico di ogni stadio e' giocare quello prima: e' la cosa che
// rende utile la scala, e va scritta.
prova("il terzo vieta di alzare ancora la promessa",
  (stadioByN(3)?.errore ?? "").includes("promessa"));
prova("il quinto smette di parlare del prodotto",
  (stadioByN(5)?.mossa ?? "").includes("LUI") || (stadioByN(5)?.mossa ?? "").includes("identificazione"));

sezione("LA COMBINAZIONE — la distanza si paga");
{
  // Il caso piu' caro che esista: ignaro in un mercato stanco.
  const peggio = briefing("ignaro", 5)!;
  prova("ignaro × stadio 5 e' difficolta' alta", peggio.difficolta === "alta");
  prova("e manda al formato lungo, non a una statica", (peggio.nota ?? "").includes("lungo"));

  // Il caso facile: chi vuole gia' comprare in un mercato giovane.
  const facile = briefing("pronto", 1)!;
  prova("pronto × stadio 1 e' difficolta' bassa", facile.difficolta === "bassa");
  prova("ma dichiara che e' una casella piccola", (facile.nota ?? "").includes("piccola"));

  // Le due coordinate si SOMMANO: alzare lo stadio a parita' di livello
  // peggiora, e abbassare il livello a parita' di stadio peggiora.
  const a = briefing("problema", 2)!, b = briefing("problema", 5)!;
  prova("a parita' di livello, lo stadio alto costa di piu'",
    ["bassa", "media"].includes(a.difficolta) && b.difficolta === "alta");
  const c = briefing("prodotto", 3)!, d = briefing("ignaro", 3)!;
  prova("a parita' di stadio, il livello lontano costa di piu'",
    c.difficolta !== "alta" && d.difficolta === "alta");

  prova("il compito unisce il lavoro del livello e la mossa dello stadio",
    peggio.compito.includes(peggio.livello.lavoro) && peggio.compito.includes(peggio.stadio.mossa));
  prova("una casella inesistente non viene inventata", briefing("ignaro", 9) === null);
}

sezione("L'ORDINE DEI LIVELLI — lo decide il mercato, non la preferenza");
{
  const giovane = ordineLivelli(1).map((x) => x.livello.id);
  const maturo = ordineLivelli(4).map((x) => x.livello.id);
  prova("in un mercato giovane si parte dal problema", giovane[0] === "problema");
  prova("in un mercato maturo si parte dalla soluzione", maturo[0] === "soluzione");
  prova("i due ordini sono diversi davvero", giovane.join() !== maturo.join());
  prova("l'ignaro non e' mai il primo", giovane[0] !== "ignaro" && maturo[0] !== "ignaro");
  prova("tutti e cinque compaiono una volta sola",
    new Set(maturo).size === 5 && maturo.length === 5);
  prova("il primo porta il perche', non un'etichetta", ordineLivelli(4)[0].perche.length > 40);
}

sezione("LO STADIO SI LEGGE DAI CONCORRENTI");
{
  // La regola che tiene onesto tutto: poche ads lette = nessuna lettura.
  const poche = stadioDaMercato(3, 2, 2);
  prova("sotto la soglia non si dichiara uno stadio", poche.stadio === null);
  prova("e non si spaccia per certo", poche.certa === false);
  prova("e dice cosa fare per saperlo", poche.perche.includes("Brandtracker"));
  prova("la soglia e' dichiarata", ADS_PER_LEGGERE === 6);

  // Nessuno spiega il come, pochi angoli: categoria giovane.
  prova("nessun meccanismo e pochi angoli = primo stadio",
    stadioDaMercato(10, 1, 2).stadio?.n === 1);
  // Nessuno spiega il come ma gli angoli si moltiplicano: ci si ripete.
  prova("nessun meccanismo e tanti angoli = secondo",
    stadioDaMercato(10, 1, 5).stadio?.n === 2);
  // Meta' spiegano il come: il mercato si e' spostato.
  prova("meta' spiegano il come = terzo",
    stadioDaMercato(10, 4, 4).stadio?.n === 3);
  // Quasi tutti spiegano il come: i meccanismi si assomigliano.
  prova("quasi tutti spiegano il come = quarto",
    stadioDaMercato(10, 8, 3).stadio?.n === 4);
  // Quasi tutti spiegano il come E gli angoli sono tanti: hanno provato tutto.
  prova("come + tanti angoli = quinto",
    stadioDaMercato(10, 8, 7).stadio?.n === 5);
  prova("la lettura porta sempre i numeri su cui si basa",
    (stadioDaMercato(10, 8, 7).perche.match(/\d+/g) ?? []).length >= 2);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
