// Prove del montaggio della ripresa unica (`scripts/motore/ripresa.ts`): il blocco
// «montaggio» del brief, le grafiche ancorate alle frasi del copione, le pause da
// stringere senza tagliare parole, i tempi delle parole nella presa stretta e la
// voce nuova rimessa a tempo (`motore/voce-nuova.ts`). Solo funzioni pure: ffmpeg, Python e Chrome li prova la catena finta
// (`motore/esegui.sh tutto --nuovo --ripresa`). Testi generici, nessun brand.

import { readFileSync } from "node:fs";
import type { ParolaTempo } from "../lib/studio/montaggio";
import { COPIONE_RIPRESA_FINTO, MONTAGGIO_FINTO } from "./motore/claude-finto";
import { paroleDelCopione, segniDalJson, type Intervallo, type ParolaSegno } from "./motore/monta";
import {
  SOMIGLIANZA_MAX, leggiMontaggio, pianoDeiTagli, posizioneDellaFrase, sceneDelMontaggio, senzaCodaRipetuta,
  senzaSchiacciate, tempiDaiSegni, tempiNuovi, type BriefMontaggio,
} from "./motore/ripresa";
import { ritardoFra, scorrimento } from "./motore/voce-nuova";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);
const quasi = (a: number, b: number, e = 0.002) => Math.abs(a - b) <= e;
const uguali = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const p = (testo: string, da: number, a: number): ParolaTempo => ({ testo, da, a });
const errore = (f: () => unknown): string => {
  try { f(); return ""; } catch (e) { return e instanceof Error ? e.message : String(e); }
};

sezione("IL BLOCCO «MONTAGGIO» DEL BRIEF");
prova("senza blocco non si monta niente", leggiMontaggio(null) === null && leggiMontaggio(undefined) === null);
const m = leggiMontaggio(MONTAGGIO_FINTO) as BriefMontaggio;
prova("il blocco della prova finta si legge intero",
  m.grafiche.length === 1 && m.marca?.riga === "marchio di prova" && m.invito?.sopra === "Guarda qui sotto");
prova("un modello che il kit non ha si rifiuta, con l'elenco di quelli che ci sono",
  /grafiche\[0\]: il modello «fuochi» non esiste \(title, /.test(errore(() => leggiMontaggio({ grafiche: [{ modello: "fuochi", da: "Poi" }] }))));
prova("senza i parametri che servono alla cattura si rifiuta",
  /params: mancano online_at, tag_at/.test(errore(() => leggiMontaggio({ grafiche: [{ modello: "fs_product", da: "Poi", params: {} }] }))));
prova("un testo che manca dice dove", /montaggio\.marca\.nome deve essere un testo/.test(errore(() => leggiMontaggio({ marca: { monogramma: "X", da: "Poi" } }))));

sezione("LE ANCORE SUL COPIONE");
const parole = paroleDelCopione(COPIONE_RIPRESA_FINTO);
prova("la frase si trova senza badare a maiuscole e punteggiatura", posizioneDellaFrase(parole, "a me SUCCEDEVA!") === 15);
prova("cercando più avanti si prende quella dopo", posizioneDellaFrase(parole, "a", 7) === 15);
prova("una frase che non c'è torna -1", posizioneDellaFrase(parole, "fuori dal copione") === -1);
const scene = sceneDelMontaggio(m, parole);
prova("la grafica va dalla sua frase fino a quella dopo",
  scene[0].template === "statement" && scene[0].from === "w15-0.05" && scene[0].to === "w20-0.03");
prova("«@frase» nei tempi diventa un'ancora, i testi restano testi",
  scene[0].params.underline_at === "w19" && scene[0].params.bold === "ogni settimana");
prova("la marca resta sopra il volto fino all'invito",
  scene[1].template === "lockup_over" && scene[1].mode === "over" && scene[1].from === "w32-0.2" && scene[1].to === "w43-0.2" &&
    scene[1].params.name === "Quaderno Acceso");
prova("l'invito arriva fino in fondo", scene[2].template === "cta_over" && scene[2].from === "w43-0.1" && scene[2].to === "end" && scene[2].params.label === "Provalo");
const sola = (modello: string, da: string, params: Record<string, unknown> = {}): BriefMontaggio =>
  ({ marca: null, invito: null, parole_rosse: [], parole_verdi: [], grafiche: [{ modello, da, fino_a: null, params }] });
const inTesta = sceneDelMontaggio(sola("statement", "Ti è mai"), parole)[0];
prova("sulla prima parola non si chiede un tempo negativo", inTesta.from === "start" && inTesta.to === "end");
const passi = sceneDelMontaggio(sola("steps", "Il problema", { items: ["@non un'ancora"], item_ats: ["@Il problema", "@voglia+0.2"] }), parole)[0];
prova("le ancore dentro gli elenchi di tempi si risolvono, negli altri parametri no",
  uguali(passi.params.item_ats, ["w20", "w25+0.2"]) && uguali(passi.params.items, ["@non un'ancora"]));
prova("una frase che non è nel copione è un errore che dice dove",
  /«parola assente» \(grafiche\[0\]\)/.test(errore(() => sceneDelMontaggio(sola("statement", "parola assente"), parole))));
prova("la marca dopo l'invito si rifiuta", /la marca deve comparire prima dell'invito/.test(errore(() => sceneDelMontaggio(
  { ...m, marca: { ...m.marca!, da: "Se vuoi provarlo" }, invito: { ...m.invito!, da: "Poi ho iniziato" } }, parole))));

