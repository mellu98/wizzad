// Prove delle scene avanzate di wizzad.ai (pacchetto 4): dividi, durata,
// regia da rifare, fotogrammi da scegliere, «genera quello che manca» e il
// piano della chat. Regola 4: rifarne una non tocca le altre; la chat non
// spende senza conferma.
//
// `npx tsx scripts/prova-wizzad-scene.ts` dalla cartella dashboard.

import {
  azioniClip, costoCandidati, dividiBattuta, dopoTenere, durataCambiata, istruzioneRegia, pianoChat, pianoDivisione,
  pianoMancante, puoiTenere, quantiCandidati, regiaDaProporre, riassuntoPiano,
} from "../lib/wizzad/scene-avanzate";
import type { ScenaUI } from "../lib/wizzad/scene";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const scena = (id: number, o: Partial<ScenaUI> = {}): ScenaUI => ({
  id, idx: id, speech: "Una battuta qualunque di prova per la scena.", prompt: "A woman at a desk", direttive: null,
  duration_s: 8, start_image_url: null, video_url: null, audio_url: null, status: "draft", error: null, ...o,
});
const LUNGA = "Ho provato di tutto per risparmiare tempo. Niente funzionava davvero, finché non ho cambiato metodo. Adesso lavoro la metà e incasso il doppio.";

sezione("DIVIDI IN DUE");
const parti = dividiBattuta(LUNGA);
prova("taglia a fine frase, la più vicina alla metà", !!parti && parti[0].endsWith("cambiato metodo.") && parti[1].startsWith("Adesso"));
prova("le due metà rimettono insieme la battuta", !!parti && `${parti[0]} ${parti[1]}` === LUNGA);
prova("senza punti taglia su una virgola", (() => { const p = dividiBattuta("Ho provato tante cose, ma nessuna funzionava per davvero"); return !!p && p[0].endsWith(","); })());
prova("senza punteggiatura taglia fra due parole", (() => { const p = dividiBattuta("uno due tre quattro cinque sei sette otto"); return !!p && p[0].split(" ").length === 4; })());
prova("una battuta di cinque parole non si divide", dividiBattuta("una due tre quattro cinque") === null);
prova("nessuna metà sotto tre parole", (() => { const p = dividiBattuta("Sì. Ma questa seconda frase è molto più lunga della prima."); return p === null || p.every((x) => x.split(" ").length >= 3); })());
const piano = pianoDivisione(scena(1, { speech: LUNGA, duration_s: 15 }));
prova("i secondi si ricalcolano sulle parole di ogni metà", !("errore" in piano) && piano.a.durata >= 3 && piano.b.durata >= 3 && piano.secondiDopo === piano.a.durata + piano.b.durata);
prova("una battuta corta dà un errore leggibile", "errore" in pianoDivisione(scena(1, { speech: "Ciao a tutti" })));
prova("nessuna durata fuori da 3-15 s", !("errore" in piano) && [piano.a.durata, piano.b.durata].every((d) => d >= 3 && d <= 15));

sezione("PIÙ CORTA, PIÙ LUNGA");
prova("più lunga aggiunge due secondi", durataCambiata(scena(1, { duration_s: 8 }), "lunga").durata === 10);
prova("più corta ne toglie due", durataCambiata(scena(1, { duration_s: 8 }), "corta").durata === 6);
prova("sopra 15 s dice di dividere", (() => { const d = durataCambiata(scena(1, { duration_s: 15 }), "lunga"); return d.invariata && /dividila/.test(d.avviso ?? ""); })());
prova("sotto 3 s si ferma", durataCambiata(scena(1, { duration_s: 3 }), "corta").invariata);
prova("accorciare sotto le parole avvisa quante togliere", (() => { const d = durataCambiata(scena(1, { duration_s: 8, speech: Array(30).fill("parola").join(" ") }), "corta"); return /togline/.test(d.avviso ?? ""); })());
prova("allungare una battuta che ci sta non avvisa", durataCambiata(scena(1, { duration_s: 8, speech: "Poche parole qui" }), "lunga").avviso === null);

