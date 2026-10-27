/**
 * Prove del rifacimento (`lib/studio/rifacimento.ts`).
 *
 * `npx tsx scripts/prova-rifacimento.ts`. Nessun database, nessuna rete.
 *
 * La serie di differenze è quella VERA dell'ad inglese del prima/dopo
 * (Koprez, 34,39 s, 720×900): fotogrammi a 4 al secondo, miniatura 48×60 in
 * grigio, differenza media assoluta. I 15 tagli attesi sono quelli contati a
 * occhio sui fotogrammi, uno al secondo, il 27/10/2026.
 */
import {
  tagliDaDifferenze, finestreDaTagli, istanteDaGuardare, blocchiSullaPresa, ancore, rimappa, durataItaliana,
  didascalie, normalizzaLetture, testiDaTradurre, costruisciRifacimento,
  SOGLIA_TAGLIO, CARATTERI_DIDASCALIA, STILE,
  type InquadraturaRifatta, type LetturaInquadratura,
} from "../lib/studio/rifacimento";
import type { Parola } from "../lib/studio/doppiaggio";

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.011 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${n}`); }
  else { ko++; console.log(`  ✗ ${n}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);
const p = (testo: string, da: number, a: number): Parola => ({ testo, da, a });

titolo("le inquadrature dell'ad vera");
const SERIE_EN = [1,1,2,2,2,3,4,4,4,3,3,3,3,3,3,3,3,47,14,7,9,12,55,10,10,11,13,13,12,12,56,5,6,9,9,12,11,15,73,57,33,8,6,6,44,12,11,10,7,8,7,8,46,17,19,24,18,18,16,17,19,162,108,48,8,12,56,7,4,4,8,5,4,6,79,6,5,6,6,9,7,7,8,12,11,16,58,7,6,7,107,72,36,10,12,19,10,15,16,14,12,8,13,14,14,73,33,34,35,30,70,26,25,13,15,13,29,28,23,34,39,18,10,81,19,18,21,19,24,21,23,21,22,19,21,21];
const inq = tagliDaDifferenze(SERIE_EN, 4, 34.39);
eq("quindici inquadrature, come contate a occhio", inq.length, 15);
eq("i tagli cadono dove cambia l'inquadratura",
   inq.slice(1).map((f) => f.da), [4.5, 5.75, 7.75, 9.75, 11.25, 13.25, 15.5, 16.75, 18.75, 21.75, 22.75, 26.5, 27.75, 31]);
eq("la dissolvenza a 9,75 (73, 57, 33) è UN taglio", inq.filter((f) => f.da >= 9.7 && f.da <= 10.3).length, 1);
eq("il lampo di luce a 15,5 (162, 108, 48) è UN taglio", inq.filter((f) => f.da >= 15.4 && f.da <= 16.1).length, 1);
eq("chi corre (39) non è un taglio", inq.some((f) => f.da > 29 && f.da < 30.8), false);
eq("l'ultima arriva in fondo al video", inq[inq.length - 1].a, 34.39);
eq("la soglia dichiarata è quella tarata", SOGLIA_TAGLIO, 40);
eq("un video tutto mosso alza la soglia da solo",
   tagliDaDifferenze(Array.from({ length: 40 }, (_, i) => (i === 20 ? 200 : 30)), 4, 10).length, 2);
