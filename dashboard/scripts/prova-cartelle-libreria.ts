/**
 * Le prove delle cartelle della libreria e del pacchetto per chi compra.
 *
 * `npx tsx scripts/prova-cartelle-libreria.ts`. Nessun database.
 */

import {
  postoDi, albero, percorso, tipologiaDaScena, nomeSicuro, estensione, indiceCsv, leggimi, pacchetto, chiaveSotto,
  type VoceLibreria,
} from "../lib/studio/cartelle-libreria";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const v = (id: number, extra: Partial<VoceLibreria> = {}): VoceLibreria =>
  ({ id, kind: "video", url: `https://x.supabase.co/storage/v1/object/public/studio/c${id}.mp4`, ...extra });

sezione("DOVE VA UN FILE");
prova("un talking head va fra i parlati, sotto chi appare",
  postoDi(v(1, { tipologia: "talking_head", soggetto: "marco" })).cartella === "parlato" && postoDi(v(1, { tipologia: "talking_head", soggetto: "marco" })).sotto === "Marco");
prova("un talking head senza soggetto dichiara il buco",
  postoDi(v(1, { tipologia: "talking_head" })).sotto === "Chi appare: da scrivere");
prova("un b-roll va sotto il luogo", postoDi(v(2, { tipologia: "broll", luogo: "cucina" })).sotto === "Cucina");
prova("la voce fuori campo è un b-roll (clip muta)", postoDi(v(2, { tipologia: "voce_fuori_campo" })).cartella === "broll");
prova("prodotto: la sottocartella è l'uso (packshot, unboxing…), non il luogo",
  postoDi(v(3, { tipologia: "prodotto", luogo: "bagno" })).sotto === "Prodotto" && postoDi(v(3, { tipologia: "unboxing" })).sotto === "Unboxing");
prova("anatomia va fra le prove, sotto l'angolo", postoDi(v(4, { tipologia: "anatomia", angolo: "mandibola" })).sotto === "Mandibola");
prova("senza tipologia: «Da classificare», mai indovinata", postoDi(v(5)).cartella === "da_classificare");
prova("una tipologia fuori catalogo non si inventa un posto", postoDi(v(5, { tipologia: "boh" })).cartella === "da_classificare");
prova("una caricata senza tipologia lo dice", postoDi(v(5, { source: "upload" })).sotto === "Caricate da te");
prova("solo_studio vince su tutto, anche su una tipologia buona",
  postoDi(v(6, { tipologia: "talking_head", diritti: "solo_studio" })).cartella === "riferimenti");
prova("source reference è un riferimento anche se è un'immagine",
  postoDi(v(6, { kind: "image", source: "reference" })).cartella === "riferimenti");
prova("le scartate stanno a parte", postoDi(v(7, { tipologia: "broll", stato: "scartata" })).cartella === "scartate");
prova("un audio con op voce va fra le voci", postoDi(v(8, { kind: "audio", op: "clip_voce" })).sotto === "Voci");
prova("un frame di una scena va fra i frame delle ads", postoDi(v(9, { kind: "image", scene_id: 4 })).sotto === "Frame delle ads");
prova("una statica va fra le statiche", postoDi(v(9, { kind: "image", op: "statica" })).sotto === "Statiche");
prova("un ritratto di avatar fuori progetto va fra gli avatar", postoDi(v(9, { kind: "image", avatar_id: 2 })).sotto === "Avatar");
prova("una foto caricata è «Caricate da te»", postoDi(v(9, { kind: "image", source: "upload", scene_id: 3 })).sotto === "Caricate da te");

sezione("LE CLIP GENERATE SI CLASSIFICANO DALLA LORO SCENA");
prova("un inserto è un b-roll muto", tipologiaDaScena({ parent_scene_id: 3, avatar_id: 1, speech: "ciao" })?.tipologia === "broll" && tipologiaDaScena({ parent_scene_id: 3 })?.parlato === false);
prova("un volto che dice la battuta è un talking head", tipologiaDaScena({ avatar_id: 2, speech: "Ti spiego perché", audio_mode: "auto" })?.tipologia === "talking_head");
prova("…e parla", tipologiaDaScena({ avatar_id: 2, speech: "Ti spiego" })?.parlato === true);
prova("una scena muta col volto non è un talking head", tipologiaDaScena({ avatar_id: 2, speech: "voce sopra", audio_mode: "muta" })?.tipologia === "lifestyle");
prova("muta senza volto col prodotto in mano è prodotto", tipologiaDaScena({ audio_mode: "muta", shot: "prodotto" })?.tipologia === "prodotto");
prova("muta senza volto è b-roll", tipologiaDaScena({ speech: "", shot: "libere" })?.tipologia === "broll");
prova("parla senza volto non si indovina", tipologiaDaScena({ speech: "sono il bite", audio_mode: "auto" }) === null);
prova("senza scena niente", tipologiaDaScena(null) === null);

