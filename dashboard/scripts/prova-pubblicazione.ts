/**
 * Prove del copy di pubblicazione (`lib/studio/pubblicazione.ts`).
 *
 * `npx tsx scripts/prova-pubblicazione.ts`. Nessun database, nessuna rete.
 *
 * Il numero che queste prove tengono fermo è uno: **due varianti sono due solo
 * se entrano da porte diverse**. Il resto — titolo troppo lungo, CTA nelle
 * prime tre righe — si vede a occhio; due testi che si somigliano al 90% si
 * vedono solo sul cruscotto, fra una settimana, quando hanno lo stesso CPA.
 */
import {
  prontezza, prontezzaDaScene, briefDaAd, controllaVarianti, misure,
  VARIANTI, SOGLIA_GEMELLE, TITOLO_META_MAX, DESCRIZIONE_MAX,
  type Variante, type SceneBrief, type ProgettoBrief,
} from "../lib/studio/pubblicazione";

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.005 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${n}`); }
  else { ko++; console.log(`  ✗ ${n}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);
const cita = (r: { regola: string }[], pezzo: string) =>
  r.some((x) => x.regola.toLowerCase().includes(pezzo.toLowerCase()));

const scena = (idx: number, speech: string, section: string, extra: Record<string, unknown> = {}) => ({
  idx, speech, section, prompt: "regia", duration_s: 6,
  start_image_url: "img", video_url: "clip", status: "done", ...extra,
});

const COMPLETA = [
  scena(0, "Ho smesso di dirlo a mio marito.", "hook_smetti"),
  scena(1, "Ogni notte alle 3 e 20, sveglia.", "conseguenze"),
  scena(2, "Non è colpa tua: sono scaduti i rimedi.", "non_e_colpa_tua"),
  scena(3, "Il filo d'argento smette di condurre.", "meccanismo_problema"),
  scena(4, "Questo si misura, e te lo dice.", "meccanismo_unico"),
  scena(5, "Provalo la notte che arriva.", "atterraggio_morbido"),
];

titolo("il cancello: solo a lavoro finito");
eq("un'ad completa passa",        prontezzaDaScene(COMPLETA).pronta, true);
eq("e non ha niente da dire",     prontezzaDaScene(COMPLETA).perche, null);
eq("una scena senza clip ferma",
   prontezzaDaScene([...COMPLETA, scena(6, "ciao", "cta", { video_url: null })]).pronta, false);
eq("e dice quale cancello",
   prontezzaDaScene([...COMPLETA, scena(6, "ciao", "cta", { video_url: null })]).stato.stato, "da_animare");
// Il caso che il gate esiste per prendere: tutte le clip ci sono, ma una parla
// ancora al copione di prima. Da fuori l'ad sembra finita.
eq("un ritocco aperto ferma comunque",
   prontezzaDaScene([...COMPLETA.slice(0, 5), scena(5, "x", "cta", { status: "ritocco" })]).pronta, false);
eq("e lo dice in chiaro",
   prontezzaDaScene([...COMPLETA.slice(0, 5), scena(5, "x", "cta", { status: "ritocco" })])
     .perche!.includes("battute di prima"), true);
eq("un'ad senza scene non è pronta",
   prontezza({ scene: 0, conCopy: 0, conRegia: 0, conFrame: 0, conClip: 0, daRidoppiare: 0 }).pronta, false);
eq("una battuta mancante blocca prima di tutto",
   prontezzaDaScene([...COMPLETA, scena(6, "  ", "cta")]).stato.stato, "da_scrivere");

titolo("il brief si monta dall'ad, sempre uguale");
const prog: ProgettoBrief = {
  name: "Sveglia alle 3", angle: "il rimedio scaduto", brief: null,
  lingua: "it", aspect_ratio: "9:16", flow: "paura_agency",
};
const scene: SceneBrief[] = COMPLETA.map((s) => ({ idx: s.idx, speech: s.speech, section: s.section, duration_s: s.duration_s }));
const b = briefDaAd(prog, scene);
eq("l'hook è la prima battuta",   b.hook, "Ho smesso di dirlo a mio marito.");
eq("la chiusura è l'ultima",      b.chiusura, "Provalo la notte che arriva.");
eq("sei battute",                 b.battute, 6);
eq("trentasei secondi",           b.secondi, 36);
eq("il percorso porta le sezioni", b.percorso[2], "non_e_colpa_tua");
eq("l'angolo arriva dal progetto", b.angolo, "il rimedio scaduto");
// Deterministico: due montaggi dello stesso input danno lo stesso brief. È
// quello che permette di rifare il copy e attribuire la differenza al modello.
eq("lo stesso input dà lo stesso brief",
   JSON.stringify(briefDaAd(prog, scene)), JSON.stringify(briefDaAd(prog, [...scene].reverse())));
// Le scene arrivano in ordine di idx anche se il database le restituisce a caso.
eq("l'ordine viene da idx, non dall'elenco",
   briefDaAd(prog, [...scene].reverse()).hook, "Ho smesso di dirlo a mio marito.");
eq("una scena senza battuta non entra nel copione",
   briefDaAd(prog, [...scene, { idx: 9, speech: "   ", section: "cta", duration_s: 3 }]).battute, 6);
eq("ma i suoi secondi sì, perché la clip esiste",
   briefDaAd(prog, [...scene, { idx: 9, speech: "   ", section: "cta", duration_s: 3 }]).secondi, 39);
