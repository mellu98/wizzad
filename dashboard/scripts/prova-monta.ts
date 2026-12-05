// Prove del montaggio dell'ad (`scripts/motore/monta.ts`): le parole del
// copione sui tempi sentiti, i tagli, lo zoom, i sottotitoli e la misura fra
// 30 e 40 secondi. Solo funzioni pure: il giro con ffmpeg lo fa la catena finta
// (`motore/esegui.sh tutto --nuovo`).

import {
  AD_MAX, AD_MIN, LIVELLI, abbina, agganciaAiBordi, allineaParole, coperturaCopione, durataMontaggio,
  fileAss, gruppiSottotitoli, intervalliDalVolume, normalizza, paroleDelCopione, paroleProporzionali,
  pezziDellaBattuta, righeDelMontaggio, ritaglio, scegliLivello, segmentiDelMontaggio, tempoAss, unisci,
  volumeFinestre, volumeIn, type SegmentoMontato,
} from "./motore/monta";
import { ZOOM_STACCO, type ParolaTempo } from "../lib/studio/montaggio";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const quasi = (a: number, b: number, e = 0.02) => Math.abs(a - b) <= e;
const sezione = (t: string) => console.log(`\n${t}`);
const p = (testo: string, da: number, a: number): ParolaTempo => ({ testo, da, a });
const testi = (v: ParolaTempo[]) => v.map((x) => x.testo).join(" ");
const inFila = (v: ParolaTempo[]) => v.every((x, i) => x.a > x.da && (i === 0 || x.da >= v[i - 1].da));

sezione("LE PAROLE DEL COPIONE");
prova("accenti e punteggiatura non contano nel confronto", normalizza("Perché, «lì»!") === "percheli");
prova("le indicazioni fra quadre non sono parole", testi(paroleDelCopione("[sospira] Non è un business.").map((w) => p(w, 0, 1))) === "Non è un business.");
prova("stringhe uguali si abbinano lettera per lettera", abbina("abc", "abc").join() === "0,1,2");
prova("una lettera diversa resta senza compagna", abbina("abc", "axc").join() === "0,-1,2");
prova("una lettera in più davanti non sposta l'abbinamento", abbina("ab", "xab").join() === "1,2");

sezione("I TEMPI SENTITI SULLE PAROLE DEL COPIONE");
const uguali = allineaParole(["Non", "capisco", "perché"], [p("non", 0.5, 0.8), p("capisco", 0.85, 1.4), p("perche", 1.45, 1.9)])!;
prova("il testo resta quello del copione", testi(uguali) === "Non capisco perché");
prova("i tempi sono quelli sentiti", quasi(uguali[0].da, 0.5) && quasi(uguali[1].da, 0.85) && quasi(uguali[2].a, 1.9));
const spezzata = allineaParole(["dropshipping"], [p("drop", 1.0, 1.3), p("shipping", 1.3, 1.9)])!;
prova("una parola sentita in due pezzi prende tutto il tratto", spezzata.length === 1 && quasi(spezzata[0].da, 1.0) && quasi(spezzata[0].a, 1.9));
const buco = allineaParole(["Questo", "non", "è", "un", "business"], [p("questo", 0.2, 0.7), p("è", 1.2, 1.3), p("un", 1.3, 1.45), p("business", 1.5, 2.1)])!;
prova("una parola non sentita resta al suo posto, fra le vicine", buco.length === 5 && inFila(buco) && buco[1].da >= buco[0].da && buco[1].da <= buco[2].da);
prova("se si somigliano troppo poco non si allinea niente", allineaParole(["Non", "capisco"], [p("tutt'altra", 0, 1), p("frase", 1, 2)]) === null);

sezione("SENZA TEMPI SENTITI: IN PROPORZIONE DENTRO IL PARLATO");
const frase = ["Non", "è", "un", "business,", "è", "una", "lotteria."];
const stimate = paroleProporzionali(frase, [[0.5, 2.0], [2.8, 3.8]]);
prova("tutte le parole, in ordine", testi(stimate) === frase.join(" ") && inFila(stimate));
prova("il taglio fra i due tratti cade sulla virgola", quasi(stimate[3].a, 2.0) && quasi(stimate[4].da, 2.8));
prova("si comincia e si finisce coi tratti", quasi(stimate[0].da, 0.5) && quasi(stimate[6].a, 3.8));
const una = paroleProporzionali(["Sì"], [[0, 1], [2, 3]]);
prova("più tratti che parole: un tratto solo", una.length === 1 && quasi(una[0].da, 0) && quasi(una[0].a, 3));

