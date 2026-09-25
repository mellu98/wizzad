/**
 * Le prove della classificazione delle clip caricate.
 *
 * `npx tsx scripts/prova-classifica-clip.ts`. Nessun database.
 *
 * Una clip girata entrava col nome del file e «se parla» vuoto: fuori da ogni
 * piano. Qui si prova che la classificazione riempie i buchi — e solo quelli.
 */

import { istantiFotogrammi, normalizzaClassifica, parlaDaTrascrizione, patchDaClassifica, senzaTracciaAudio, type SchedaAttuale } from "../lib/studio/classifica-clip";
import { cerca, pianoLibreria, type Media } from "../lib/studio/libreria";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

sezione("DOVE SI PRENDONO I FOTOGRAMMI");
const tre = istantiFotogrammi(10);
prova("tre istanti su una clip da 10 s", tre.length === 3);
prova("lontani dai bordi (nero, stacco)", tre[0] > 0.5 && tre[2] < 9.5);
prova("in ordine", tre[0] < tre[1] && tre[1] < tre[2]);
prova("senza durata: un fotogramma al mezzo secondo", istantiFotogrammi(null).join() === "0.5");
prova("clip cortissima: il centro", istantiFotogrammi(1).join() === "0.5");
prova("mai più di quattro", istantiFotogrammi(60, 9).length === 4);

sezione("QUELLO CHE TORNA DAL MODELLO SI RIPULISCE");
const c = normalizzaClassifica({
  titolo: "«Bite ONYX sul comodino di notte.»", tag: ["#Bite", "notte", "notte", "x", "comodino"],
  tipologia: "b_roll_inventato", soggetto: "nessuno, solo il prodotto", luogo: "camera da letto", cosa: "Il bite nella custodia aperta, luce calda",
});
prova("titolo senza virgolette né punto", c.titolo === "Bite ONYX sul comodino di notte");
prova("tag in minuscolo, senza #, senza doppioni né parole di una lettera", c.tag.join(",") === "bite,notte,comodino");
prova("un tipo fuori catalogo diventa null, non si inventa", c.tipologia === null);
prova("un tipo del catalogo passa", normalizzaClassifica({ tipologia: "broll" }).tipologia === "broll");
prova("input vuoto: tutto null, nessun errore", normalizzaClassifica(null).titolo === null && normalizzaClassifica(undefined).tag.length === 0);

sezione("SE QUALCUNO PARLA LO DICE LA TRASCRIZIONE");
prova("tre parole o più: parla", parlaDaTrascrizione({ trascritta: true, testo: "Ogni notte digrigni i denti" }) === true);
prova("trascritta e vuota: muta — la prova che serve alla voce fuori campo", parlaDaTrascrizione({ trascritta: true, testo: "" }) === false);
prova("un «ok» di sottofondo: non si decide", parlaDaTrascrizione({ trascritta: true, testo: "ok" }) === null);
prova("non trascritta: non si sa", parlaDaTrascrizione({ trascritta: false }) === null);
// Misurato dal vivo: su una clip Wan muta Scribe risponde così.
const scribe = 'Scribe HTTP 400: {"detail":{"type":"validation_error","code":"invalid_audio","message":"File is corrupted. Please ensure it is playable audio."}}';
prova("«invalid_audio» di Scribe = il video non ha traccia audio", senzaTracciaAudio(scribe));
prova("…e una clip senza audio è muta", parlaDaTrascrizione({ trascritta: false, senzaAudio: true }) === false);
prova("un errore di rete non è «senza audio»", !senzaTracciaAudio("fetch failed") && !senzaTracciaAudio(null));
const senzaAudio = patchDaClassifica({ titolo: null, tag: [], tipologia: null, soggetto: null, luogo: null, note: null, parlato: null, copione: null, meta: {} },
  normalizzaClassifica({ tipologia: "dimostrazione" }), { trascritta: false, senzaAudio: true });
prova("anche se il tipo non decide, senza audio è muta — e la fonte lo dice",
  senzaAudio.parlato === false && ((senzaAudio.meta as { classifica_fonte: { parlato: string } }).classifica_fonte.parlato === "senza traccia audio"));

