// Prove di `lib/studio/libreria.ts`: chi entra in un montaggio e chi no.
//
// `npx tsx scripts/prova-libreria.ts` dalla cartella dashboard.
//
// La domanda a cui questo file risponde è una sola: **cosa può stare sotto
// una voce fuori campo**. Sbagliarla non produce un errore — produce un'ad
// montata in cui due voci parlano insieme, o in cui compare una fascia nera,
// e lo si scopre guardando il render.

import {
  orientamento, scarto, cerca, pianoLibreria, pianoConScelte, cosaManca, tagDedotti, somiglianza,
  codiceClip, parlaDaTipologia, TIPOLOGIE,
  SOGLIA_RIUSO, SOGLIA_PERTINENZA, type Media, type Beat,
} from "../lib/studio/libreria";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const base: Media = {
  id: 1, url: "u", kind: "video", titolo: "bite sul comodino, macro notturna",
  tag: ["prodotto", "macro", "notte"], durata_s: 10, larghezza: 716, altezza: 1284,
  parlato: false, style: "asmr", diritti: "pubblicabile", archiviata: false,
  source: "generated", usi: 0,
};
const clip = (p: Partial<Media>): Media => ({ ...base, ...p });

sezione("IL FORMATO SI LEGGE DALLE MISURE, NON DA UNA COLONNA");
prova("716×1284 è un verticale", orientamento(716, 1284) === "9:16");
prova("1920×1080 è un orizzontale", orientamento(1920, 1080) === "16:9");
prova("1080×1080 è quadrato", orientamento(1080, 1080) === "1:1");
prova("1024×1080 resta quadrato: i motori non consegnano misure esatte", orientamento(1024, 1080) === "1:1");
prova("senza misure il formato è «non lo so», non un default", orientamento(null, 1284) === null && orientamento(0, 0) === null);

sezione("SOTTO UNA VOCE FUORI CAMPO NESSUNO PARLA");
const vfc = { testo: "il bite sul comodino", secondi: 5, voceFuoriCampo: true };
prova("una clip parlata è esclusa, e non è un punteggio basso: è un no",
  scarto(clip({ parlato: true }), vfc) === "parla");
prova("«non sappiamo se parla» è un no anche lui: il dubbio costa un montaggio",
  scarto(clip({ parlato: null }), vfc) === "non sappiamo se parla");
prova("in un'ad che NON è a voce fuori campo la stessa clip entra",
  scarto(clip({ parlato: true }), { ...vfc, voceFuoriCampo: false }) === null);

sezione("GLI ALTRI MOTIVI DI ESCLUSIONE");
prova("un'orizzontale in un'ad verticale è una fascia nera",
  scarto(clip({ larghezza: 1920, altezza: 1080 }), { ...vfc, formato: "9:16" }) === "formato diverso");
prova("un file senza misure NON si scarta: il buco è nella scheda, non nel girato",
  scarto(clip({ larghezza: null, altezza: null }), { ...vfc, formato: "9:16" }) === null);
prova("il materiale di studio non va in onda",
  scarto(clip({ diritti: "solo_studio" }), vfc) === "solo studio");
prova("…ma resta usabile dove non si pubblica",
  scarto(clip({ diritti: "solo_studio" }), { ...vfc, pubblica: false }) === null);
prova("un'immagine non è una clip", scarto(clip({ kind: "image" }), vfc) === "non è una clip");
prova("un'archiviata resta fuori", scarto(clip({ archiviata: true }), vfc) === "archiviata");
prova("la stessa clip non torna due volte nella stessa ad",
  scarto(base, { ...vfc, esclusi: [1] }) === "già usata in questa ad");
prova("stili diversi non si mescolano",
  scarto(clip({ style: "clay_pulita" }), { ...vfc, stile: "asmr" }) === "stile diverso");
prova("un girato vero senza stile non si scarta per lo stile dell'ad",
  scarto(clip({ style: null, source: "upload" }), { ...vfc, stile: "asmr" }) === null);
prova("senza durata non entra in un piano: lascerebbe un buco nel render",
  scarto(clip({ durata_s: null }), vfc) === "durata sconosciuta");