eq("una sezione ripetuta di fila non si ripete nel percorso",
   briefDaAd(prog, [
     { idx: 0, speech: "a", section: "hook_smetti", duration_s: 5 },
     { idx: 1, speech: "b", section: "hook_smetti", duration_s: 5 },
   ]).percorso, ["hook_smetti"]);
eq("un progetto senza angolo lo dichiara null",
   briefDaAd({ ...prog, angle: "  " }, scene).angolo, null);

titolo("due varianti sane passano");
const A: Variante = {
  testo: "Ho smesso di dirlo a mio marito.\nMi giravo dall'altra parte e aspettavo che passasse.\nCi ho messo 4 anni a capire perché tornava sempre.",
  titolo: "sveglia alle 3, ogni notte",
  descrizione: "il rimedio che scade",
  porta: "confessione",
};
const B: Variante = {
  testo: "Un elettricista mi ha detto che il filo non conduceva più niente.\nStava misurando aria.\nE lì ho capito cosa era successo negli ultimi 8 mesi.",
  titolo: "misurava aria, non argento",
  descrizione: "cosa non conduce piu",
  porta: "origliato",
};
const sano = controllaVarianti([A, B]);
eq("nessun rilievo",         sano.rilievi.length, 0);
eq("ed è consegnabile",      sano.consegnabile, true);
eq("e dichiara quanto si somigliano", sano.somiglianza! < SOGLIA_GEMELLE, true);

titolo("il controllo che conta: due varianti che sono una sola");
const gemella: Variante = {
  ...A,
  testo: "Ho smesso di dirlo a mio marito.\nMi voltavo dall'altra parte e aspettavo che passasse.\nCi ho messo 4 anni a capire perché tornava sempre.",
  porta: "confessione2",
};
const gem = controllaVarianti([A, gemella]);
eq("le gemelle si vedono",   cita(gem.rilievi, "stesso testo riscritto"), true);
eq("e fermano la consegna",  gem.consegnabile, false);
eq("la somiglianza è dichiarata", gem.somiglianza! >= SOGLIA_GEMELLE, true);
eq("stessa porta = slot sprecato",
   cita(controllaVarianti([A, { ...B, porta: "confessione" }]).rilievi, "stessa porta"), true);
eq("e ferma anche quello",
   controllaVarianti([A, { ...B, porta: "confessione" }]).consegnabile, false);
eq(`una variante sola non è un test`,
   cita(controllaVarianti([A]).rilievi, `invece di ${VARIANTI}`), true);

titolo("i campi: quello che non ci sta non si vede");
eq(`un titolo sopra ${TITOLO_META_MAX} caratteri ferma`,
   controllaVarianti([{ ...A, titolo: "mi sveglio alle tre e venti tutte le notti da quattro anni" }, B])
     .rilievi.some((r) => r.gravita === "ferma" && r.regola.includes("caratteri")), true);
eq(`una descrizione sopra ${DESCRIZIONE_MAX} avvisa`,
   cita(controllaVarianti([{ ...A, descrizione: "il rimedio che scade senza dirtelo mai, in silenzio" }, B]).rilievi,
        "non si vede"), true);
eq("una descrizione uguale al titolo avvisa",
   cita(controllaVarianti([{ ...A, descrizione: A.titolo }, B]).rilievi, "non sta lavorando"), true);
eq("un titolo mancante ferma",
   controllaVarianti([{ ...A, titolo: "" }, B]).rilievi.some((r) => r.gravita === "ferma"), true);
eq("una descrizione mancante ferma",
   controllaVarianti([{ ...A, descrizione: "" }, B]).rilievi.some((r) => r.gravita === "ferma"), true);
eq("un testo principale vuoto ferma",
   controllaVarianti([{ ...A, testo: "  " }, B]).rilievi.some((r) => r.gravita === "ferma"), true);

titolo("le prime tre righe sono l'unico spazio che tutti leggono");
eq("una CTA lì dentro ferma",
   controllaVarianti([{ ...A, testo: "Compra ora il rimedio.\nDavvero.\nFidati." }, B])
     .rilievi.some((r) => r.gravita === "ferma" && r.regola.includes("prime tre righe")), true);
// La stessa parola in fondo al testo non è una CTA in apertura.
eq("la stessa parola in fondo non si tocca",
   cita(controllaVarianti([{ ...A, testo: A.testo + "\nriga\nriga\nriga\nCompra ora se ti va." }, B]).rilievi,
        "prime tre righe"), false);
eq("un punto interrogativo in apertura avvisa",
   cita(controllaVarianti([{ ...A, testo: "Dormi male da anni?\n" + A.testo }, B]).rilievi, "interrogativo"), true);
eq("un trattino lungo ferma",
   controllaVarianti([{ ...A, testo: "Ho smesso di dirlo — davvero.\n" + A.testo }, B])
     .rilievi.some((r) => r.gravita === "ferma" && r.regola.includes("Trattino")), true);
eq("un numero a lettere avvisa",
   cita(controllaVarianti([{ ...A, testo: "Ci ho messo quattro anni.\n" + A.testo }, B]).rilievi, "cifre"), true);
eq("ma «4 anni» in cifre no",
   cita(controllaVarianti([A, B]).rilievi, "cifre"), false);

titolo("le misure che finiscono in pagina");
const m = misure(A);
eq("tre righe",                    m.testoRighe, 3);
eq("il titolo si conta in caratteri", m.titolo, A.titolo.length);
eq("la descrizione pure",          m.descrizione, A.descrizione.length);
eq("e le parole del testo",        m.testoParole > 0, true);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
