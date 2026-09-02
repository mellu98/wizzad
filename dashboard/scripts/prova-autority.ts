// Le prove del formato autority: `npx tsx scripts/prova-autority.ts`.
import { pianoAutority, promptParlante } from "../lib/studio/autority";

let ko = 0;
const ok = (c: boolean, m: string) => { if (!c) { ko++; console.log("KO:", m); } };

// ── Il piano: parlato più prove ──────────────────────────────────────────
const p = pianoAutority([
  { speech: "Il russamento non è un problema di naso.", durata: 5, prova: null },
  { speech: "La mandibola scivola indietro e la via aerea si stringe.", durata: 7, prova: "airway closing in 3D" },
  { speech: "Il bite la tiene avanti tutta la notte.", durata: 6, prova: "the bite in macro" },
  { speech: "E lo senti dalla prima notte.", durata: 4, prova: null },
]);
ok(p.scene.length === 4, `quattro battute: ${p.scene.length}`);
ok(p.clip === 5, `cinque clip in tutto (4 parlato + 1 inserto tenuto): ${p.clip}`);
ok(p.scene[1].inserto === "airway closing in 3D", "il primo inserto resta");
ok(p.scene[2].inserto === null, "il secondo di fila viene tolto");
ok(p.avvisi.some((a) => a.includes("due inserti di fila")), "e lo dice");

// ── Nessuna prova: si dichiara, non si inventa ───────────────────────────
const q = pianoAutority([{ speech: "Ciao a tutti.", durata: 3, prova: null }]);
ok(q.clip === 1, "senza inserti le clip sono solo le battute");
ok(q.avvisi.some((a) => a.includes("Nessuna prova")), "e lo dichiara");

// ── Le durate restano dentro il motore ───────────────────────────────────
const r = pianoAutority([{ speech: "x", durata: 40, prova: null }]);
ok(r.scene[0].durata === 15, `una battuta da 40s si taglia a 15: ${r.scene[0].durata}`);

// ── Il prompt del greenscreen dice le cose che servono al key ────────────
const g = promptParlante({ modo: "greenscreen", descrizione: "camicia bianca", formato: "9:16" });
ok(g.includes("CHROMA GREEN"), "il fondo verde è dichiarato");
ok(g.toLowerCase().includes("keyed"), "e si dice che verrà scontornato");
ok(g.includes("camicia bianca"), "il vestiario entra nel prompt");
ok(g.includes("9:16"), "il formato pure");
const a = promptParlante({ modo: "ambiente", formato: "16:9" });
ok(!a.includes("CHROMA"), "in ambiente niente fondo verde");

// «Nel suo ambiente» senza dire QUALE ambiente e' una stanza a caso a ogni
// posa. Il luogo entra nel prompt solo li': su greenscreen non c'e' un posto.
const conLuogo = promptParlante({ modo: "ambiente", luogo: "studio medico, libreria dietro", formato: "9:16" });
ok(conLuogo.includes("studio medico, libreria dietro"), "in ambiente il luogo entra nel prompt");
const verde = promptParlante({ modo: "greenscreen", luogo: "studio medico", formato: "9:16" });
ok(!verde.includes("studio medico"), "su greenscreen il luogo si ignora: lo sfondo lo mette il montaggio");
ok(promptParlante({ modo: "ambiente", formato: "9:16" }) === promptParlante({ modo: "ambiente", luogo: "  ", formato: "9:16" }), "un luogo vuoto non cambia il prompt");

console.log(ko === 0 ? "OK — tutte le prove passate" : `${ko} prove fallite`);
process.exit(ko === 0 ? 0 : 1);
