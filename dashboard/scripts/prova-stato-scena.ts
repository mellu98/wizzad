/**
 * Le prove dello stato di una scena dopo un esito.
 *
 * `npx tsx scripts/prova-stato-scena.ts`. Nessun database.
 *
 * I casi vengono dai dati veri del 24/09/2026: un ridoppio fallito che
 * rendeva «completa» un'ad con una clip che dice le parole di prima, una
 * rigenerazione fallita che spegneva una scena buona, quindici scene «clip
 * pronta» con l'errore di tre tentativi prima.
 */

import { dopoAvvio, dopoFallimento, dopoConsegna, effettoBattuta, statoMateriale, eRidoppio } from "../lib/studio/stato-scena";
import { contaScene, statoAd } from "../lib/studio/stato-ad";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const IMG = { kind: "image" as const };
const CLIP = { kind: "video" as const };
const RIDOPPIO = { kind: "video" as const, op: "lipsync" };
const DOPPIATA = { kind: "video" as const, op: "clip_doppiata" };

// ─────────────────────────────────────────────────────────────
sezione("IL RIDOPPIO FALLITO NON CANCELLA IL «DA RIDOPPIARE»");

const inRitocco = { status: "ritocco", start_image_url: "f.png", video_url: "v.mp4" };
const fr = dopoFallimento(inRitocco, RIDOPPIO, "The server is busy, please try again later", "ritocco");
prova("resta in ritocco", fr.status === "ritocco");
prova("…con l'errore vero scritto", fr.error.includes("busy"));
// Il caso che conta: l'ad NON risulta completa.
const ad = [
  { speech: "a", prompt: "p", start_image_url: "f", video_url: "v", status: "done" },
  { speech: "b", prompt: "p", start_image_url: "f", video_url: "v", status: fr.status },
];
prova("…quindi l'ad resta «da ridoppiare», non «completa»", statoAd(contaScene(ad)).stato === "da_ridoppiare");
prova("prima il fallimento scriveva error e l'ad risultava completa",
  statoAd(contaScene([ad[0], { ...ad[1], status: "error" }])).stato === "completa");
prova("anche senza il ricordo di prima, una scena in ritocco resta in ritocco",
  dopoFallimento(inRitocco, RIDOPPIO, "x").status === "ritocco");
prova("una clip rifatta su una scena in ritocco che fallisce: torna in ritocco",
  dopoFallimento({ status: "generating", start_image_url: "f", video_url: "v" }, CLIP, "timeout", "ritocco").status === "ritocco");

sezione("L'AVVIO DEL RIDOPPIO NON FA SEMBRARE PRONTA LA SCENA");
prova("ridoppio su scena in ritocco: resta in ritocco", dopoAvvio(inRitocco, RIDOPPIO).status === undefined);
prova("…e l'errore vecchio si pulisce", dopoAvvio(inRitocco, RIDOPPIO).error === null);
prova("ridoppio su una scena pronta: in generazione", dopoAvvio({ status: "done", video_url: "v" }, RIDOPPIO).status === "generating");
prova("una clip nuova: in generazione", dopoAvvio({ status: "draft", start_image_url: "f" }, CLIP).status === "generating");
prova("un frame non tocca lo stato", dopoAvvio({ status: "done", video_url: "v" }, IMG).status === undefined);
prova("…ma toglie una scena da error", dopoAvvio({ status: "error", start_image_url: null }, IMG).status === "draft");
prova("…e l'errore vecchio si pulisce", dopoAvvio({ status: "error" }, IMG).error === null);

// ─────────────────────────────────────────────────────────────
sezione("UNA RIGENERAZIONE FALLITA NON SPEGNE UNA SCENA BUONA");

const pronta = { status: "done", start_image_url: "f.png", video_url: "v.mp4" };
prova("frame rifatto e fallito su una scena con la clip: resta pronta",
  dopoFallimento(pronta, IMG, "flagged").status === "done");
prova("clip rifatta e fallita con la clip di prima intatta: resta pronta",
  dopoFallimento({ ...pronta, status: "generating" }, CLIP, "timeout", "done").status === "done");
prova("…e l'errore si legge comunque", dopoFallimento(pronta, IMG, "flagged").error === "flagged");
prova("frame rifatto e fallito col frame di prima e senza clip: bozza, non errore",
  dopoFallimento({ status: "draft", start_image_url: "f.png" }, IMG, "x").status === "draft");