sezione("LA RICERCA ORDINA, NON DECIDE");
{
  const lib = [
    clip({ id: 1, titolo: "bite sul comodino, macro notturna", tag: ["prodotto", "notte"] }),
    clip({ id: 2, titolo: "mandibola anatomica, muscoli rossi", tag: ["anatomia", "medico"] }),
    clip({ id: 3, titolo: "uomo che dorme sereno", tag: ["persona", "notte"] }),
  ];
  const r = cerca(lib, { testo: "il bite appoggiato sul comodino di notte", secondi: 5, voceFuoriCampo: true });
  prova("la clip giusta esce prima", r.length > 0 && r[0].media.id === 1);
  prova("l'anatomia non c'entra e resta fuori o in fondo",
    !r.some((c) => c.media.id === 2) || r[r.length - 1].media.id === 2);
}
{
  const meno = clip({ id: 10, usi: 0 });
  const piu = clip({ id: 11, usi: 7 });
  const r = cerca([piu, meno], { testo: "bite sul comodino, macro notturna", secondi: 5, voceFuoriCampo: true });
  prova("a parità di pertinenza vince la meno usata", r[0].media.id === 10);
}
{
  const r = cerca([clip({ durata_s: 3 })], { testo: "bite sul comodino macro notturna", secondi: 8, voceFuoriCampo: true });
  prova("una clip più corta del beat è un candidato che NON copre, e dice quanto manca",
    r.length === 1 && !r[0].copre && r[0].manca === 5);
}

sezione("IL PIANO: COSA C'È, COSA MANCA, QUANTO COSTA");
{
  const beats: Beat[] = [
    { idx: 1, testo: "il bite appoggiato sul comodino di notte", secondi: 5 },
    { idx: 2, testo: "i muscoli della mandibola che si stringono", secondi: 5 },
    { idx: 3, testo: "il bite appoggiato sul comodino di notte", secondi: 5 },
  ];
  const lib = [clip({ id: 1, titolo: "bite sul comodino, macro notturna", tag: ["prodotto", "notte", "comodino"] })];
  const p = pianoLibreria(beats, lib, { formato: "9:16", voceFuoriCampo: true, costoClip: 0.6 });
  prova("il beat che ha il suo materiale si riusa", p.voci[0].esito === "riuso");
  prova("quello che non ce l'ha si genera, col motivo scritto",
    p.voci[1].esito === "genera" && /pertinent/.test((p.voci[1] as { motivo: string }).motivo));
  prova("la STESSA clip non copre anche il terzo beat: si genera",
    p.voci[2].esito === "genera");
  prova("il conto: una riusata, due da generare", p.riusate === 1 && p.daGenerare === 2);
  prova("il costo è solo di quelle da generare", p.costo === 1.2 && p.costoSenzaLibreria === 1.8);
  prova("i secondi coperti dalla libreria si dichiarano", p.secondiRiusati === 5);
}
{
  // Il caso che tiene onesta la soglia: qualcosa di vagamente simile c'è
  // sempre, e riempire un beat con «quasi» è come non averlo girato.
  const beats: Beat[] = [{ idx: 1, testo: "una donna corre al parco al tramonto", secondi: 5 }];
  const lib = [clip({ id: 1, titolo: "bite sul comodino, macro notturna", tag: ["prodotto"] })];
  const p = pianoLibreria(beats, lib, { voceFuoriCampo: true, costoClip: 0.6 });
  prova("sotto la soglia di riuso si genera, non si riempie", p.voci[0].esito === "genera");
}
{
  // Una clip pertinente ma corta: il motivo deve dire che manca tempo, non
  // che manca materiale — sono due problemi con due prezzi diversi.
  const beats: Beat[] = [{ idx: 1, testo: "bite sul comodino, macro notturna", secondi: 12 }];
  const p = pianoLibreria(beats, [clip({ durata_s: 5 })], { voceFuoriCampo: true });
  const v = p.voci[0] as { esito: string; motivo: string };
  prova("il piano distingue «non ce l'ho» da «ce l'ho ma è corta»",
    v.esito === "genera" && /mancano 7s/.test(v.motivo));
}
{
  const beats: Beat[] = [{ idx: 1, testo: "bite sul comodino, macro notturna", secondi: 5 }];
  const p = pianoLibreria(beats, [clip({ id: 1 }), clip({ id: 2 }), clip({ id: 3 }), clip({ id: 4 })], { voceFuoriCampo: true });
  const v = p.voci[0] as { esito: string; alternative: Media[] };
  prova("un riuso porta con sé le alternative, per cambiare senza rifare la ricerca",
    v.esito === "riuso" && v.alternative.length === 3);
}
prova("la soglia di riuso è dichiarata, non sepolta in un confronto", SOGLIA_RIUSO > 0 && SOGLIA_RIUSO < 1);

