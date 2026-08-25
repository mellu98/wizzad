/**
 * Le prove del formato «voce fuori campo».
 *
 * `npx tsx scripts/prova-voiceover.ts`. Nessun database.
 *
 * Qui si decide quante clip esci a pagare e quanto durano. Un errore da questa
 * parte non si vede come un errore: si vede come un'ad montata in cui la voce
 * finisce prima del video, o un buco nero in mezzo — e lo scopri dopo aver
 * pagato tutte le clip.
 */

import { pianoVoiceover, spezza, arrotondaAiMotori, promptScenaVoce, DURATE } from "../lib/studio/voiceover";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const COPIONE = [
  "Ho comprato tre bite anti-russamento in un anno.",
  "Il primo mi ha spostato la mascella e mi sono svegliato con l'emicrania per una settimana.",
  "Il secondo era così grosso che non riuscivo a chiudere la bocca, e alla fine dormivo peggio di prima.",
  "Poi ho capito qual era il problema, quello vero, quello che nessuno ti dice quando compri: nessuno di quei due teneva conto di come è fatta la MIA bocca, perché erano stampi universali, uguali per tutti, venduti a chiunque a qualunque età, con qualunque dentatura, e stampati una volta sola in fabbrica.",
  "Ok.",
  "Questo si adatta in cinque minuti con l'acqua calda.",
].join(" ");

// ─────────────────────────────────────────────────────────────
sezione("IL COPIONE DIVENTA CLIP, TAGLIANDO DOVE LA VOCE RESPIRA");

const pezzi = spezza(COPIONE);
prova("nessun pezzo taglia una parola a metà", pezzi.every((p) => !/\w-$/.test(p)));
prova("«Ok.» da solo non diventa una clip: si accorpa alla vicina",
  !pezzi.includes("Ok.") && pezzi.some((p) => p.includes("Ok.")));
// Una frase che da sola sfora la clip più lunga: si divide sulle VIRGOLE, mai
// a metà di una parola — nel parlato un taglio a metà sillaba si sente.
prova("la frase più lunga della clip massima viene spezzata sulle virgole",
  pezzi.filter((p) => p.startsWith("Poi ho capito") || p.includes("uguali per tutti")).length >= 2);
prova("e nessun pezzo supera il tetto della clip più lunga",
  pezzi.every((p) => p.split(/\s+/).filter(Boolean).length <= 31));

// ─────────────────────────────────────────────────────────────
sezione("LE DURATE SONO QUELLE CHE I MOTORI ACCETTANO");

prova("si arrotonda SEMPRE per eccesso: in giù si taglia l'ultima parola",
  arrotondaAiMotori(6) === 8 && arrotondaAiMotori(5) === 5 && arrotondaAiMotori(9) === 10);
prova("oltre la più lunga si resta alla più lunga", arrotondaAiMotori(40) === DURATE[DURATE.length - 1]);

const piano = pianoVoiceover(COPIONE, { modo: "broll" });
prova("ogni clip ha una durata del catalogo",
  piano.scene.every((s) => (DURATE as readonly number[]).includes(s.durata)));
prova("la durata dell'ad è la somma delle clip",
  piano.secondi === piano.scene.reduce((a, s) => a + s.durata, 0));

// ─────────────────────────────────────────────────────────────
sezione("NEL B-ROLL NON SI VEDE NESSUNO");

prova("nessuna scena col volto", piano.scene.every((s) => !s.conVolto));
prova("e il prompt lo DICE, invece di sperarlo",
  /No people in frame/.test(promptScenaVoce({ modo: "broll", conVolto: false, cosaSiVede: "Il bite sul comodino." })));

// ─────────────────────────────────────────────────────────────
sezione("NEL RACCONTO IL PROTAGONISTA C'È, MA NON PARLA");

const rac = pianoVoiceover(COPIONE, { modo: "racconto", ogniQuante: 2 });
prova("il volto si alterna, non sta ovunque",
  rac.scene.some((s) => s.conVolto) && rac.scene.some((s) => !s.conVolto));
prova("la prima scena è sua: l'ad si apre su chi racconta", rac.scene[0].conVolto);
prova("la bocca chiusa è un'istruzione scritta, non un augurio",
  /does NOT speak/.test(promptScenaVoce({ modo: "racconto", conVolto: true, cosaSiVede: "Lui guarda il telefono." })));
prova("col volto in OGNI scena arriva l'avviso",
  pianoVoiceover(COPIONE, { modo: "racconto", ogniQuante: 1 }).avvisi.some((a) => /ritratto lungo/.test(a)));

// ─────────────────────────────────────────────────────────────
sezione("IL CONTO SI DICHIARA PRIMA");

prova("oltre il tetto di scene si avvisa invece di accodare",
  pianoVoiceover(Array(40).fill("Una frase che dura il giusto per una clip intera.").join(" "), { modo: "broll", maxScene: 12 })
    .avvisi.some((a) => /12/.test(a)));
prova("e le scene restituite non superano mai il tetto",
  pianoVoiceover(Array(40).fill("Una frase che dura il giusto per una clip intera.").join(" "), { modo: "broll", maxScene: 12 })
    .scene.length === 12);
prova("un copione vuoto lo dice, non produce una clip fantasma",
  pianoVoiceover("   ", { modo: "broll" }).scene.length === 0 &&
  pianoVoiceover("   ", { modo: "broll" }).avvisi.some((a) => /vuoto/.test(a)));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