sezione("I BORDI DELLA VOCE VALGONO PER LA PRIMA E L'ULTIMA PAROLA");
const sentite = [p("Non", 0.5, 0.8), p("capisco", 0.85, 2.0), p("perché", 3.0, 3.5)];
const bordi = agganciaAiBordi(sentite, [[0.4, 2.1], [2.9, 3.9]]);
prova("la prima parola di ogni tratto parte col tratto", quasi(bordi[0].da, 0.4) && quasi(bordi[2].da, 2.9));
prova("l'ultima di ogni tratto finisce col tratto", quasi(bordi[1].a, 2.1) && quasi(bordi[2].a, 3.9));
prova("le parole di partenza non si toccano", sentite[0].da === 0.5);

sezione("I TAGLI DENTRO UNA CLIP");
const conPausa = [p("uno", 0.5, 1.5), p("due", 3.0, 4.0)];
const comodo = pezziDellaBattuta(conPausa, 5, LIVELLI[0]);
prova("una pausa lunga diventa un taglio", comodo.length === 2);
prova("col respiro: da 0,4 a 1,68 e da 2,82 a 4,25",
  quasi(comodo[0].da, 0.4) && quasi(comodo[0].a, 1.68) && quasi(comodo[1].da, 2.82) && quasi(comodo[1].a, 4.25));
const stretto = pezziDellaBattuta(conPausa, 5, LIVELLI[1]);
prova("stretto: si toglie di più, testa e coda comprese",
  quasi(stretto[0].da, 0.42) && quasi(stretto[0].a, 1.65) && quasi(stretto[1].da, 2.85) && quasi(stretto[1].a, 4.18));
const corta = pezziDellaBattuta([p("uno", 0.5, 1.5), p("due", 2.0, 3.0)], 5, LIVELLI[0]);
prova("mezzo secondo di pausa è ritmo: un pezzo solo", corta.length === 1 && quasi(corta[0].a, 3.25));

sezione("I PEZZI DELL'AD: FOTOGRAMMI, ORDINE, ZOOM ALTERNATO");
const clip = [
  { n: 1, parole: conPausa, fotogrammi: 120 },
  { n: 2, parole: [p("tre", 0.2, 1.0)], fotogrammi: 96 },
];
const seg = segmentiDelMontaggio(clip, 24, LIVELLI[0]);
prova("tre pezzi, nell'ordine delle battute", seg.map((s) => s.battuta).join() === "1,1,2");
prova("zoom alternato a ogni stacco", seg.map((s) => s.zoom).join() === `1,${ZOOM_STACCO},1`);
prova("i tagli cadono su fotogrammi interi", seg.every((s) => quasi(s.da * 24, s.f0, 1e-6) && quasi(s.a * 24, s.f1, 1e-6)));
prova("ogni pezzo comincia dove finisce il precedente",
  seg.every((s, i) => quasi(s.inizio, i ? seg[i - 1].inizio + (seg[i - 1].a - seg[i - 1].da) : 0, 1e-6)));
prova("la durata è la somma dei pezzi", quasi(durataMontaggio(seg, 1), 95 / 24, 1e-6));
prova("accelerando del 4% si accorcia in proporzione", quasi(durataMontaggio(seg, 25 / 24), 95 / 25, 1e-6));
const scala = LIVELLI.map((l) => durataMontaggio(segmentiDelMontaggio(clip, 24, l), l.tempo));
prova("ogni gradino è più corto o uguale al precedente", scala.every((d, i) => i === 0 || d <= scala[i - 1] + 1e-9));

sezione("LA MISURA: FRA 30 E 40 SECONDI");
prova("i limiti sono 30 e 40", AD_MIN === 30 && AD_MAX === 40);
prova("il primo gradino dentro la misura (il caso vero: +4%)", scegliLivello([42, 41.2, 39.5, 38.1]) === 2);
prova("se ci sta già comoda, non si stringe", scegliLivello([39, 37, 35, 33]) === 0);
prova("sempre troppo lunga: il più vicino a 40", scegliLivello([46, 44, 43, 41]) === 3);
prova("sempre troppo corta: il più vicino a 30", scegliLivello([29, 28.2, 27.4, 26]) === 0);

sezione("LO ZOOM");
const z = ritaglio(1080, 1920, ZOOM_STACCO);
prova("a 1,12 la finestra è 964x1714, centrata e un po' alta", z.cw === 964 && z.ch === 1714 && z.x === 58 && z.y === 72);
prova("sta dentro il fotogramma, con misure pari",
  z.x + z.cw <= 1080 && z.y + z.ch <= 1920 && [z.cw, z.ch, z.x, z.y].every((n) => n % 2 === 0));