sezione("LA CODA RIDETTA DAL MOTORE");
const copioneCorto = paroleDelCopione("Se vuoi provarlo il link è qui sotto.");
const sentite = (t: string) => t.split(" ").map((w, i) => p(w, i * 0.3, i * 0.3 + 0.25));
const testo = (v: ParolaTempo[]) => v.map((w) => w.testo).join(" ");
const buona = "Se vuoi provarlo il link è qui sotto";
prova("le parole ridette in coda si tolgono", testo(senzaCodaRipetuta(sentite(`${buona} qui sotto`), copioneCorto)) === buona);
prova("anche se le ridice due volte", testo(senzaCodaRipetuta(sentite(`${buona} qui sotto qui sotto`), copioneCorto)) === buona);
prova("se è il copione a finire ripetendo, non si tocca", testo(senzaCodaRipetuta(sentite("te lo dico no no"), paroleDelCopione("Te lo dico: no no"))) === "te lo dico no no");
prova("una parola ripetuta a metà resta dov'è", senzaCodaRipetuta(sentite("Se vuoi vuoi provarlo il link è qui sotto"), copioneCorto).length === 9);

sezione("I TEMPI DALL'ALLINEAMENTO FINE");
const riga = (testo: string, tokens: [string, number][]) =>
  ({ text: testo, offsets: { from: 0, to: 100 }, tokens: tokens.map(([text, t_dtw]) => ({ text, t_dtw })) });
const lette = segniDalJson({ transcription: [
  riga("", [["[_BEG_]", -1]]), riga(" Poi", [[" Poi", 52]]), riga(" basta.", [[" bas", 80], ["ta", 90], [".", 150]]), riga(" no", [[" no", -1]]),
] });
prova("il segno è quello dell'ultima lettera, la fine quella della punteggiatura",
  uguali(lette.map((w) => [w.testo, w.segno, w.fine]), [["Poi", 0.52, 0.52], ["basta.", 0.9, 1.5], ["no", -1, -1]]));
const sg = (testo: string, segno: number, fine = segno): ParolaSegno => ({ testo, da: 0, a: 0, segno, fine });
const dueTratti: Intervallo[] = [[0.4, 1], [2, 3]];
const quattro = [sg("Poi", 0.55), sg("basta.", 0.9, 1.5), sg("Ora", 2.3), sg("no", 2.6, 2.9)];
const fini4 = tempiDaiSegni(quattro, dueTratti)!;
prova("la prima parola di un tratto comincia col tratto, l'ultima finisce con lui",
  [0.4, 0.55, 2, 2.3].every((v, i) => quasi(fini4[i].da, v)) && [0.55, 1, 2.3, 3].every((v, i) => quasi(fini4[i].a, v)));
prova("un segno che manca o torna indietro non si usa",
  tempiDaiSegni([sg("Poi", 0.55), sg("no", -1)], dueTratti) === null &&
    tempiDaiSegni([sg("Poi", 0.9), sg("no", 0.55)], dueTratti) === null && tempiDaiSegni([], dueTratti) === null);
const vicini: Intervallo[] = [[0.4, 1.28], [1.44, 2]];
const doppia = tempiDaiSegni([sg("qui", 1), sg("sotto.", 1.44, 1.7)], vicini)!;
prova("il silenzio di una doppia dentro la parola non la fa cominciare in ritardo",
  [0.4, 1].every((v, i) => quasi(doppia[i].da, v)) && [1, 2].every((v, i) => quasi(doppia[i].a, v)));
