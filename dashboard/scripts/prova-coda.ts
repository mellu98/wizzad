/**
 * Le prove della coda.
 *
 * `npx tsx scripts/prova-coda.ts`. Nessun database.
 *
 * Qui si decide chi genera per primo e chi aspetta. Un errore da questa parte
 * non si vede come un errore: si vede come «il sistema è lento», oppure come
 * un cliente servito e un altro fermo — e nessuno dei due sa perché.
 */

import {
  posti, prossime, riprova, previsione, statoPool,
  pianoAccodamento, prontaPerAvvio, attesaScaduta, regiaScena,
  IN_VOLO_PER_BRAND, IN_VOLO_TOTALE, TENTATIVI_MAX, SOSPENSIONE_CREDITI_S,
  type VoceCoda, type ScenaCoda,
} from "../lib/studio/coda-conti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const v = (id: number, brand: string, ordine: number, extra: Partial<VoceCoda> = {}): VoceCoda => ({
  id, brand, progetto: 1, tipo: "image", ordine, tentativi: 0, riprova_dopo: null, ...extra,
});

// ─────────────────────────────────────────────────────────────
sezione("QUANTI POSTI SONO LIBERI");

prova("coda vuota: tutti i posti del brand", posti(0, 0).liberi === IN_VOLO_PER_BRAND);
prova("brand al tetto: nessun posto", posti(IN_VOLO_PER_BRAND, 6).liberi === 0);
prova("…e lo dice: è il tetto del brand", posti(IN_VOLO_PER_BRAND, 6).motivo === "tetto_brand");
prova("brand libero ma sistema pieno: nessun posto",
  posti(0, IN_VOLO_TOTALE).liberi === 0);
prova("…e lo dice: è il tetto totale", posti(0, IN_VOLO_TOTALE).motivo === "tetto_totale");
prova("vince il vincolo più stretto",
  posti(2, IN_VOLO_TOTALE - 1).liberi === 1);
prova("mai negativo, anche se qualcuno ha sforato",
  posti(99, 99).liberi === 0);

// ─────────────────────────────────────────────────────────────
sezione("DI CHI È IL TURNO");

// Il caso che conta: un cliente accoda cento cose, un altro ne accoda una.
const affollata = [
  ...Array.from({ length: 100 }, (_, i) => v(i + 1, "grosso", i)),
  v(500, "piccolo", 0),
];
const scelte = prossime(affollata, new Map([["grosso", 6], ["piccolo", 6]]), "2026-08-22T10:00:00Z");
prova("chi ha accodato una cosa sola viene servito subito",
  scelte.some((x) => x.brand === "piccolo"));
prova("…al primo giro, non dopo le cento dell'altro",
  scelte[0].brand === "grosso" && scelte[1].brand === "piccolo");
prova("il brand grosso non prende più dei suoi posti",
  scelte.filter((x) => x.brand === "grosso").length === 6);
prova("in tutto si prendono solo i posti disponibili", scelte.length === 7);

// Dentro un brand l'ordine è quello delle scene.
const unBrand = prossime([v(3, "a", 2), v(1, "a", 0), v(2, "a", 1)], new Map([["a", 2]]), "2026-08-22T10:00:00Z");
prova("dentro il brand vince l'ordine, non l'id",
  unBrand[0].ordine === 0 && unBrand[1].ordine === 1);

prova("a parità di ordine decide l'id: due giri danno lo stesso risultato",
  prossime([v(9, "a", 0), v(4, "a", 0)], new Map([["a", 1]]), "2026-08-22T10:00:00Z")[0].id === 4);

// L'ordine dei brand non deve dipendere da come arrivano nell'array.
const g1 = prossime([v(1, "zeta", 0), v(2, "alfa", 0)], new Map([["zeta", 1], ["alfa", 1]]), "2026-08-22T10:00:00Z");
const g2 = prossime([v(2, "alfa", 0), v(1, "zeta", 0)], new Map([["zeta", 1], ["alfa", 1]]), "2026-08-22T10:00:00Z");
prova("l'ordine dei brand è deterministico",
  g1.map((x) => x.brand).join() === g2.map((x) => x.brand).join());