sezione("I SOTTOTITOLI");
const lotteria = "Questo non è un business, è una lotteria.".split(" ").map((w, i) => p(w, i * 0.3, i * 0.3 + 0.25));
const gruppi = gruppiSottotitoli(lotteria);
prova("gruppi di al massimo tre parole, spezzati sulla punteggiatura",
  gruppi.map(testi).join(" | ") === "Questo non è | un business, | è una lotteria.");
const unPezzo: SegmentoMontato[] = [{ battuta: 1, da: 0.4, a: 4.0, f0: 10, f1: 96, inizio: 0, zoom: 1 }];
const dette = new Map([[1, [p("Non", 0.5, 0.8), p("capisco", 0.85, 1.4), p("perché.", 1.45, 1.9), p("chi", 2.0, 2.2), p("vende,", 2.25, 2.8)]]]);
const righe = righeDelMontaggio(unPezzo, dette, 1);
prova("le righe seguono il testo, senza la punteggiatura in fondo", righe.map((r) => r.testo).join(" | ") === "Non capisco perché | chi vende");
prova("i tempi sono quelli dell'ad, non della clip", quasi(righe[0].da, 0.1) && quasi(righe[1].da, 1.6));
prova("fra due righe vicine non resta il lampo vuoto", quasi(righe[0].a, righe[1].da, 1e-6));
const veloci = righeDelMontaggio(unPezzo, dette, 25 / 24);
prova("con l'ad accelerata anche le righe", quasi(veloci[1].da, 1.6 * 24 / 25, 1e-6));
const dueTagli: SegmentoMontato[] = [
  { battuta: 1, da: 0.4, a: 1.68, f0: 10, f1: 40, inizio: 0, zoom: 1 },
  { battuta: 1, da: 2.82, a: 4.25, f0: 68, f1: 102, inizio: 1.28, zoom: ZOOM_STACCO },
];
const divise = righeDelMontaggio(dueTagli, new Map([[1, conPausa]]), 1);
prova("una riga a cavallo di un taglio si divide in due", divise.map((r) => r.testo).join("|") === "uno|due" && quasi(divise[1].da, 1.46));
prova("il tempo ASS", tempoAss(0) === "0:00:00.00" && tempoAss(61.234) === "0:01:01.23" && tempoAss(3723.5) === "1:02:03.50");
const ass = fileAss(righe, 1080, 1920);
prova("il file ASS è alla misura del video", ass.includes("PlayResX: 1080") && ass.includes("PlayResY: 1920") && ass.includes("Style: Parole,Arial,72,"));
prova("una riga di dialogo per sottotitolo", ass.split("\n").filter((r) => r.startsWith("Dialogue:")).length === righe.length);
prova("il testo non può portare comandi ASS", !fileAss([{ testo: "{\\an8}ciao", da: 0, a: 1 }], 1080, 1920).split("[Events]")[1].includes("{"));

sezione("IL VOLUME, QUANDO NON C'È IL RICONOSCITORE");
prova("il silenzio vale -90 dB", volumeFinestre(new Float32Array(16000)).every((v) => v === -90));
prova("il pieno vale 0 dB", quasi(volumeFinestre(new Float32Array(320).fill(1))[0], 0));
prova("pezzi vicini si uniscono, lontani no", JSON.stringify(unisci([[0, 1], [1.1, 2], [3, 4]], 0.15)) === "[[0,2],[3,4]]");
const db = Array.from({ length: 150 }, (_, i) => (i >= 25 && i < 75 ? -20 : -60));
const tratti = intervalliDalVolume(db);
prova("un tratto di voce fra 0,5 e 1,5 s", tratti.intervalli.length === 1 && quasi(tratti.intervalli[0][0], 0.5) && quasi(tratti.intervalli[0][1], 1.5));
prova("fondo e voce misurati", tratti.fondo === -60 && tratti.voce === -20);
const x = new Float32Array(16000);
x.fill(0.1, 0, 8000);
prova("volume dentro e fuori il parlato", quasi(volumeIn(x, [[0, 0.5]], true)!, -20, 0.05) && volumeIn(x, [[0, 0.5]], false) === -90);
prova("troppo poco audio non è una misura", volumeIn(x, [[0, 0.1]], true) === null);

sezione("IL COPIONE SI RISENTE NELL'AD");
const tutto = coperturaCopione([["Non", "capisco"], ["perché"]], [p("non", 0, 0.3), p("capisco", 0.3, 0.8), p("perche", 0.9, 1.3)]);
prova("tutto risentito: 100%", tutto.totale === 1 && tutto.per_battuta.every((v) => v === 1));
const manca = coperturaCopione([["Non", "capisco"], ["perché"]], [p("non", 0, 0.3), p("capisco", 0.3, 0.8)]);
prova("una battuta sparita si vede", manca.per_battuta[0] === 1 && manca.per_battuta[1] < 0.5 && manca.totale < 0.9);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
