/**
 * Le prove del catalogo dei luoghi.
 *
 * `npx tsx scripts/prova-luoghi-preset.ts`. Nessun database.
 */
import { STUDI_PODCAST, ANGOLI, promptAngolazione, angoloById, presetById } from "../lib/studio/luoghi-preset";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

console.log("\nIL CATALOGO");
prova("dieci studi", STUDI_PODCAST.length === 10);
prova("id tutti diversi", new Set(STUDI_PODCAST.map((s) => s.id)).size === 10);
prova("ognuno dice per chi e'", STUDI_PODCAST.every((s) => s.quando.length > 10 && s.mood.length > 10));
prova("ogni descrizione e' vuota di persone", STUDI_PODCAST.every((s) => /nobody in frame/i.test(s.descrizione)));
prova("ogni descrizione porta una palette", STUDI_PODCAST.every((s) => /Palette:/.test(s.descrizione)));
prova("un preset inesistente non viene inventato", presetById("boh") === null);
// «(not a boom arm)» nella ripresa e' una negazione voluta: la sonda cerca il
// braccio come POSIZIONE dichiarata («on boom arms», «on arms»), non la parola.
prova("ogni studio ha il microfono da tavolo in primo piano, non a braccio", STUDI_PODCAST.every((s) => /desk stand/.test(s.descrizione) && !/on (boom )?arms?\b/.test(s.descrizione)));

console.log("\nLE INQUADRATURE — la regola dei 180 gradi si riusa, non si ricopia");
const o = angoloById("ospite")!, c = angoloById("conduce")!;
prova("l'ospite guarda a sinistra", /LEFT edge/.test(o.camera));
prova("il conduttore guarda a destra", /RIGHT edge/.test(c.camera));
prova("il conduttore e' il controcampo specchiato", /MIRRORED/.test(c.camera) && !/MIRRORED/.test(o.camera));
prova("i posti sono VUOTI", /EMPTY .* seat/.test(o.camera) && /EMPTY .* seat/.test(c.camera));
prova("quattro angoli, id diversi", ANGOLI.length === 4 && new Set(ANGOLI.map((a) => a.id)).size === 4);

console.log("\nIL PROMPT DI UN'INQUADRATURA");
const p = promptAngolazione({ nome: "Studio 1", descrizione: "warm library", angolo: o, formato: "9:16" });
prova("cita il riferimento come la stessa stanza", /same recurring location/.test(p) && /reference photo/.test(p));
prova("vieta le persone", /NO people/.test(p));
prova("porta la camera dell'angolo", p.includes(o.camera));
prova("deterministico", p === promptAngolazione({ nome: "Studio 1", descrizione: "warm library", angolo: o, formato: "9:16" }));
prova("le indicazioni entrano solo se ci sono", !/Adjustments/.test(p) && /Adjustments on this take: più luce/.test(promptAngolazione({ nome: "S", descrizione: null, angolo: o, indicazioni: "più luce", formato: "1:1" })));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