// La corsia preferenziale (piano C): dentro il giro passa per prima, ma il
// giro resta un giro — non toglie i posti a nessuno, decide chi entra quando
// i posti globali sono meno dei pretendenti.
const conCorsia = prossime(
  [v(1, "alfa", 0), v(2, "zeta", 0)],
  new Map([["alfa", 1], ["zeta", 1]]),
  "2026-08-22T10:00:00Z",
  new Set(["zeta"]),
);
prova("la corsia serve il suo brand per primo anche se alfabeticamente ultimo",
  conCorsia[0].brand === "zeta" && conCorsia[1].brand === "alfa");
prova("senza corsia l'ordine resta alfabetico",
  prossime([v(1, "alfa", 0), v(2, "zeta", 0)], new Map([["alfa", 1], ["zeta", 1]]), "2026-08-22T10:00:00Z")[0].brand === "alfa");
const corsiaNonRuba = prossime(
  [v(1, "alfa", 0), v(2, "zeta", 0), v(3, "zeta", 1)],
  new Map([["alfa", 1], ["zeta", 6]]),
  "2026-08-22T10:00:00Z",
  new Set(["zeta"]),
);
prova("la corsia non toglie il posto all'altro brand: il giro resta un giro",
  corsiaNonRuba.some((x) => x.brand === "alfa"));

prova("un brand senza posti non viene servito",
  prossime([v(1, "a", 0)], new Map([["a", 0]]), "2026-08-22T10:00:00Z").length === 0);
prova("coda vuota: nessuna scelta",
  prossime([], new Map([["a", 6]]), "2026-08-22T10:00:00Z").length === 0);

// Le voci in attesa di riprova non si toccano prima del tempo.
const conAttesa = [v(1, "a", 0, { riprova_dopo: "2026-08-22T11:00:00Z" }), v(2, "a", 1)];
prova("una voce in attesa di riprova viene saltata",
  prossime(conAttesa, new Map([["a", 6]]), "2026-08-22T10:00:00Z").every((x) => x.id !== 1));
prova("…e viene ripresa quando è ora",
  prossime(conAttesa, new Map([["a", 6]]), "2026-08-22T11:30:00Z").some((x) => x.id === 1));

// ─────────────────────────────────────────────────────────────
sezione("QUANDO SI RIPROVA");

prova("un 500 del fornitore si riprova", riprova("KIE HTTP 503", 0).azione === "riprova");
prova("…dopo 30 secondi la prima volta",
  (riprova("KIE HTTP 503", 0) as { fra: number }).fra === 30);
prova("…dopo 2 minuti la seconda",
  (riprova("KIE HTTP 503", 1) as { fra: number }).fra === 120);
prova("…dopo 8 minuti la terza",
  (riprova("KIE HTTP 503", 2) as { fra: number }).fra === 480);
prova(`alla ${TENTATIVI_MAX + 1}ª ci si arrende`,
  riprova("KIE HTTP 503", TENTATIVI_MAX).azione === "arrenditi");

// Cambiato di proposito rispetto alla prima versione: «arrenditi» sui crediti
// finiti trasformava una ricarica mancante in ventotto voci morte da
// riaccodare a mano. Riprovare SUBITO non li fa tornare — una ricarica sì.
prova("crediti finiti: si SOSPENDE il brand, la voce non muore",
  riprova("Insufficient credits", 0).azione === "sospendi");
prova("…per mezz'ora, il tempo di una ricarica",
  (riprova("Insufficient credits", 0) as { fra: number }).fra === SOSPENSIONE_CREDITI_S);
prova("«please top up» è la stessa famiglia",
  riprova("please top-up your account", 0).azione === "sospendi");
prova("dopo otto sospensioni ci si arrende: quattro ore a secco non sono un'attesa",
  riprova("Insufficient credits", 8).azione === "arrenditi");