sezione("COSA MANCA A UNA SCHEDA");
prova("una clip completa non ha buchi", cosaManca(base).length === 0);
prova("senza durata lo dice", cosaManca(clip({ durata_s: null })).includes("la durata"));
prova("senza «parla o no» lo dice: è il filtro che decide tutto",
  cosaManca(clip({ parlato: null })).includes("se qualcuno parla"));
prova("senza misure manca il formato",
  cosaManca(clip({ larghezza: null, altezza: null })).includes("il formato"));
prova("senza titolo né tag non la ritrova nessuno",
  cosaManca(clip({ titolo: null, tag: [] })).includes("un titolo o dei tag"));

sezione("I TAG CHE SI DEDUCONO DA SOLI");
{
  const t = tagDedotti({ ...base, shot: "prodotto", beat: "dimostrazione" });
  prova("muta, prodotto, beat, stile e formato escono dai dati",
    t.includes("muta") && t.includes("prodotto") && t.includes("dimostrazione") && t.includes("asmr") && t.includes("9:16"));
  prova("un file caricato si marca come girato", tagDedotti({ ...base, source: "upload" }).includes("girata"));
  prova("niente si deduce da ciò che non è scritto: nessun tag inventato dal prompt",
    !tagDedotti({ ...base, prompt: "a woman running in a park at sunset" }).includes("parco"));
}

sezione("LA SCHEDA DELL'ARCHIVIO");
prova("il codice deriva dall'id e non è un contatore da tenere allineato",
  codiceClip(1) === "CLP-001" && codiceClip(2274) === "CLP-2274");
prova("un talking head parla per definizione: non si chiede",
  parlaDaTipologia("talking_head") === true);
prova("un b-roll no", parlaDaTipologia("broll") === false);
prova("una dimostrazione può essere muta o commentata: resta «non lo so»",
  parlaDaTipologia("dimostrazione") === null);
prova("una tipologia sconosciuta non decide niente", parlaDaTipologia("boh") === null);
prova("ogni tipologia del catalogo ha un'etichetta leggibile",
  TIPOLOGIE.every((t) => t.id.length > 2 && t.label.length > 2));

{
  // Il caso del CEO: un talking head caricato da HeyGen, trascritto. Si cerca
  // per la FRASE che pronuncia — è l'unica cosa che una persona ricorda.
  const th: Media = {
    id: 9, url: "u", kind: "video", titolo: null, tag: [], durata_s: 22,
    larghezza: 1080, altezza: 1920, parlato: true, diritti: "pubblicabile",
    archiviata: false, source: "upload", tipologia: "talking_head",
    soggetto: "Gaia", angolo: "alito fresco in pochi secondi",
    copione: "Ho trovato un dispositivo che rende l'alito a prova di bacio in pochi secondi",
  };
  const r = cerca([th], { testo: "alito a prova di bacio", voceFuoriCampo: false });
  prova("un parlato si ritrova per quello che dice", r.length === 1 && r[0].punteggio > 0.3);
  prova("…e anche per chi appare", cerca([th], { testo: "le clip di Gaia", voceFuoriCampo: false }).length === 1);
  prova("ma resta fuori da una VSL a voce fuori campo: parla",
    scarto(th, { testo: "alito", voceFuoriCampo: true }) === "parla");
}

