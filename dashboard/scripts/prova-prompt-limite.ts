// La prova del limite di lunghezza del prompt.
//
// `npx tsx scripts/prova-prompt-limite.ts` dalla cartella dashboard.
//
// Nasce da un errore vero: KIE rifiuta i prompt video oltre 2500 caratteri, e
// il rifiuto arriva prima che il job esista — nessun errore in pagina, la scena
// resta in bozza, e sembra che il sistema si sia bloccato. Le due scene qui
// sotto sono quelle vere che non partivano.
//
// La regola che si verifica: si sacrificano i blocchi generici, MAI la battuta.
// Riusare o generare una clip la cui battuta è stata tagliata significa una
// clip che dice mezza frase.

import { promptVideoDettaglio, promptImmagine, comprimi, NESSUNO_IN_CAMPO, type Blocco } from "../lib/studio/prompting";
import { stileById } from "../lib/studio/styles";
import { NON_DERIVARE, descriviPersonaggio } from "../lib/studio/formati";
import { promptEmozione } from "../lib/studio/emozioni";

let ko = 0;
const ok = (c: boolean, m: string) => { if (!c) { ko++; console.log("KO:", m); } };
const MAX = 2500;

// Le due regie vere del progetto 11, scena 12 (muta) e scena 15 (parlata).
const regia12 = "Split-screen composition: the frame is divided by a clean vertical split line at 50% from the left edge. The two halves are two different worlds shown at the same time, in visual contrast with each other.\nLEFT half (50% of the frame width) — Marco avatar pelato (use the reference photos labeled for this side: same face, same age, same build). Marco hunched over his laptop at the plain desk in the dim minimal home office, cold blue screen light on his face and hands, tense posture Their emotional state: utterly exhausted: heavy drooping eyelids, dark circles under the eyes, slack facial muscles, slumped shoulders, slow drained movements, barely holding themselves up — it must read clearly on the face and body.\nRIGHT half (50% of the frame width) — MAURO UOMO MEDIO ITALIANO FIGO (use the reference photos labeled for this side: same face, same age, same build). Luca rising from the small outdoor café table and stepping out into the bright sunlit street, relaxed easy movement, warm morning light Their emotional state: serene and at peace: soft relaxed gaze, gentle natural smile, slow even breathing, completely unclenched posture — it must read clearly on the face and body.\nBoth halves are rendered in the same visual style and lighting quality; the split line is straight and clean. No text or captions unless specified above.";
const speech15 = "Il pelato consegna il progetto, incassa, e il primo del mese riparte da zero. Ogni volta.";
const direttive15 = "il pelato impassibile vede dei coriandoli che esplodono come festa e fuochi dartifico ma rimane triste e esauso la sua faccia si riempie di coriandoli e non riesce a respirare";

const stile = stileById("clay_pulita")!;  // lo stile vero del progetto 11
const comuni = {
  stileVideo: stile.video,
  // Il personaggio come lo costruisce la rotta, con i dati veri dell'avatar.
  personaggio: descriviPersonaggio("Marco avatar pelato", "classico uomo standard", "frame"),
  riferimenti: "The attached image is the start frame of this shot.",
  movimento: true,
  lingua: "it",
};

// I prompt VERI già inviati da questo progetto misurano 2492, 2477, 2469 e 2388
// caratteri: passati per un pelo. Le scene che non partivano hanno la regia
// appena più lunga, e i 95 caratteri dell'anti-deriva aggiunta di recente le
// hanno spinte oltre il muro. Il margine non era una scelta: era un caso.
const PASSATI_AL_PELO = [2492, 2477, 2469, 2388];
ok(Math.max(...PASSATI_AL_PELO) < MAX, "i prompt passati stavano sotto il limite, per pochi caratteri");
ok(MAX - Math.max(...PASSATI_AL_PELO) < 20, "il margine era di una decina di caratteri: bastava una riga in più");

// Senza limite: il prompt sfonda, ed è esattamente quello che accadeva.
// Il caso reale della scena 12: regia + direttive + la riga della clip muta.
const regia12piena = [
  regia12,
  "Additional development directives for this clip: luca saluta il pelato",
  "Silent clip: nobody speaks, the mouth stays closed and still — the voice-over is laid over in the edit.",
].join("\n");
console.log(`  emozione «stressato» pesa ${(promptEmozione("stressato") ?? "").length} caratteri`);
const senza = promptVideoDettaglio({ regia: regia12piena, speech: null, ...comuni });
console.log(`scena 12 senza limite: ${senza.testo.length} caratteri (il provider ne accetta ${MAX})`);
ok(senza.testo.length > 2200, `la scena 12 sta sul confine: ${senza.testo.length} caratteri contro un muro di ${MAX}`);

// Col limite: rientra, e la regia resta intera perché bastano i sacrifici.
const con12 = promptVideoDettaglio({ regia: regia12piena, speech: null, ...comuni, max: MAX });
console.log(`scena 12 col limite:  ${con12.testo.length} caratteri · compattati: ${con12.tolti.join(", ") || "niente"} · regia troncata: ${con12.troncato}`);
ok(con12.testo.length <= MAX, `scena 12 ancora fuori limite: ${con12.testo.length}`);
ok(con12.testo.includes("Split-screen composition"), "la regia deve restare");