prova("…alla settima ancora no", riprova("Insufficient credits", 7).azione === "sospendi");
prova("modello inesistente non si riprova",
  riprova("model not found", 0).azione === "arrenditi");
prova("prompt rifiutato dalla policy non si riprova",
  riprova("Content rifiutato: safety", 0).azione === "arrenditi");
prova("chiave sbagliata non si riprova",
  riprova("401 Unauthorized", 0).azione === "arrenditi");
prova("un errore di rete generico si riprova",
  riprova("fetch failed", 0).azione === "riprova");
prova("un timeout si riprova", riprova("network timeout", 0).azione === "riprova");

// ─────────────────────────────────────────────────────────────
sezione("COSA SI ACCODA — il piano di un progetto");

const SCENE: ScenaCoda[] = [
  { id: 1, idx: 0, prompt: "regia", start_image_url: null, video_url: null, status: "draft" },
  { id: 2, idx: 1, prompt: "regia", start_image_url: "f.png", video_url: null, status: "draft" },
  { id: 3, idx: 2, prompt: "regia", start_image_url: "f.png", video_url: "v.mp4", status: "done" },
  { id: 4, idx: 3, prompt: null, start_image_url: null, video_url: null, status: "draft" },
  { id: 5, idx: 4, prompt: "regia", start_image_url: "f.png", video_url: "v.mp4", status: "ritocco" },
];
const piano = pianoAccodamento(SCENE);
prova("la scena senza frame accoda immagine E clip",
  piano.some((v) => v.scene_id === 1 && v.tipo === "immagine") &&
  piano.some((v) => v.scene_id === 1 && v.tipo === "video"));
prova("la scena col frame accoda solo la clip",
  !piano.some((v) => v.scene_id === 2 && v.tipo === "immagine") &&
  piano.some((v) => v.scene_id === 2 && v.tipo === "video"));
prova("la scena completa non accoda niente",
  !piano.some((v) => v.scene_id === 3));
prova("la scena senza regia si salta, come nel batch",
  !piano.some((v) => v.scene_id === 4));
prova("la scena in ritocco accoda il ridoppio, non una clip nuova",
  piano.some((v) => v.scene_id === 5 && v.tipo === "lipsync") &&
  !piano.some((v) => v.scene_id === 5 && v.tipo === "video"));
prova("una scena con la clip ma senza frame (ripresa dalla libreria) non accoda un frame da pagare",
  pianoAccodamento([{ id: 9, idx: 5, prompt: "regia", start_image_url: null, video_url: "lib.mp4", status: "done" }]).length === 0);
prova("…e se il frame era già in coda, all'avvio è inutile",
  prontaPerAvvio("immagine", { start_image_url: null, video_url: "lib.mp4", status: "done" }).esito === "inutile");
// Col ridoppio in volo la scena resta in `ritocco` (stato-scena.ts): è il
// volo a dire che non si riaccoda, o un secondo «Genera tutto» ne paga due.
prova("ridoppio già in volo: non se ne accoda un secondo",
  !pianoAccodamento(SCENE, { video: new Set([5]) }).some((v) => v.scene_id === 5));
// ─────────────────────────────────────────────────────────────
// LA REGIA DI UN INSERTO
//
// Un b-roll non ha battuta e non ha un campo regia: quello che si scrive nel
// riquadro B-ROLL finisce in `direttive`. Finché il piano guardava solo
// `prompt`, ogni inserto aggiunto a mano veniva scartato come «scena senza
// regia» — e «Genera tutto» lo saltava in silenzio.
sezione("LA REGIA DI UN INSERTO");

prova("la battuta usa il suo prompt",
  regiaScena({ prompt: "regia", direttive: "nota", parent_scene_id: null }) === "regia");
prova("la battuta SENZA prompt non prende le direttive: non è un inserto",
  regiaScena({ prompt: null, direttive: "nota", parent_scene_id: null }) === "");