sezione("LE AZIONI SU UNA CLIP");
const az = (o: { ripresa: boolean; vecchia: boolean }, s = scena(1, { speech: LUNGA })) => azioniClip(s, o);
prova("sei azioni, nell'ordine dell'artefatto", az({ ripresa: false, vecchia: false }).map((a) => a.id).join() === "dividi,broll,sfondo,azione,corta,lunga");
prova("a scene libere nessuna è bloccata", az({ ripresa: false, vecchia: false }).every((a) => !a.motivo));
prova("la ripresa unica blocca dividi e durata, non regia e B-roll", (() => { const a = az({ ripresa: true, vecchia: false }); return !!a[0].motivo && !!a[4].motivo && !!a[5].motivo && !a[1].motivo && !a[2].motivo && !a[3].motivo; })());
prova("un'ad vecchia le blocca tutte, dicendo perché", az({ ripresa: false, vecchia: true }).every((a) => /prima di wizzad/.test(a.motivo ?? "")));
prova("una scena al lavoro le blocca", az({ ripresa: false, vecchia: false }, scena(1, { status: "generating" })).every((a) => /già lavorando/.test(a.motivo ?? "")));
prova("«Cambia sfondo» tiene tutto il resto", /SOLO lo sfondo/.test(istruzioneRegia("sfondo", "in cucina")) && /in cucina/.test(istruzioneRegia("sfondo", "in cucina")));
prova("«Cambia cosa succede» tiene luogo e persona", /SOLO cosa succede/.test(istruzioneRegia("azione", "beve un caffè")));

sezione("LA REGIA DA RIFARE (D6)");
const prima = { speech: "Ciao a tutti", prompt: "A woman waves", direttive: null, mood: null, avatar_id: 1, ref_urls: [] as string[] };
prova("battuta cambiata + regia scritta → propone", regiaDaProporre({ prima, dopo: { speech: "Buongiorno a voi" } }).proponi);
prova("solo maiuscole e punteggiatura non riaprono niente", !regiaDaProporre({ prima, dopo: { speech: "ciao a tutti!" } }).proponi);
prova("senza regia non c'è niente da rifare", !regiaDaProporre({ prima: { ...prima, prompt: null }, dopo: { speech: "Altro testo" } }).proponi);
prova("l'emozione cambiata propone", regiaDaProporre({ prima, dopo: { mood: "stanco" } }).proponi);
prova("il riferimento cambiato propone", regiaDaProporre({ prima, dopo: { ref_urls: ["https://x.it/a.png"] } }).proponi);
prova("lo stesso valore non propone", !regiaDaProporre({ prima, dopo: { mood: null, ref_urls: [] } }).proponi);
prova("la proposta dice perché", /battuta è cambiata/.test(regiaDaProporre({ prima, dopo: { speech: "Altro testo" } }).perche ?? ""));

sezione("FOTOGRAMMI DA SCEGLIERE (D3)");
prova("da 2 a 4, mai altro", quantiCandidati(1) === 2 && quantiCandidati(9) === 4 && quantiCandidati("3") === 3 && quantiCandidati(undefined) === 2);
prova("il costo è per numero di fotogrammi", costoCandidati(0.02, 3) === 0.06);
prova("senza prezzo non si inventa", costoCandidati(null, 3) === null);
prova("si tiene solo un candidato di questa scena", puoiTenere({ id: 1, url: "https://a/b.png", scene_id: 5, op: "candidato" }, 5) === null && !!puoiTenere({ id: 1, url: "https://a/b.png", scene_id: 6, op: "candidato" }, 5));
prova("un fotogramma inesistente o senza indirizzo si rifiuta", !!puoiTenere(null, 5) && !!puoiTenere({ id: 1, url: "javascript:x", scene_id: 5, op: null }, 5));
prova("cambiare il fotogramma segna la clip vecchia, non la cancella", (() => { const e = dopoTenere(scena(1, { video_url: "https://v", start_image_url: "https://a" }), "https://b"); return e.cambia && e.clipVecchia; })());
prova("tenere lo stesso non cambia niente", !dopoTenere(scena(1, { start_image_url: "https://a" }), "https://a").cambia);