sezione("SI RIEMPIONO I BUCHI, NON SI CORREGGE UNA PERSONA");
const vuota: SchedaAttuale = { titolo: "IMG_4412", tag: ["girata"], tipologia: null, soggetto: null, luogo: null, note: null, parlato: null, copione: null, meta: { titolo_da_file: true } };
const bRoll = normalizzaClassifica({ titolo: "Bite nella custodia sul comodino", tag: ["bite", "comodino"], tipologia: "broll", luogo: "camera da letto", cosa: "custodia aperta" });
const p = patchDaClassifica(vuota, bRoll, { trascritta: true, testo: "" });
prova("il nome del file non è un titolo: si sostituisce", p.titolo === "Bite nella custodia sul comodino");
prova("i tag si uniscono, «girata» resta", (p.tag as string[]).join(",") === "girata,bite,comodino");
prova("tipo, luogo e note riempiti", p.tipologia === "broll" && p.luogo === "camera da letto" && p.note === "custodia aperta");
prova("trascrizione vuota: muta", p.parlato === false);
prova("segnata come classificata, e il titolo non è più quello del file",
  (p.meta as Record<string, unknown>).classificata === true && (p.meta as Record<string, unknown>).titolo_da_file === false);

const scritta: SchedaAttuale = { titolo: "Il mio titolo", tag: [], tipologia: "testimonianza", soggetto: "Marta", luogo: "cucina", note: "presa buona", parlato: true, copione: "quello che dice", meta: {} };
const p2 = patchDaClassifica(scritta, bRoll, { trascritta: true, testo: "" });
prova("un titolo scritto a mano non si tocca", !("titolo" in p2));
prova("tipo, soggetto, luogo, note scritti a mano non si toccano",
  !("tipologia" in p2) && !("soggetto" in p2) && !("luogo" in p2) && !("note" in p2));
prova("un «parla» già dichiarato non lo ribalta la trascrizione", !("parlato" in p2));
prova("il copione scritto non si sovrascrive", !("copione" in p2));

const parlata = patchDaClassifica({ ...vuota }, normalizzaClassifica({ titolo: "Donna che parla in camera", tipologia: "talking_head" }), { trascritta: true, testo: "Da quando uso il bite mi sveglio senza mal di testa" });
prova("un parlato trascritto: parla, e la frase diventa il copione", parlata.parlato === true && String(parlata.copione).startsWith("Da quando"));
const senzaVoce = patchDaClassifica({ ...vuota }, normalizzaClassifica({ tipologia: "broll" }), { trascritta: false });
prova("senza trascrizione decide il tipo: un b-roll è muto", senzaVoce.parlato === false);
const dubbio = patchDaClassifica({ ...vuota }, normalizzaClassifica({ tipologia: "dimostrazione" }), { trascritta: false });
prova("un tipo che non decide lascia il dubbio dichiarato", !("parlato" in dubbio));

sezione("E POI UNA NUOVA AD LA TROVA");
// La prova che conta: prima della classificazione la clip è fuori dal piano
// di una voce fuori campo; dopo, viene ripresa gratis.
const prima: Media = { id: 7, url: "u", kind: "video", titolo: "IMG_4412", tag: ["girata"], durata_s: 6, larghezza: 720, altezza: 1280, parlato: null };
const dopo: Media = { ...prima, titolo: p.titolo as string, tag: p.tag as string[], parlato: p.parlato as boolean, luogo: p.luogo as string, note: p.note as string };
const beat = [{ idx: 1, testo: "il bite nella custodia sul comodino della camera da letto", secondi: 5 }];
prova("prima: nessun riuso (non sappiamo se parla)", pianoLibreria(beat, [prima], { formato: "9:16", voceFuoriCampo: true }).riusate === 0);
prova("dopo: ripresa dalla libreria", pianoLibreria(beat, [dopo], { formato: "9:16", voceFuoriCampo: true }).riusate === 1);
prova("e la ricerca in italiano la trova", cerca([dopo], { testo: "comodino bite", voceFuoriCampo: true }).length === 1);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