prova("l'inserto senza prompt gira con quello che c'è scritto nel riquadro",
  regiaScena({ prompt: null, direttive: "la confezione in mano, macro", parent_scene_id: 7 })
    === "la confezione in mano, macro");
prova("l'inserto col prompt tiene il prompt: la regia scritta dall'AI vince",
  regiaScena({ prompt: "macro of the pack", direttive: "la confezione", parent_scene_id: 7 })
    === "macro of the pack");
prova("l'inserto vuoto resta vuoto",
  regiaScena({ prompt: "  ", direttive: null, parent_scene_id: 7 }) === "");

{
  const p2 = pianoAccodamento([
    { id: 20, idx: 1, prompt: "regia", start_image_url: null, video_url: null, status: "draft" },
    { id: 21, idx: 1, prompt: null, direttive: "la confezione in mano", start_image_url: null, video_url: null, status: "draft", parent_scene_id: 20 },
  ]);
  prova("l'inserto scritto a mano entra nel piano: frame e clip",
    p2.some((v) => v.scene_id === 21 && v.tipo === "immagine") &&
    p2.some((v) => v.scene_id === 21 && v.tipo === "video"));
}

{
  // Un secondo «Genera tutto» con un frame ancora in volo non ne accoda un
  // secondo: doppio addebito, e vinceva l'ultimo a scrivere l'URL.
  const p3 = pianoAccodamento([
    { id: 30, idx: 1, prompt: "regia", start_image_url: null, video_url: null, status: "draft" },
    { id: 31, idx: 2, prompt: "regia", start_image_url: "f.png", video_url: null, status: "draft" },
  ], { immagine: new Set([30]), video: new Set([31]) });
  prova("il frame in volo non si riaccoda", !p3.some((v) => v.scene_id === 30 && v.tipo === "immagine"));
  prova("…ma la sua clip sì: aspetterà il frame all'avvio", p3.some((v) => v.scene_id === 30 && v.tipo === "video"));
  prova("la clip in volo non si riaccoda", !p3.some((v) => v.scene_id === 31));
  prova("senza in-volo il piano è quello di sempre", pianoAccodamento([
    { id: 30, idx: 1, prompt: "regia", start_image_url: null, video_url: null, status: "draft" },
  ]).length === 2);
}

prova("le immagini vengono prima delle clip, i ridoppi in fondo",
  Math.max(...piano.filter((v) => v.tipo === "immagine").map((v) => v.ordine)) <
  Math.min(...piano.filter((v) => v.tipo === "video").map((v) => v.ordine)) &&
  Math.max(...piano.filter((v) => v.tipo === "video").map((v) => v.ordine)) <
  Math.min(...piano.filter((v) => v.tipo === "lipsync").map((v) => v.ordine)));

// ─────────────────────────────────────────────────────────────
sezione("QUANDO UNA VOCE È PRONTA");

prova("immagine senza frame: si avvia",
  prontaPerAvvio("immagine", { start_image_url: null, video_url: null, status: "draft" }).esito === "avvia");
prova("immagine col frame già arrivato: inutile, si chiude senza spendere",
  prontaPerAvvio("immagine", { start_image_url: "f.png", video_url: null, status: "draft" }).esito === "inutile");
prova("clip senza frame: ASPETTA, non fallisce",
  prontaPerAvvio("video", { start_image_url: null, video_url: null, status: "draft" }).esito === "aspetta");
prova("clip col frame: si avvia",
  prontaPerAvvio("video", { start_image_url: "f.png", video_url: null, status: "draft" }).esito === "avvia");
prova("clip già fatta: inutile",
  prontaPerAvvio("video", { start_image_url: "f.png", video_url: "v.mp4", status: "done" }).esito === "inutile");
prova("ridoppio su scena in ritocco: si avvia",
  prontaPerAvvio("lipsync", { start_image_url: "f.png", video_url: "v.mp4", status: "ritocco" }).esito === "avvia");
prova("ridoppio su scena non più in ritocco: inutile",
  prontaPerAvvio("lipsync", { start_image_url: "f.png", video_url: "v.mp4", status: "done" }).esito === "inutile");