// La scena parlata: la battuta pesa, e non si tocca comunque.
// La scena 15 è il caso che sfondava davvero: regia lunga + emozione + direttive.
const senza15 = promptVideoDettaglio({
  regia: [regia12, promptEmozione("stressato") ?? "", `Additional development directives for this clip: ${direttive15}`].filter(Boolean).join("\n"),
  speech: speech15, ...comuni,
});
console.log(`scena 15 senza limite: ${senza15.testo.length} caratteri`);
ok(senza15.testo.length > MAX, `la scena 15 deve sforare: ${senza15.testo.length}`);

const con15 = promptVideoDettaglio({
  regia: [regia12, promptEmozione("stressato") ?? "", `Additional development directives for this clip: ${direttive15}`].filter(Boolean).join("\n"),
  speech: speech15, ...comuni, max: MAX,
});
console.log(`scena 15 col limite:  ${con15.testo.length} caratteri · compattati: ${con15.tolti.join(", ") || "niente"} · regia troncata: ${con15.troncato}`);
ok(con15.testo.length <= MAX, `scena 15 ancora fuori limite: ${con15.testo.length}`);
ok(con15.testo.includes(speech15), "LA BATTUTA NON SI TOCCA MAI: il lip-sync si aggancia a quelle parole");
ok(con15.testo.includes(stile.video.slice(0, 40)), "il blocco di stile apre e resta");

// Un limite assurdo: si sacrifica tutto il sacrificabile, la battuta resta.
const stretto = promptVideoDettaglio({ regia: regia12, speech: speech15, ...comuni, max: 900 });
ok(stretto.testo.includes(speech15), "anche a 900 caratteri la battuta resta");
ok(stretto.troncato, "a 900 caratteri la regia va accorciata");
console.log(`limite stretto (900):  ${stretto.testo.length} caratteri · troncato: ${stretto.troncato}`);

// Nessun limite dichiarato = niente compressione: non si accorcia per hobby.
const nessuno = promptVideoDettaglio({ regia: regia12, speech: speech15, ...comuni, max: null });
ok(nessuno.tolti.length === 0 && !nessuno.troncato, "senza limite non si tocca niente");

// Il taglio non lascia parole spezzate a metà.
const secco = comprimi(
  [{ nome: "lunga", testo: "Una frase intera. Una seconda frase intera. Una terza che verrà tagliata via perché non ci sta.", peso: "sacro", troncabile: true } as Blocco],
  60,
);
ok(!/\s$/.test(secco.testo) && /[.]$/.test(secco.testo), `taglio pulito: «${secco.testo}»`);

// L'anti-deriva è un extra: si compatta, non si perde il concetto.
const soloDeriva = comprimi([
  { nome: "regia", testo: "x".repeat(400), peso: "sacro", troncabile: true },
  { nome: "anti-deriva", testo: NON_DERIVARE, peso: "extra", corto: "No character drift, no morphing faces." },
], 450);
ok(soloDeriva.testo.includes("No character drift"), "l'anti-deriva sopravvive nella versione corta");

// Quando i blocchi che non si toccano riempiono da soli il limite.
//
// Prima qui non succedeva niente: la regia restava intera, `troncato` restava
// falso, e il prompt partiva lungo il doppio verso un provider che lo rifiuta
// — e il rifiuto arriva PRIMA che il job esista, quindi da fuori sembrava un
// blocco del sistema.
const impossibile = comprimi([
  { nome: "battuta", testo: "y".repeat(500), peso: "sacro" },
  { nome: "stile", testo: "z".repeat(400), peso: "sacro" },
  { nome: "regia", testo: "x".repeat(900), peso: "sacro", troncabile: true },
], 600);
ok(impossibile.troncato, "col sacro già oltre il limite, la regia non resta intera");
ok(!impossibile.testo.includes("x".repeat(900)), "la regia intera non passa più");
ok(impossibile.testo.includes("y".repeat(500)), "la battuta resta: è a quelle parole che si aggancia il lip-sync");
ok(impossibile.sfora, "e si DICHIARA che anche così non ci sta, invece di far finta");

// Il caso opposto: un solo blocco troncabile e nessun altro. Buttarlo
// lascerebbe un prompt vuoto, che non è una compressione ma una cancellazione.
const unico = comprimi(
  [{ nome: "regia", testo: "Una frase intera. Una seconda frase intera. Una terza che verrà tagliata.", peso: "sacro", troncabile: true } as Blocco],
  60,
);
ok(unico.testo.trim().length > 0, "il blocco unico si taglia, non si butta");
ok(unico.testo.length <= 60, `e sta nel limite: ${unico.testo.length}`);

