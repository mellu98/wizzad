// Le prove del montaggio: normalizzazione e durate.
// `npx tsx scripts/prova-montaggio.ts` dalla cartella dashboard.
import { normalizzaMontaggio, durataSegmento, montaggioDaScene, type ScenaPerMontaggio } from "../lib/studio/montaggio";

let ko = 0;
const ok = (c: boolean, m: string) => { if (!c) { ko++; console.log("KO:", m); } };

const scene: ScenaPerMontaggio[] = [
  { id: 1, idx: 1, beat: "hook", speech: "Prima battuta.", duration_s: 8, video_url: "v1", start_image_url: "f1", audio_url: null },
  { id: 2, idx: 2, beat: null, speech: "Seconda.", duration_s: 5, video_url: null, start_image_url: "f2", audio_url: null },
  { id: 3, idx: 3, beat: null, speech: "", duration_s: 6, video_url: null, start_image_url: null, audio_url: null },
];

// Il default: solo le scene con contenuto, in ordine.
const base = montaggioDaScene(scene);
ok(base.segmenti.length === 2, `default: ${base.segmenti.length} segmenti, attesi 2 (la vuota resta fuori)`);

// Un taglio dentro la clip: la durata è a−da.
ok(Math.abs(durataSegmento({ tipo: "scena", scena_id: 1, da: 2, a: 5.5 }, scene[0]) - 3.5) < 0.01, "trim 2→5.5 = 3.5s");
// Senza fine il taglio arriva in fondo.
ok(Math.abs(durataSegmento({ tipo: "scena", scena_id: 1, da: 3 }, scene[0]) - 5) < 0.01, "trim 3→fine = 5s");

// La normalizzazione riporta i tagli dentro la clip e scarta le scene morte.
const { montaggio: m1, scartati } = normalizzaMontaggio({
  versione: 1,
  segmenti: [
    { tipo: "scena", scena_id: 1, da: -3, a: 99 },       // fuori dai bordi
    { tipo: "scena", scena_id: 777 },                     // scena eliminata
    { tipo: "testo", testo: "  ", durata: 3 },            // card vuota
    { tipo: "testo", testo: "Tre numeri", durata: 99 },   // durata assurda
  ],
  overlay: [
    { testo: "OK", da: 5, a: 2, pos: "basso" },           // a < da
    { testo: "", da: 0, a: 3, pos: "basso" },              // vuota
  ],
  sottotitoli: true,
}, scene);
ok(m1.segmenti.length === 2, `normalizza: ${m1.segmenti.length} segmenti, attesi 2`);
const s0 = m1.segmenti[0];
ok(s0.tipo === "scena" && (s0.da ?? 0) === 0 && s0.a == null, "i bordi fuori scala spariscono (=clip intera)");
const s1 = m1.segmenti[1];
ok(s1.tipo === "testo" && s1.durata === 30, `card: durata riportata al tetto (${s1.tipo === "testo" ? s1.durata : "?"})`);
ok(scartati.length === 3, `scartati: ${scartati.length}, attesi 3 (${scartati.join("; ")})`);
ok(m1.overlay.length === 1 && m1.overlay[0].a > m1.overlay[0].da, "overlay: la vuota via, i tempi ordinati");

// Un montaggio vuoto non produce un video vuoto: riparte dalle scene.
const { montaggio: m2 } = normalizzaMontaggio({ versione: 1, segmenti: [], overlay: [], sottotitoli: true }, scene);
ok(m2.segmenti.length === 2, "montaggio vuoto → si riparte da tutte le scene");

console.log(ko === 0 ? "tutto ok" : `${ko} falliti`);
process.exit(ko === 0 ? 0 : 1);