const staccate = tempiDaiSegni([sg("ora", 1), sg("basta.", 1.9, 2)], vicini)!;
const chiuse = tempiDaiSegni([sg("ora", 1.22), sg("sotto.", 1.44, 1.7)], vicini)!;
const lontane = tempiDaiSegni([sg("qui", 1), sg("sotto.", 2.5, 2.7)], [[0.4, 1.28], [2.5, 3]])!;
prova("una pausa vera resta una pausa",
  [staccate, chiuse].every((t) => quasi(t[0].a, 1.28) && quasi(t[1].da, 1.44)) && quasi(lontane[0].a, 1.28) && quasi(lontane[1].da, 2.5));
const schiacciate = senzaSchiacciate([p("uno", 0, 0.02), p("due", 0.02, 0.04), p("tre", 0.04, 1.5), p("quattro", 1.5, 3)], [[0, 3]]);
prova("nella riserva le parole schiacciate si ridividono lo spazio",
  [0, 0.5, 1, 1.5].every((v, i) => quasi(schiacciate[i].da, v)) && quasi(schiacciate[2].a, 1.5) && quasi(schiacciate[3].a, 3));
const alBordo = senzaSchiacciate([p("a", 0.9, 0.92), p("b", 0.92, 1), p("c", 2, 3)], dueTratti);
prova("senza uscire dal loro tratto di voce", quasi(alBordo[1].da, 0.95) && quasi(alBordo[1].a, 1) && quasi(alBordo[2].da, 2));
const sane = [p("uno", 0.4, 0.6), p("due", 0.6, 1)];
prova("le parole coi tempi buoni non si toccano", uguali(senzaSchiacciate(sane, dueTratti), sane));

sezione("LE PAUSE DA STRINGERE");
// una ripresa di 25 s a 24 fotogrammi: due pause lunghe, la cucitura a 15 s, in fondo il motore torna a parlare
const fps = 24;
const voce: Intervallo[] = [
  [0.4, 3.38], [3.86, 5.84], [6.08, 7.84], [8.32, 9.64], [9.88, 10.78], [12.08, 13.12], [15.52, 16.42],
  [16.58, 20.68], [21.02, 22.7], [22.86, 22.98], [23.48, 23.8], [23.96, 24.08],
];
const dette = [
  p("uno", 0.45, 3.3), p("due", 3.9, 5.8), p("tre", 6.1, 7.8), p("quattro", 8.35, 9.6), p("cinque", 9.9, 10.75),
  p("sei", 12.1, 13.1), p("sette", 15.55, 16.4), p("otto", 16.6, 20.65), p("nove", 21.05, 22.68), p("sotto", 22.88, 22.98),
];
const simili: [number, number][] = [[261, 282], [317, 361], [562, 579]];
const coppie = (buone: [number, number][], d = 5) => (i: number, j: number) => (buone.some(([a, b]) => a === i && b === j) ? d : 9);
const base = { fps, fotogrammi: 600, intervalli: voce, parole: dette, cucitura: 360 };
const piano = pianoDeiTagli({ ...base, scarto: coppie(simili) });
prova("le pause si stringono fra le pose più simili", uguali(piano.tratti, [[0, 262], [282, 318], [361, 563], [579, 587]]));
prova("tre fotogrammi ricostruiti sulle pause, cinque nel finale", uguali(piano.ponti, [3, 3, 5]) && piano.fondo_in_coda);
prova("la durata conta anche i ricostruiti", piano.fotogrammi === 519 && piano.avvisi.length === 0);
prova("le giunte sono quelle scelte", uguali(piano.giunte.map((g) => [g.dopo, g.riprende]), simili));
prova("nessuna parola finisce nel tagliato", dette.every((w) => piano.tratti.some(([a, b]) => w.da * fps >= a - 1e-6 && w.a * fps <= b + 1e-6)));
prova("al limite di somiglianza si taglia, appena oltre no",
  pianoDeiTagli({ ...base, scarto: coppie(simili, SOMIGLIANZA_MAX) }).tratti.length === 4 &&
    pianoDeiTagli({ ...base, scarto: coppie(simili, SOMIGLIANZA_MAX + 0.01) }).tratti.length === 1);
const intera = pianoDeiTagli({ ...base, scarto: () => 9 });
prova("senza pose simili le pause restano intere, si chiude subito e lo si dice",
  uguali(intera.tratti, [[0, 562]]) && !intera.ponti.length && !intera.fondo_in_coda && intera.avvisi.length === 3);
