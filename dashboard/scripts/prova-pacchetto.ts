// Prove di `lib/studio/remotion.ts`: il pacchetto che il worker renderizza.
//
// `npx tsx scripts/prova-pacchetto.ts` dalla cartella dashboard.
//
// È l'ultimo anello: quello che l'editor decide finisce qui, e un errore qui
// non si vede nell'anteprima — si sente nell'MP4.

import { costruisciPacchetto, type ScenaExport } from "../lib/studio/remotion";
import type { Montaggio } from "../lib/studio/montaggio";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

const scene: ScenaExport[] = [
  { id: 1, idx: 1, beat: "hook", speech: "Il bite del dentista costa quattrocentocinquanta euro", duration_s: 6, start_image_url: "f1", video_url: "v1", audio_url: "voce1" },
  { id: 2, idx: 2, beat: "prova", speech: "Questo costa quarantaquattro", duration_s: 5, start_image_url: "f2", video_url: "v2", audio_url: null },
  { id: 3, idx: 2, beat: null, speech: "", duration_s: 4, start_image_url: "b3", video_url: null, audio_url: null, parent_scene_id: 2 },
];
const parole = {
  voce1: [
    { testo: "Il", da: 0.5, a: 0.6 }, { testo: "bite", da: 0.62, a: 0.9 }, { testo: "del", da: 0.92, a: 1.0 },
    { testo: "dentista", da: 1.02, a: 1.5 }, { testo: "costa", da: 2.6, a: 2.9 },
    { testo: "quattrocentocinquanta", da: 2.92, a: 3.8 }, { testo: "euro", da: 3.82, a: 4.1 },
  ],
};
const mont: Montaggio = {
  versione: 1,
  segmenti: [
    { tipo: "scena", scena_id: 1, da: 0.3, a: 1.7, parlato: "Il bite del dentista" },
    { tipo: "scena", scena_id: 1, da: 2.4, a: 4.3, parlato: "costa quattrocentocinquanta euro", zoom: 1.12 },
    { tipo: "scena", scena_id: 2, copertura: { scena_id: 3, dura: 2 } },
  ],
  overlay: [],
  sottotitoli: true,
};
const p = costruisciPacchetto({ nome: "prova", formato: "9:16", scene, montaggio: mont, parole });
const props = JSON.parse(p.files["props.json"]) as { scene: Record<string, unknown>[] };
const [a, b, c] = props.scene;
const ad = p.files["src/Ad.tsx"] ?? "";

console.log("\nLA VOCE SEPARATA");
prova("con la voce separata l'audio della clip è spento (niente due parlati)", a.muto === true && b.muto === true);
prova("senza voce separata la clip si sente", c.muto === false);
prova("la voce separata parte dal punto di taglio del pezzo", b.taglioDa === Math.round(2.4 * 30) && b.voceDa === b.taglioDa && ad.includes("<Audio src={s.audio} startFrom={s.voceDa ?? s.taglioDa ?? 0} />"));

// Il doppiaggio: il pezzo è a 12 s dentro il video originale, la sua voce
// nuova è un file che parte da zero. Dal taglio sarebbe uscita muta.
{
  const dop: ScenaExport[] = [{ id: 7, idx: 1, beat: "parlato", speech: "Ciao a tutti", duration_s: 30, start_image_url: null, video_url: "originale", audio_url: "voce7" }];
  const pd = costruisciPacchetto({ nome: "doppiato", formato: "9:16", scene: dop, parole: { voce7: [{ testo: "Ciao", da: 0.1, a: 0.4 }, { testo: "a", da: 0.45, a: 0.5 }, { testo: "tutti", da: 0.55, a: 0.9 }] },
    montaggio: { versione: 1, overlay: [], sottotitoli: true, segmenti: [{ tipo: "scena", scena_id: 7, da: 12, a: 16, muta: true, voce_da: 0 }] } });
  const [d] = (JSON.parse(pd.files["props.json"]) as { scene: Record<string, unknown>[] }).scene;
  prova("doppiaggio: il video parte dal taglio, la voce dall'inizio del suo file", d.taglioDa === 360 && d.voceDa === 0);
  prova("doppiaggio: i sottotitoli esatti leggono le parole della voce dall'inizio", Array.isArray(d.sottotitoli) && (d.sottotitoli as unknown[]).length > 0 && d.esatti === true);
}

console.log("\nI SOTTOTITOLI");
const sa = a.sottotitoli as { testo: string; da: number; durata: number }[];
const sb = b.sottotitoli as { testo: string; da: number; durata: number }[];
prova("dalle parole vere quando ci sono, e lo dichiara", a.esatti === true && b.esatti === true);
prova("ogni pezzo scrive solo le sue parole", sa.map((r) => r.testo).join(" ") === "Il bite del dentista" && sb.map((r) => r.testo).join(" ") === "costa quattrocentocinquanta euro");
prova("i tempi sono relativi al pezzo (0,5 s nella clip, taglio a 0,3 → 6 frame)", sa[0].da === 6);
prova("senza parole si torna alla stima, dichiarata", c.esatti === false && (c.sottotitoli as unknown[]).length > 0);

console.log("\nZOOM E COPERTURE");
prova("l'avvicinamento arriva al render", b.zoom === 1.12 && a.zoom === undefined && ad.includes("scale(${s.zoom})"));
const cop = c.copertura as { tipo: string; src: string; durata: number } | null;
prova("un inserto di cui c'è solo il frame va come immagine, non come video", cop?.tipo === "immagine" && cop.src === "b3");
prova("il render sa disegnare una copertura immagine", ad.includes('s.copertura.tipo === "immagine"'));
prova("la copertura dura quanto deciso", cop?.durata === 60);

console.log("\nSENZA MONTAGGIO");
{
  const q = costruisciPacchetto({ nome: "x", formato: "9:16", scene, parole });
  const ps = JSON.parse(q.files["props.json"]) as { scene: Record<string, unknown>[] };
  prova("gli inserti non entrano in fila", ps.scene.length === 2);
  prova("anche qui la voce separata spegne la clip", ps.scene[0].muto === true && ps.scene[1].muto === false);
  prova("e i sottotitoli vengono dalle parole vere", ps.scene[0].esatti === true);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