prova("primo frame fallito: errore", dopoFallimento({ status: "draft" }, IMG, "x").status === "error");
prova("prima clip fallita: errore", dopoFallimento({ status: "generating", start_image_url: "f" }, CLIP, "x", "draft").status === "error");
prova("clip doppiata fallita senza clip: errore",
  dopoFallimento({ status: "generating", start_image_url: "f" }, DOPPIATA, "x", "draft").status === "error");
prova("l'errore vuoto diventa «fallito», non una stringa vuota", dopoFallimento({ status: "draft" }, IMG, "").error === "fallito");
prova("un errore lunghissimo si tronca a 1000", dopoFallimento({ status: "draft" }, IMG, "x".repeat(5000)).error.length === 1000);

// ─────────────────────────────────────────────────────────────
sezione("IL SUCCESSO PULISCE L'ERRORE");

prova("clip consegnata: pronta e senza errore",
  dopoConsegna({ status: "generating" }, CLIP).status === "done" && dopoConsegna({ status: "generating" }, CLIP).error === null);
prova("clip doppiata consegnata: da ridoppiare", dopoConsegna({ status: "generating" }, DOPPIATA).status === "ritocco");
prova("ridoppio consegnato: pronta", dopoConsegna(inRitocco, RIDOPPIO).status === "done");
prova("frame consegnato su una scena in error: torna bozza",
  dopoConsegna({ status: "error", start_image_url: "nuovo.png" }, IMG).status === "draft");
prova("frame consegnato mentre la clip gira: lo stato non si tocca",
  dopoConsegna({ status: "generating", start_image_url: "f" }, IMG).status === undefined);
prova("…ma l'errore vecchio sparisce", dopoConsegna({ status: "generating" }, IMG).error === null);
prova("statoMateriale: con la clip è pronta", statoMateriale({ status: null, video_url: "v" }) === "done");
prova("eRidoppio riconosce solo il lip-sync", eRidoppio(RIDOPPIO) && !eRidoppio(CLIP) && !eRidoppio(DOPPIATA));

// ─────────────────────────────────────────────────────────────
sezione("LA BATTUTA RISCRITTA SU UNA SCENA GIÀ GIRATA");

const girata = { speech: "Ogni notte digrigni i denti.", status: "done", video_url: "v.mp4", audio_url: "voce.mp3", audio_mode: "auto" };
const cambio = effettoBattuta(girata, "Ogni notte stringi i denti.");
prova("la battuta cambiata manda la clip in ritocco", cambio.patch.status === "ritocco");
prova("…e stacca la voce generata sul testo di prima", cambio.patch.audio_url === null);
prova("…e lo dice", !!cambio.avviso && cambio.avviso.includes("ridoppiare"));
const punt = effettoBattuta(girata, "ogni notte, digrigni i denti!");
prova("maiuscole e punteggiatura non si sentono: niente cambia", !punt.cambiata && Object.keys(punt.patch).length === 0 && punt.avviso === null);
const muta = effettoBattuta({ ...girata, audio_mode: "muta" }, "Testo nuovo per la voce fuori campo.");
prova("clip muta: la clip resta buona", muta.patch.status === undefined);
prova("…ma la voce vecchia si stacca", muta.patch.audio_url === null);
const inserto = effettoBattuta({ ...girata, parent_scene_id: 9 }, "altro");
prova("un inserto non pronuncia niente: nessun ritocco", inserto.patch.status === undefined);
const senzaClip = effettoBattuta({ ...girata, video_url: null, status: "draft", audio_url: null }, "altro testo");
prova("scena ancora da girare: nessun ritocco, niente da staccare", senzaClip.cambiata && Object.keys(senzaClip.patch).length === 0 && senzaClip.avviso === null);
const inVolo = effettoBattuta({ ...girata, video_url: null, status: "generating", audio_url: null }, "altro testo");
prova("clip in generazione sulla battuta vecchia: lo si dice", !!inVolo.avviso && inVolo.avviso.includes("in generazione"));
prova("…senza inventare un ritocco su una clip che non c'è", inVolo.patch.status === undefined);

console.log(`\n${ko === 0 ? "Tutte le prove passano." : `${ko} prove FALLITE su ${ok + ko}.`} (${ok} ok)`);
process.exit(ko === 0 ? 0 : 1);