prova("un'attesa di 30 minuti non è scaduta",
  !attesaScaduta("2026-08-22T10:00:00Z", "2026-08-22T10:30:00Z"));
prova("un'attesa di 41 minuti sì: il frame non sta arrivando",
  attesaScaduta("2026-08-22T10:00:00Z", "2026-08-22T10:41:00Z"));

// ─────────────────────────────────────────────────────────────
sezione("QUANTO MANCA");

const p1 = previsione(28, 0, 6, 41);
prova("28 immagini a 6 per volta, 41s l'una: 5 giri", p1.secondi === 5 * 41);
prova("…e restano 28", p1.restano === 28);
prova("quelle in volo contano nel totale", previsione(20, 8, 6, 41).restano === 28);
prova("coda finita: zero secondi, non null", previsione(0, 0, 6, 41).secondi === 0);
prova("senza mediana misurata non si inventa un tempo",
  previsione(28, 0, 6, null).secondi === null);
prova("…ma quante restano si sa lo stesso", previsione(28, 0, 6, null).restano === 28);
prova("zero posti non produce una divisione per zero",
  previsione(28, 0, 0, 41).secondi === null);

// ─────────────────────────────────────────────────────────────
sezione("IL POOL DEL FORNITORE");

// nano-banana-2 costa 8 crediti, kling da 60 a 300: media misurata ~48.
prova("4.000 crediti a 48 l'una: 83 generazioni, sta bene",
  statoPool(4000, 48).livello === "ok");
prova("1.500 crediti: 31 generazioni, da ricaricare",
  statoPool(1500, 48).livello === "da_ricaricare");
prova("400 crediti: 8 generazioni, quasi finito",
  statoPool(400, 48).livello === "quasi_finito");
prova("20 crediti: non ci sta nemmeno una generazione",
  statoPool(20, 48).livello === "finito");
prova("il numero che si mostra sono le GENERAZIONI, non i crediti",
  statoPool(4000, 48).copre === 83);

prova("saldo illeggibile: ignoto, non zero",
  statoPool(null, 48).livello === "ignoto");
prova("costo medio sconosciuto: ignoto, non una soglia inventata",
  statoPool(4000, null).livello === "ignoto");
prova("costo medio zero non produce infinito",
  statoPool(4000, 0).livello === "ignoto");
prova("la soglia si può alzare per chi genera di più",
  statoPool(1500, 48, 200).livello === "quasi_finito");

// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────
sezione("GLI INSERTI VENGONO DOPO LA LORO BATTUTA");

// Un b-roll porta l'indice della MADRE — illustra quella battuta, non ne
// occupa una propria — quindi senza correzione finirebbe alla pari con lei.
// Se i crediti finiscono a metà batch è meglio avere il parlato senza inserti
// che gli inserti senza parlato.
{
  const piano = pianoAccodamento([
    { id: 10, idx: 1, prompt: "regia", start_image_url: null, video_url: null, status: "draft" },
    { id: 11, idx: 1, prompt: "inserto", start_image_url: null, video_url: null, status: "draft", parent_scene_id: 10 },
    { id: 12, idx: 2, prompt: "regia", start_image_url: null, video_url: null, status: "draft" },
  ]);
  const img = piano.filter((v) => v.tipo === "immagine").sort((a, b) => a.ordine - b.ordine);
  prova("madre, poi il suo inserto, poi la scena dopo",
    img.map((v) => v.scene_id).join(",") === "10,11,12");
  prova("una scena che ha già il frame non si riaccoda",
    pianoAccodamento([
      { id: 20, idx: 1, prompt: "regia", start_image_url: "https://x/f.png", video_url: null, status: "draft" },
    ]).every((v) => v.tipo !== "immagine"));
}

console.log(`\n${ko === 0 ? "Tutte le prove passano." : `${ko} prove FALLITE su ${ok + ko}.`}`);
if (ko > 0) process.exit(1);