sezione("LE SCELTE DI CHI MONTA, SCENA PER SCENA");
{
  const lib = [
    clip({ id: 10, titolo: "bite sul comodino, macro notturna" }),
    clip({ id: 11, titolo: "bite nella custodia sul comodino", tag: ["bite", "custodia"] }),
    clip({ id: 12, titolo: "donna che parla in camera", parlato: true }),
    clip({ id: 13, titolo: "dentista che mostra un preventivo", tag: ["dentista", "preventivo"] }),
  ];
  const beats: Beat[] = [
    { idx: 1, testo: "la sera il bite resta sul comodino", secondi: 5 },
    { idx: 2, testo: "il preventivo del dentista era di 450 euro", secondi: 5 },
    { idx: 3, testo: "una cosa che nessuno ha girato", secondi: 5 },
  ];
  const opz = { formato: "9:16" as const, voceFuoriCampo: true, costoClip: 0.7 };
  const piano = pianoLibreria(beats, lib, opz);
  const base1 = piano.voci.find((v) => v.idx === 1);
  prova("il piano propone una clip per il comodino", base1?.esito === "riuso");

  const nuova = pianoConScelte(piano, { 1: "genera" }, lib, opz);
  prova("«generala nuova» vince sulla proposta", nuova.voci.find((v) => v.idx === 1)?.esito === "genera");
  prova("…e il conto si aggiorna", nuova.daGenerare === piano.daGenerare + 1 && nuova.costo > piano.costo);

  const cambiata = pianoConScelte(piano, { 1: 11 }, lib, opz);
  const v1 = cambiata.voci.find((v) => v.idx === 1);
  prova("«usa questa» mette la clip scelta", v1?.esito === "riuso" && v1.media.id === 11);

  const forzata = pianoConScelte(piano, { 3: 13 }, lib, opz);
  prova("si può usare una clip anche dove il piano avrebbe generato", forzata.voci.find((v) => v.idx === 3)?.esito === "riuso");
  prova("…e allora il beat che la voleva ne prende un'altra o si genera, mai la stessa due volte",
    new Set(forzata.voci.filter((v) => v.esito === "riuso").map((v) => (v as { media: Media }).media.id)).size
      === forzata.voci.filter((v) => v.esito === "riuso").length);

  const parla = pianoConScelte(piano, { 3: 12 }, lib, opz);
  prova("una clip che parla non passa sotto la voce fuori campo nemmeno se cliccata",
    parla.voci.find((v) => v.idx === 3)?.esito !== "riuso" || (parla.voci.find((v) => v.idx === 3) as { media: Media }).media.id !== 12);
  prova("…e lo si dice", parla.avvisi.some((a) => /parla/.test(a)));

  const doppia = pianoConScelte(piano, { 1: 10, 3: 10 }, lib, opz);
  prova("la stessa clip su due scene: la seconda scelta non passa", doppia.avvisi.some((a) => /Scena 3/.test(a)));
  const sparita = pianoConScelte(piano, { 2: 999 }, lib, opz);
  prova("una clip non più in libreria: resta la proposta, con l'avviso", sparita.avvisi.some((a) => /non è più in libreria/.test(a)));
  prova("senza scelte il piano resta identico", pianoConScelte(piano, {}, lib, opz).voci.map((v) => v.esito).join() === piano.voci.map((v) => v.esito).join());
}

sezione("LA RICERCA CONFRONTA CONCETTI, NON PAROLE IDENTICHE");
{
  // Il caso misurato dal vivo il 25/09: la clip giusta restava al 29%.
  const beat = "La sera lo lasci sul comodino, pronto per la notte";
  // Titolo e tag come stanno davvero in libreria: più una scheda è ricca,
  // più Dice da solo la puniva.
  const comodino = clip({ id: 2272, titolo: "Bite notturno trasparente a due archi sul comodino", tag: ["dimostrazione", "muta", "prodotto", "bite", "comodino", "notte", "macro"] });
  prova("«notte» e «notturno» sono parenti: col solo titolo la clip è almeno fra le vicine",
    somiglianza(beat, comodino.titolo!) >= SOGLIA_PERTINENZA);
  prova("«denti» non è «dentista»: la poltrona del dentista non copre «i denti non si toccano»",
    somiglianza("Lo metti, e i denti non si toccano più", "POV dalla poltrona del dentista che si china dentista studio") < SOGLIA_RIUSO);
  prova("…anche con tutti i tag della scheda: una clip descritta meglio non viene punita",
    somiglianza(beat, `${comodino.titolo} ${comodino.tag!.join(" ")}`) >= SOGLIA_RIUSO);
  prova("…quindi il piano la riprende",
    pianoLibreria([{ idx: 4, testo: beat, secondi: 5 }], [comodino], { formato: "9:16", voceFuoriCampo: true }).riusate === 1);
  prova("articoli e preposizioni non contano: due frasi fatte solo di quelle non si somigliano",
    somiglianza("la del per sul con", "il della nel dal alla") === 0);
  prova("una clip con una persona che si tocca la mascella non basta per «al mattino la mascella è sciolta»",
    somiglianza("Al mattino la mascella è sciolta", "Ben seduto sul letto si tocca la mascella") < SOGLIA_RIUSO);
  prova("niente in comune: zero", somiglianza("Lo metti, e i denti non si toccano più", "Bite in silicone a U in piedi sul tavolo") === 0);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