eq("niente tagli più vicini del minimo (due picchi a 0,25 s: il secondo no)",
   tagliDaDifferenze([0, 0, 0, 0, 0, 0, 0, 90, 0, 90, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 8, 3).length, 2);
eq("il fotogramma da guardare sta dentro, lontano dai tagli", istanteDaGuardare({ da: 4.5, a: 5.75 }), 5.19);

titolo("i tagli affinati al fotogramma");
// Gli stessi 15 tagli trovati in Chromium sull'ad vera e affinati a 30 al
// secondo (27/10/2026): coincidono con ffmpeg entro un fotogramma, salvo le
// due transizioni dove il salto più grande cade a metà dissolvenza.
const AFFINATI = [4.53, 5.73, 7.67, 10.02, 11.23, 13.28, 15.52, 16.85, 18.78, 21.78, 22.98, 26.57, 27.7, 31.1];
const fin = finestreDaTagli(AFFINATI, 34.39);
eq("quindici finestre contigue dai quattordici tagli", fin.length, 15);
eq("ognuna comincia dove finisce la precedente", fin.every((f, i) => i === 0 || f.da === fin[i - 1].a), true);
eq("due tagli che si incrociano tornano in ordine", finestreDaTagli([5, 3], 10).map((f) => f.da), [0, 3, 5]);
eq("un taglio a un fotogramma dal precedente cade", finestreDaTagli([3, 3.03, 6], 10).length, 3);

titolo("dove cade ogni blocco nella presa unica");
const presa = [
  p("Cosa", 0, 0.3), p("succede", 0.3, 0.7), p("alla", 0.7, 0.9), p("tua", 0.9, 1.1), p("fascite?", 1.1, 1.8),
  p("[sighs]", 1.9, 2.0),
  p("In", 2.4, 2.5), p("un", 2.5, 2.6), p("secondo.", 2.6, 3.1),
];
const bit = blocchiSullaPresa(["Cosa succede alla tua fascite?", "In un secondo."], presa);
eq("il primo blocco dalle sue cinque parole", bit[0], { da: 0, a: 1.8 });
eq("il tag della voce non si conta come parola", bit[1], { da: 2.4, a: 3.1 });
eq("un blocco senza parole rimaste prende la fine del precedente, non un tempo inventato",
   blocchiSullaPresa(["Cosa succede", "e poi altro"], [p("Cosa", 0, 0.3), p("succede", 0.3, 0.8)])[1], { da: 0.8, a: 0.8 });

titolo("dal tempo inglese al tempo italiano");
const en = [{ da: 0.3, a: 4.0 }, { da: 4.6, a: 7.6 }];
const it = [{ da: 0.0, a: 3.6 }, { da: 3.9, a: 7.2 }];
const dIt = durataItaliana(en, it, 10);
eq("la coda dopo l'ultima parola resta quella dell'originale", dIt, 9.6);
const anc = ancore(en, it, 10, dIt);
eq("l'inizio di un blocco va sull'inizio del suo italiano", rimappa(4.6, anc), 3.9);
// L'inglese comincia a parlare a 0,3 s, l'italiano subito: quell'ancora
// tornerebbe al tempo zero e si scarta, quindi il primo blocco scorre da 0.
eq("dentro un blocco il tempo scorre in proporzione", rimappa(2.15, anc), 1.94);
eq("la fine del video va sulla fine italiana", rimappa(10, anc), 9.6);
eq("un'ancora che torna indietro si scarta",
   ancore([{ da: 0, a: 4 }, { da: 4.2, a: 6 }], [{ da: 0, a: 4.5 }, { da: 4.4, a: 6 }], 8, 8).length,
   ancore([{ da: 0, a: 4 }, { da: 4.2, a: 6 }], [{ da: 0, a: 4.5 }, { da: 4.6, a: 6 }], 8, 8).length - 1);

titolo("le didascalie sono frasi, non tre parole");
const voce = [
  p("la", 4.0, 4.1), p("compressione", 4.1, 4.7), p("aumenta", 4.7, 5.1), p("il", 5.1, 5.2), p("flusso", 5.2, 5.5), p("di", 5.5, 5.6), p("sangue,", 5.6, 6.0),
  p("e", 6.2, 6.3), p("riduce", 6.3, 6.7), p("subito", 6.7, 7.0), p("infiammazione", 7.0, 7.7), p("e", 7.7, 7.8), p("dolore.", 7.8, 8.3),
];
const did = didascalie(voce);
eq("due frasi, spezzate sulla punteggiatura",
   did.map((r) => r.testo), ["la compressione aumenta il flusso di sangue", "e riduce subito infiammazione e dolore."]);
eq("la virgola in coda non si scrive", did[0].testo.endsWith(","), false);
eq("un buco sotto 0,6 s non fa lampeggiare: la prima resta fino alla seconda", did[0].a, did[1].da);
eq("ognuna sta in due righe", did.every((r) => r.testo.length <= CARATTERI_DIDASCALIA), true);
eq("una frase lunghissima si spezza comunque",
   didascalie(Array.from({ length: 20 }, (_, i) => p(`parola${i}`, i * 0.3, i * 0.3 + 0.25))).length > 1, true);

titolo("la lettura delle inquadrature si rende affidabile");
const let2 = normalizzaLetture({ inquadrature: [
  { n: 1, descrizione: "donna sdraiata sul letto con le fasce alle caviglie", marchio: false, testi: [
    { tipo: "titolo", testo: "What happens to your plantar fasciitis?", y: 7, colore_fondo: "#33D6F2", colore_testo: "#000000" },
    { tipo: "logo", testo: "x", y: 0.5 },
    { tipo: "parola", testo: "senza posizione" },
  ] },
  { n: 9, descrizione: "fuori", testi: [] },
] }, 2);
eq("una per inquadratura, nell'ordine", let2.length, 2);
eq("percentuale letta come frazione, colori in minuscolo", let2[0].testi[0], { tipo: "titolo", testo: "What happens to your plantar fasciitis?", y: 0.07, coloreFondo: "#33d6f2", coloreTesto: "#000000" });
eq("un tipo inventato e un testo senza posizione non entrano", let2[0].testi.length, 1);
eq("quella che manca resta vuota, non indovinata", let2[1].descrizione, "");
eq("da tradurre: titolo e parole a tempo, una volta sola",
   testiDaTradurre([
     { descrizione: "", marchio: false, testi: [{ tipo: "titolo", testo: "Hook", y: 0.1, coloreFondo: null, coloreTesto: null }] },
     { descrizione: "", marchio: false, testi: [{ tipo: "titolo", testo: "hook", y: 0.1, coloreFondo: null, coloreTesto: null }, { tipo: "sottotitolo", testo: "she feels", y: 0.8, coloreFondo: null, coloreTesto: null }, { tipo: "parola", testo: "AFTER 8 HOURS", y: 0.5, coloreFondo: null, coloreTesto: null }] },
   ]), ["Hook", "AFTER 8 HOURS"]);

titolo("il montaggio segue la voce italiana");
const vuota: LetturaInquadratura = { descrizione: "", testi: [], marchio: false };
const qs: InquadraturaRifatta[] = [
  { en: { da: 0, a: 4.5 }, sorgente: { tipo: "libreria", mediaId: 7, url: "clip7", durata: 8 },
    lettura: { descrizione: "letto", marchio: false, testi: [{ tipo: "titolo", testo: "What happens?", y: 0.07, coloreFondo: "#33d6f2", coloreTesto: "#000000" }] } },
  { en: { da: 4.5, a: 5.75 }, sorgente: { tipo: "libreria", mediaId: 8, url: "clip8", durata: 0.8 },
    lettura: { descrizione: "fascia", marchio: false, testi: [{ tipo: "parola", testo: "IN JUST 1 SECOND", y: 0.48, coloreFondo: null, coloreTesto: "#ffffff" }] } },
  { en: { da: 5.75, a: 10 }, sorgente: { tipo: "originale" },
    lettura: { descrizione: "sangue", marchio: true, testi: [{ tipo: "grafica", testo: "BLOOD LEVEL", y: 0.15, coloreFondo: null, coloreTesto: null }] } },
];
const ancR = ancore([{ da: 0.3, a: 4.2 }, { da: 4.6, a: 9.5 }], [{ da: 0, a: 3.8 }, { da: 4.0, a: 9.0 }], 10, 9.5);
const rif = costruisciRifacimento({
  inquadrature: qs, ancore: ancR, durata: 9.5, durataOriginale: 12,
  didascalie: [{ testo: "la compressione aumenta il flusso", da: 6, a: 8 }],
  traduzioni: { "What happens?": "Cosa succede?", "IN JUST 1 SECOND": "IN UN SECONDO" },
  fascia: { y: 80, padY: 9 },
});
eq("tre pezzi, contigui", rif.pezzi.map((x) => [x.da, x.a]), [[0, rif.pezzi[1].da], [rif.pezzi[1].da, rif.pezzi[2].da], [rif.pezzi[2].da, 9.5]]);
eq("la clip della libreria parte dal suo inizio", rif.pezzi[0].taglioDa, 0);
eq("una clip più corta della finestra torna all'originale", rif.pezzi[1].sorgente.tipo, "originale");
eq("e lo dice", rif.avvisi.some((a) => a.includes("Inquadratura 2") && a.includes("rimessa l'originale")), true);
eq("l'originale si taglia dal suo punto nell'inglese", rif.pezzi[2].taglioDa, 5.75);
eq("ma mai oltre la fine del video: si anticipa",
   costruisciRifacimento({ inquadrature: [{ ...qs[2], en: { da: 8, a: 10 } }], ancore: [[0, 0], [10, 12]], durata: 4, durataOriginale: 10, didascalie: [], traduzioni: {} }).pezzi[0].taglioDa, 6);
eq("il titolo tradotto, nella sua pillola", rif.scritte.find((s) => s.tipo === "titolo")?.testo, "Cosa succede?");
eq("con il colore dell'originale", rif.scritte.find((s) => s.tipo === "titolo")?.sfondoColore, "#33d6f2");
eq("la parola a tempo senza fondo", rif.scritte.find((s) => s.tipo === "parola")?.sfondo, "nessuno");
eq("una parola incisa coperta dalla nuova si dichiara", rif.avvisi.some((a) => a.includes("IN JUST 1 SECOND")), true);
const d0 = rif.scritte.find((s) => s.tipo === "didascalia")!;
eq("sull'originale la didascalia diventa la fascia opaca che copre", [d0.sfondo, d0.sfondoOpacita, d0.padY], ["banda", 1, 9]);
eq("il marchio del concorrente visibile si dichiara", rif.avvisi.some((a) => a.includes("marchio del concorrente")), true);
const pulito = costruisciRifacimento({
  inquadrature: [{ ...qs[0], lettura: { ...qs[0].lettura, testi: [{ tipo: "grafica", testo: "BLOOD LEVEL", y: 0.1, coloreFondo: null, coloreTesto: null }] } }],
  ancore: [[0, 0], [5, 5]], durata: 4, durataOriginale: 5,
  didascalie: [{ testo: "ciao", da: 0.5, a: 2 }], traduzioni: {}, fascia: { y: 80, padY: 9 },
});
const d1 = pulito.scritte.find((s) => s.tipo === "didascalia")!;
eq("su una clip pulita la didascalia è il riquadro trasparente del «dopo»", [d1.sfondo, d1.sfondoOpacita, d1.size], ["riquadro", STILE.didascalia.opacita, STILE.didascalia.size]);
eq("una grafica che la clip pulita non ha si dichiara", pulito.avvisi.some((a) => a.includes("BLOOD LEVEL")), true);
eq("un titolo senza traduzione non esce in inglese",
   costruisciRifacimento({ inquadrature: [qs[0]], ancore: [[0, 0], [5, 5]], durata: 4, durataOriginale: 5, didascalie: [], traduzioni: {} }).scritte.length, 0);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