const piana = pianoDeiTagli({ ...base, intervalli: voce.slice(0, 10), scarto: coppie(simili) });
prova("se dopo l'ultima parola c'è silenzio, resta un secondo",
  uguali(piana.tratti, [[0, 262], [282, 318], [361, 576]]) && uguali(piana.ponti, [3, 3]) && !piana.fondo_in_coda);
const conParola = pianoDeiTagli({ ...base, parole: [...dette.slice(0, 5), p("ehi", 11.2, 11.5), ...dette.slice(5)], scarto: coppie(simili) });
prova("una pausa con dentro una parola non si tocca", uguali(conParola.tratti, [[0, 318], [361, 563], [579, 587]]) && !conParola.avvisi.length);
const scarto2 = (i: number, j: number) => (i === 320 && j === 363 ? 1 : coppie(simili, 6)(i, j));
prova("senza cucitura vince la coppia più simile", uguali(pianoDeiTagli({ ...base, cucitura: null, scarto: scarto2 }).giunte[1], { dopo: 320, riprende: 363, scarto: 1 }));
prova("sulla cucitura il taglio la scavalca", uguali(pianoDeiTagli({ ...base, cucitura: 320, scarto: scarto2 }).giunte[1], { dopo: 317, riprende: 361, scarto: 6 }));
prova("senza parole non si monta", /Non ci sono parole/.test(errore(() => pianoDeiTagli({ ...base, parole: [], scarto: () => 0 }))));

sezione("I TEMPI NELLA PRESA STRETTA (25 fotogrammi al secondo)");
const nuovi = tempiNuovi(dette, piano.tratti, piano.ponti, fps);
prova("la prima parola resta al suo fotogramma", quasi(nuovi[0].da, 10.8 / 25));
prova("dopo la prima pausa le parole slittano insieme al video", quasi(nuovi[5].da, 273.4 / 25) && quasi(nuovi[5].a, 297.4 / 25));
prova("dopo la seconda anche", quasi(nuovi[6].da, 316.2 / 25));
prova("l'ordine delle parole resta", nuovi.length === dette.length && nuovi.every((w, i) => w.a > w.da && (i === 0 || w.da >= nuovi[i - 1].da)));
prova("un piano che toglierebbe del parlato si ferma", /toglierebbe del parlato/.test(errore(() => tempiNuovi([p("persa", 11.3, 11.6)], piano.tratti, piano.ponti, fps))));

sezione("LA VOCE NUOVA, RIMESSA A TEMPO");
// Un andamento di comodo, irregolare come il parlato: 10 s a un punto ogni 5 ms.
let seme = 7;
const caso = () => (seme = (seme * 48271) % 2147483647) / 2147483647;
const andamento: number[] = [];
for (let i = 0, livello = 0; i < 2000; i++) {
  if (i % 30 === 0) livello = caso() < 0.35 ? 0.01 : caso();
  andamento.push(livello + caso() * 0.02);
}
const spostato = (x: number[], passi: number) => (passi >= 0
  ? [...Array<number>(passi).fill(0.01), ...x].slice(0, x.length)
  : [...x.slice(-passi), ...Array<number>(-passi).fill(0.01)]);
prova("una voce in ritardo di 200 ms si ritrova", ritardoFra(andamento, spostato(andamento, 40)).passi === 40);
prova("una in anticipo anche", ritardoFra(andamento, spostato(andamento, -25)).passi === -25);
prova("un ritardo uguale dappertutto non è scorrimento", scorrimento(andamento, spostato(andamento, 40), 40) === 0);
const aMeta = [...spostato(andamento, 40).slice(0, 1000), ...spostato(spostato(andamento, 40).slice(1000), 30)];
prova("se a metà perde altri 150 ms, lo si vede", quasi(scorrimento(andamento, aMeta, 40), 0.15, 0.02));

sezione("IL BRIEF DI ESEMPIO DELLA RICETTA");
const esempio = JSON.parse(readFileSync("scripts/motore/formati/persona-che-parla.json", "utf8"));
const suo = leggiMontaggio(esempio.montaggio) as BriefMontaggio;
prova("il montaggio di esempio regge sul suo copione", sceneDelMontaggio(suo, paroleDelCopione(esempio.copione.join(" "))).length === 3);
prova("l'esempio chiede la ripresa unica 15 + 10 a 720p",
  esempio.omni.ripresa === true && esempio.omni.secondi["1"] === 15 && esempio.omni.secondi["2"] === 10 && esempio.omni.risoluzione === "720p");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