sezione("L'ALBERO");
const media: VoceLibreria[] = [
  v(1, { tipologia: "talking_head", soggetto: "Marco" }),
  v(2, { tipologia: "talking_head", soggetto: " marco " }),
  v(3, { tipologia: "talking_head", soggetto: "Màrco" }),
  v(4, { tipologia: "talking_head" }),
  v(5, { tipologia: "talking_head", soggetto: "Anna" }),
  v(6, { tipologia: "broll", luogo: "Cucina" }),
  v(7),
  v(8, { archiviata: true, tipologia: "broll" }),
  v(9, { kind: "image", scene_id: 1 }),
];
const a = albero(media);
prova("«Marco», « marco » e «Màrco» sono la stessa cartella", a.cartelle[0].sotto[0].ids.length === 3);
prova("la chiave toglie accenti, maiuscole e spazi", chiaveSotto("  Màrco  Rossi ") === "marco rossi");
prova("le sottocartelle vanno per numero di file", a.cartelle[0].sotto[0].nome === "Marco" && a.cartelle[0].sotto[1].nome === "Anna");
prova("«da scrivere» va in fondo anche se pareggia", a.cartelle[0].sotto.at(-1)?.nome === "Chi appare: da scrivere");
prova("le cartelle seguono l'ordine del catalogo", a.cartelle.map((c) => c.id).join(",") === "parlato,broll,immagini,da_classificare");
prova("le cartelle vuote non compaiono", !a.cartelle.some((c) => c.id === "audio"));
prova("le archiviate sono fuori ma contate", a.archiviate === 1 && a.totale === 8);
prova("il conto da classificare è dichiarato", a.da_classificare === 1);
prova("ogni file sta in una cartella sola", a.cartelle.reduce((s, c) => s + c.ids.length, 0) === a.totale);

sezione("I NOMI SUL DISCO");
prova("una barra nel titolo non crea cartelle", !nomeSicuro("bite/comodino").includes("/"));
prova("«..» non esce dall'archivio", !nomeSicuro("../../etc/passwd").includes(".."));
prova("gli accenti restano", nomeSicuro("perché funziona") === "perché funziona");
prova("un titolo vuoto ha comunque un nome", nomeSicuro("///") === "senza nome");
prova("il nome si accorcia", nomeSicuro("a".repeat(200)).length === 60);
prova("estensione dall'URL", estensione({ url: "https://h/x/clip.MOV?token=1", kind: "video" }) === "mov");
prova("senza estensione si deduce dal tipo", estensione({ url: "https://h/x/abc", kind: "image" }) === "png");
prova("il percorso: cartella / sottocartella / codice e titolo",
  percorso(v(12, { tipologia: "broll", luogo: "cucina", titolo: "Il bite sul comodino" })) === "B-roll/Cucina/CLP-012 Il bite sul comodino.mp4");
prova("senza titolo basta il codice", percorso(v(12)) === "Da classificare/Generate/CLP-012.mp4");
prova("un titolo cattivo resta dentro la sua cartella",
  percorso(v(13, { tipologia: "broll", luogo: "../..", titolo: "../../x" })).split("/").length === 3);

sezione("IL PACCHETTO");
const csv = indiceCsv(media);
prova("l'indice ha una riga per file non archiviato", csv.split("\n").length === 1 + 8);
prova("l'indice porta il percorso", csv.includes("Talking head e UGC/Marco/CLP-001.mp4"));
prova("un riferimento è scritto NON pubblicabile",
  indiceCsv([v(1, { diritti: "solo_studio" })]).includes("NON pubblicabile"));
const lg = leggimi(media, { brand: "onyx", data: "2026-10-03" });
prova("il leggimi elenca cartelle e conti", lg.includes("## Talking head e UGC — 5") && lg.includes("- Marco: 3"));
prova("il leggimi dichiara quante restano da classificare", lg.includes("1 clip sono ancora «Da classificare»"));
const pk = pacchetto(media, { brand: "onyx", data: "2026-10-03" });
prova("lo script porta tutti i file non archiviati", (pk.match(/"p":/g) ?? []).length === 8);
prova("lo script controlla che ogni percorso resti nell'archivio", pk.includes("percorso fuori dall'archivio"));
prova("lo script non riscarica quello che c'è già", pk.includes("await esiste(dove)"));
prova("un brand con un a capo non rompe il commento", !pacchetto([], { brand: "a\nb", data: "x" }).split("\n")[0].endsWith("a"));
// Lo script è JavaScript valido: lo si compila senza eseguirlo.
let compila = true;
try { new Function(`return async () => { ${pk.replace(/^import .*$/gm, "")} }`); } catch { compila = false; }
prova("lo script si compila", compila);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
