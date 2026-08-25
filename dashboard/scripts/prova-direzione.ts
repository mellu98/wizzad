// Le prove del completamento: `npx tsx scripts/prova-direzione.ts`.
//
// Il caso che le ha fatte nascere è reale: un'ad podcast da 28 scene con due
// soli volti assegnati. Le altre 26 sarebbero state generate con l'avatar del
// progetto — cioè con la faccia dell'ospite anche nelle domande.
import { completaDirezione, type ScenaDaCompletare } from "../lib/studio/completa-direzione";

let ko = 0;
const ok = (c: boolean, m: string) => { if (!c) { ko++; console.log("KO:", m); } };

const base = (i: number, p: Partial<ScenaDaCompletare> = {}): ScenaDaCompletare => ({
  id: 100 + i, idx: i, beat: null, speech: `battuta ${i}`, avatar_id: null,
  luogo_id: null, ambiente_id: null, shot: null, audio_mode: "auto",
  voice_id: null, start_image_url: null, ...p,
});

// ── 1. Il dialogo col beat: il volto lo dice il beat ─────────────────────
const conBeat = [
  base(0, { beat: "Domanda" }), base(1, { beat: "Risposta" }),
  base(2, { beat: "Domanda" }), base(3, { beat: "Risposta" }),
];
const a = completaDirezione(conBeat, { avatarId: 5, hostAvatarId: 8, luogoId: 3, ambienteId: null, setUrl: "https://x/set.jpg", voci: { 5: "voceOspite", 8: "voceHost" } });
ok(a.dueVoci, "due volti distinti = dialogo");
ok(a.patch.length === 4, `quattro patch, ${a.patch.length}`);
ok(a.patch[0].campi.avatar_id === 8, "Domanda → chi conduce");
ok(a.patch[1].campi.avatar_id === 5, "Risposta → ospite");
ok(a.patch[0].campi.voice_id === "voceHost", "la voce segue il volto");
ok(a.patch[0].campi.luogo_id === 3, "il luogo scende dal progetto");
ok(a.patch[0].campi.shot === "libere", "le mani prendono il default dichiarato");
ok(a.bloccanti.length === 0, `niente bloccanti: ${a.bloccanti.join(" | ")}`);

// ── 2. Senza beat: si alterna partendo da chi conduce ────────────────────
const b = completaDirezione([base(0), base(1), base(2)], { avatarId: 5, hostAvatarId: 8, luogoId: null, ambienteId: null });
ok(b.patch[0].campi.avatar_id === 8 && b.patch[1].campi.avatar_id === 5 && b.patch[2].campi.avatar_id === 8,
  "senza beat l'alternanza parte da chi conduce");

// ── 3. Un b-roll non prende volto e non inverte i turni ──────────────────
const conBroll = [
  base(0, { beat: "Domanda" }),
  base(1, { audio_mode: "muta", speech: null }),
  base(2, { beat: "Risposta" }),
  base(3),
];
const c = completaDirezione(conBroll, { avatarId: 5, hostAvatarId: 8, luogoId: null, ambienteId: null });
const perId = new Map(c.patch.map((p) => [p.id, p]));
ok(perId.get(101)?.campi.avatar_id === undefined, "l'inserto muto resta senza volto");
ok(perId.get(102)?.campi.avatar_id === 5, "dopo l'inserto i turni non si invertono");
ok(perId.get(103)?.campi.avatar_id === 8, "e l'alternanza riprende da dove era");

// ── 4. Niente si sovrascrive ─────────────────────────────────────────────
const gia = [base(0, { beat: "Domanda", avatar_id: 99, shot: "prodotto", luogo_id: 7, voice_id: "mia" })];
const d = completaDirezione(gia, { avatarId: 5, hostAvatarId: 8, luogoId: 3, ambienteId: null, voci: { 99: "altra" } });
ok(d.patch.length === 0, `una scena completa non produce patch: ${JSON.stringify(d.patch)}`);

// ── 5. Un volto solo: tutte le scene sono sue ────────────────────────────
const e = completaDirezione([base(0), base(1)], { avatarId: 5, hostAvatarId: null, luogoId: null, ambienteId: null });
ok(!e.dueVoci, "un volto solo non è un dialogo");
ok(e.patch.every((p) => p.campi.avatar_id === 5), "tutte le scene prendono il volto del progetto");