// ── Le mani appartengono a una persona ───────────────────────────────────
//
// Da un'ad vera (progetto 66, 26 clip a voce fuori campo): la riga delle mani
// entrava in OGNI clip, comprese le macro di prodotto dichiarate «no people,
// no hands» e le anatomie scorticate. Due danni, entrambi visti nel girato:
// una mano gigante dentro una macro, e una persona vera che entra in campo
// col prodotto in mano. E la coda «as they talk passionately to the camera»
// contraddiceva, nello stesso prompt, la riga «nobody speaks».
const senzaNessuno = promptVideoDettaglio({
  regia: "Photoreal macro of the guard on a dark table. No people, no hands.",
  speech: null, mani: "prodotto", stileVideo: "Macro.", personaggio: null,
});
ok(!/other hand/.test(senzaNessuno.testo), "senza personaggio in campo la riga delle mani non entra");
ok(!/talk passionately/.test(senzaNessuno.testo), "e nessuno «parla appassionatamente alla camera» in una macro");

const conPersonaMuta = promptVideoDettaglio({
  regia: "Ben sits on the bed.", speech: null, mani: "libere",
  stileVideo: "Clay.", personaggio: "The character is Ben.",
});
ok(/hand is completely free/.test(conPersonaMuta.testo), "con un personaggio in campo le mani si dichiarano");
ok(!/talk passionately/.test(conPersonaMuta.testo), "ma in una clip muta non gli si chiede di parlare alla camera");

const conPersonaParla = promptVideoDettaglio({
  regia: "Ben sits on the bed.", speech: "Ciao, ti spiego una cosa.", mani: "libere",
  stileVideo: "Clay.", personaggio: "The character is Ben.", lingua: "it",
});
ok(/talk passionately/.test(conPersonaParla.testo), "in una clip che parla la riga resta quella di prima");

const selfieSenzaScheda = promptVideoDettaglio({
  regia: "She films herself.", speech: null, mani: "libere",
  stileVideo: "UGC.", personaggio: null, selfie: true,
});
ok(/hand is completely free/.test(selfieSenzaScheda.testo), "un selfie è una persona in campo anche senza scheda personaggio");

// ── La bocca chiusa si dice per ultima, e non si comprime ────────────────
const muta = promptVideoDettaglio({
  regia: "Ben sits on the bed.", speech: null, muta: true, mani: "libere",
  stileVideo: "Clay.", personaggio: "The character is Ben.",
});
ok(/CRITICAL — the lips stay pressed together/.test(muta.testo), "una clip muta porta il blocco della bocca chiusa");
ok(muta.testo.trimEnd().endsWith("voice-over."), "e lo porta in CODA, dove il modello legge per ultimo");
ok(/lips stay pressed together/.test(muta.testo), "e lo dice al positivo: cosa fa la bocca, non solo cosa non fa");
ok(/the subject acts without speaking/.test(muta.testo), "il blocco del movimento non chiede più di «eseguire l'azione della battuta»");
ok(!/performs the action of the line/.test(muta.testo), "quella frase, con un volto in campo, è un invito a recitarla");

const strettissimo = promptVideoDettaglio({
  regia: "x".repeat(3000), speech: null, muta: true, mani: "libere",
  stileVideo: "Clay.", personaggio: "The character is Ben.", max: 600,
});
ok(/lips stay pressed together/.test(strettissimo.testo), "col prompt al limite la bocca chiusa resta: è sacra come la battuta");

const parlata = promptVideoDettaglio({
  regia: "Ben sits.", speech: "Ciao.", mani: "libere",
  stileVideo: "Clay.", personaggio: "The character is Ben.", lingua: "it",
});
ok(!/lips stay pressed together/.test(parlata.testo), "una clip che parla non riceve la bocca chiusa");

// Inserto senza nessuno in campo (misurato il 29/09: stile UGC + bite fra le
// dita = una faccia intera accanto al prodotto).
const insertoVuoto = promptVideoDettaglio({
  regia: `Macro of a clear night guard in its open case on a bedside table.\n${NESSUNO_IN_CAMPO}`,
  speech: null, mani: "prodotto", stileVideo: "Natural homemade-video motion.", selfie: false,
  personaggio: null, riferimenti: null, movimento: true, lingua: "it", voce: null, muta: true, max: null,
});
ok(!/holds the phone themselves|filming themselves/.test(insertoVuoto.testo), "inserto vuoto: niente selfie, nessuno che si riprende");
ok(insertoVuoto.testo.includes("Nobody in frame"), "inserto vuoto: il «nessuno in campo» arriva al modello");
const frameVuoto = promptImmagine({ stile: "Authentic UGC style.", scena: `Macro of the product.\n${NESSUNO_IN_CAMPO}`, camera: null, personaggio: null, fisicita: "Shot on a phone — natural light.", testoDiegetico: false });
ok(!/selfie|waist-up/i.test(frameVuoto), "frame di un inserto vuoto: nessuna inquadratura da selfie");

console.log(ko === 0 ? "tutto ok" : `${ko} falliti`);
process.exit(ko === 0 ? 0 : 1);