sezione("GENERA QUELLO CHE MANCA (D8)");
const costi = { immagine: 0.02, clip: () => 0.5 };
const tre = [scena(1, { start_image_url: "https://i", video_url: "https://v" }), scena(2, { start_image_url: "https://i" }), scena(3)];
const m = pianoMancante(tre, costi);
prova("una scena finita non si ripaga", !m.passi.some((p) => p.scena_id === 1));
prova("frame fatto → manca solo la clip", m.passi.filter((p) => p.scena_id === 2).map((p) => p.tipo).join() === "video");
prova("niente → fotogramma e poi clip", m.passi.filter((p) => p.scena_id === 3).map((p) => p.tipo).join() === "immagine,video");
prova("il totale è la somma dei passi", m.totale === 1.02);
prova("una scena in lavoro non si raddoppia", pianoMancante([scena(1, { status: "generating" })], costi).passi.length === 0);
prova("senza regia il fotogramma non parte e lo dice", (() => { const p = pianoMancante([scena(1, { prompt: null })], costi); return p.passi.length === 0 && /regia/.test(p.saltate[0]?.perche ?? ""); })());
prova("un prezzo ignoto non diventa zero", pianoMancante([scena(1)], { immagine: null, clip: () => 0.5 }).totale === null);
prova("ad vecchia: non parte niente", pianoMancante(tre, costi, { vecchia: true }).passi.length === 0);
prova("ripresa: la seconda parte aspetta la prima", (() => { const p = pianoMancante([scena(1), scena(2)], costi, { ripresa: true }); return p.passi.length === 1 && p.passi[0].scena_id === 1 && p.saltate.length === 1; })());
prova("ripresa: fatta la prima, parte l'allungamento", (() => { const p = pianoMancante([scena(1, { video_url: "https://v" }), scena(2)], costi, { ripresa: true }); return p.passi.length === 1 && p.passi[0].scena_id === 2; })());

sezione("LA CHAT (D7): PRIMA IL PIANO, MAI LA SPESA");
const emo = ["stanco", "felice"];
const sc3 = [scena(10, { video_url: "https://v", start_image_url: "https://i" }), scena(11), scena(12, { video_url: "https://v" })];
const pc = pianoChat(sc3, [
  { scena_id: 10, speech: "Una battuta del tutto nuova e diversa" },
  { scena_id: 999, speech: "Id inventato" },
  { scena_id: 11, speech: sc3[1].speech! },
  { scena_id: 12, durata: 12, emozione: "felice" },
], costi, emo);
prova("un id che non è dell'ad si scarta", pc.scartate.some((s) => s.scena_id === 999));
prova("una battuta uguale non è una modifica", pc.scartate.some((s) => s.scena_id === 11));
prova("dice quante scene cambiano", pc.scene === 2);
prova("rifare costa solo ciò che il cambio rende vecchio", pc.effetti.find((e) => e.scena_id === 10)?.clipDaRifare === true && pc.effetti.find((e) => e.scena_id === 10)?.euroRifare === 0.5);
prova("il testo costa 0 €", pc.costoTesto === 0);
prova("il totale somma i soli rifacimenti", pc.euroRifare === 1.0);
prova("una scena senza materiale non costa niente da rifare", (() => { const p = pianoChat([scena(1)], [{ scena_id: 1, speech: "Testo nuovo e completamente diverso" }], costi, emo); return p.euroRifare === 0; })());
prova("un'emozione fuori catalogo si ignora", pianoChat([scena(1)], [{ scena_id: 1, emozione: "inventata" }], costi, emo).scene === 0);
prova("nella ripresa unica la durata non si cambia", pianoChat([scena(1)], [{ scena_id: 1, durata: 4 }], costi, emo, { ripresa: true }).scene === 0);
prova("una modifica sola per scena", pianoChat([scena(1)], [{ scena_id: 1, speech: "Primo testo completamente nuovo" }, { scena_id: 1, speech: "Secondo testo ancora diverso" }], costi, emo).scartate.length === 1);
prova("la durata si tiene dentro 3-15", (() => { const p = pianoChat([scena(1, { duration_s: 8 })], [{ scena_id: 1, durata: 99 }], costi, emo); return p.effetti[0].cosa[0] === "durata 15 s"; })());
prova("il riassunto apre con le scene che cambiano e dice che non spende", (() => { const t = riassuntoPiano(pc, (n) => `${n} €`); return /^Cambiano 2 scene/.test(t) && /Non spendo niente finché non confermi/.test(t); })());
prova("senza modifiche il riassunto lo dice", /nessuna scena viene toccata/.test(riassuntoPiano(pianoChat(sc3, [], costi, emo), (n) => `${n}`)));

console.log(`\n${ok} prove passate, ${ko} fallite`);
process.exit(ko === 0 ? 0 : 1);