// ── 6. I bloccanti: quello che il completamento NON risolve ──────────────
const f = completaDirezione([base(0), base(1)], { avatarId: 5, hostAvatarId: 8, luogoId: null, ambienteId: null, voci: { 5: "x", 8: "x" } });
ok(f.bloccanti.some((x) => x.includes("STESSA voce")), "due voci uguali si dichiarano");
ok(f.bloccanti.some((x) => x.includes("luogo")), "nessun luogo sulla serie si dichiara");
const g = completaDirezione([base(0)], { avatarId: null, hostAvatarId: null, luogoId: 3, ambienteId: null });
ok(g.bloccanti.some((x) => x.includes("Nessun personaggio")), "nessun personaggio si dichiara");

// ── 7. I frame per camera, dove esistono ─────────────────────────────────
const h = completaDirezione([base(0, { beat: "Domanda" }), base(1, { beat: "Risposta" })], {
  avatarId: 5, hostAvatarId: 8, luogoId: null, ambienteId: null,
  frameConduce: "https://x/host.jpg", frameOspite: "https://x/guest.jpg",
});
ok(h.patch[0].campi.start_image_url === "https://x/host.jpg", "la domanda parte dalla camera di chi conduce");
ok(h.patch[1].campi.start_image_url === "https://x/guest.jpg", "la risposta da quella dell'ospite");

// ── 8. La diagnosi conta quello che manca davvero ────────────────────────
ok(a.senzaVolto === 4 && a.senzaMani === 4, `diagnosi: ${a.senzaVolto} volti, ${a.senzaMani} mani`);
ok(c.senzaVolto === 3, `l'inserto muto non conta come «senza volto»: ${c.senzaVolto}`);

// ── 9. Il caso reale: due volti sulle SCENE, nessun host sul progetto ────
//
// È l'ad da 28 scene che ha fatto nascere tutto questo: le prime due scene
// avevano due avatar diversi assegnati a mano, il progetto non dichiarava
// nessun conduttore, e tutte le altre erano vuote. Prima il completamento
// avrebbe messo lo stesso volto ovunque — cioè l'errore che doveva evitare.
const reale = [
  base(0, { beat: "Hook", avatar_id: 29 }),
  base(1, { beat: "Hook", avatar_id: 28 }),
  base(2, { beat: "Hook" }),
  base(3, { beat: "Hook" }),
  base(4, { beat: "Problema" }),
  base(5, { beat: "Problema" }),
];
const r = completaDirezione(reale, { avatarId: 29, hostAvatarId: null, luogoId: 1, ambienteId: null });
ok(r.dueVoci, "due avatar diversi nelle scene bastano a riconoscere un dialogo");
const v = new Map(r.patch.map((p) => [p.id, p.campi.avatar_id]));
ok(v.get(102) === 29, `dopo 29 e 28 la terza torna a 29: ${v.get(102)}`);
ok(v.get(103) === 28, `e la quarta a 28: ${v.get(103)}`);
ok(v.get(104) === 29 && v.get(105) === 28, "l'alternanza prosegue oltre il cambio di beat");
ok(r.bloccanti.some((x) => x.includes("dedotto dalle scene")), "e si dice che il progetto non dichiara chi conduce");

// ── 10. Il set: senza, i vestiti cambiano fra una clip e l'altra ─────────
const senzaSet = completaDirezione([base(0)], { avatarId: 5, hostAvatarId: null, luogoId: 3, ambienteId: null });
ok(senzaSet.bloccanti.some((x) => x.includes("set bloccato")), "il set mancante si dichiara");
const conSet = completaDirezione([base(0)], { avatarId: 5, hostAvatarId: null, luogoId: 3, ambienteId: null, setUrl: "https://x/s.jpg" });
ok(!conSet.bloccanti.some((x) => x.includes("set bloccato")), "col set non si dice niente");

console.log(ko === 0 ? "OK — tutte le prove passate" : `${ko} prove fallite`);
process.exit(ko === 0 ? 0 : 1);
