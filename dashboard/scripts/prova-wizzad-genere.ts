// Prove del filtro «uomo o donna» (lib/wizzad/genere.ts) e di «Chi parla»
// nella guida. In testa i copy veri dell'UGC «18 Minuti al Giorno» del
// 07/12/2026: le tre prime versioni (V1, V2, V3) e le due rifatte al femminile
// la sera stessa (V1F, V3F), come stanno nelle ad consegnate.
//
// `npx tsx scripts/prova-wizzad-genere.ts` dalla cartella dashboard.

import { controllaGenere, genereDaScelta, genereDelCopione } from "../lib/wizzad/genere";
import { FORMATI, formato } from "../lib/wizzad/formati";
import { blocco, chiParla, iniziale, muovi, richiesta, type StatoGuida } from "../lib/wizzad/guida";
import { dividi } from "../lib/wizzad/copione";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);
const chi = (t: string) => genereDelCopione(t).genere;

const V1 = [
  "Lavoro ancora in ufficio, e non lo voglio lasciare. Però cercavo qualcosa in più: senza rischiare i risparmi, senza ore davanti al computer, senza diventare uno smanettone.",
  "Poi ho trovato 18 Minuti al Giorno: ti spiegano tutto, passo passo. Vuoi capire come funziona? Clicca qui sotto.",
].join("\n");
const V2 = [
  "Onestamente? Pensavo fosse l'ennesima fregatura su internet. Ho 42 anni, faccio l'aiuto cuoco e ho una famiglia: non posso buttare soldi in cose che non funzionano.",
  "Mi sono iscritto lo stesso. Ti spiegano tutto, anche se di internet non capisci niente. Guarda tu stesso: link qui sotto.",
].join("\n");
const V3 = [
  "Io col computer non sono uno smanettone. Il problema di noi dipendenti è il tempo: dopo una giornata in piedi, chi ha voglia di stare davanti a uno schermo?",
  "18 Minuti al Giorno è fatto per chi lavora: poco tempo, tutto spiegato. Vuoi vedere di cosa si tratta? Link qui sotto.",
].join("\n");
// Le due rifatte al femminile (07/12, sera): la v1 con «una smanettona», la v3 con «non sono esperta».
const V1F = [
  "Lavoro ancora in ufficio, e non lo voglio lasciare. Però cercavo qualcosa in più: senza ore davanti al computer, senza diventare una smanettona.",
  "Poi ho trovato 18 Minuti al Giorno: ti spiegano tutto, passo passo. Vuoi capire come funziona? Clicca qui sotto.",
].join("\n");
const V3F = [
  "Io col computer non sono esperta. Il problema di noi dipendenti è il tempo: dopo una giornata in piedi, chi ha voglia di stare davanti a uno schermo?",
  "18 Minuti al Giorno è fatto per chi lavora: poco tempo, tutto spiegato. Vuoi vedere di cosa si tratta? Link qui sotto.",
].join("\n");
// Le tre varianti del 09/12 (uomo impiegato, donna infermiera, uomo barista), come stanno nei brief.json di tappa-3.
const V4 = [
  "Lavoro da undici anni e non mollo. Però sono stanco di vedere sempre la stessa cifra: cercavo qualcosa di diverso, niente di complicato, senza stravolgere la mia vita.",
  "Poi mi hanno parlato di 18 Minuti al Giorno: ti spiegano tutto, passo passo. Vuoi capire come funziona? Clicca qui sotto.",
].join("\n");
const V5 = [
  "Sinceramente? Pensavo fosse l'ennesima fregatura su internet. Ho quarantacinque anni, faccio l'infermiera, non posso buttare soldi e di tempo da perdere non ne ho.",
  "Mi sono iscritta lo stesso. Ti spiegano tutto, anche se di internet non capisci niente. Guarda con i tuoi occhi: link qui sotto.",
].join("\n");
const V6 = [
  "Faccio il barista. Non sono un trader e non lo sarò mai. Il problema è il tempo: dopo dieci ore in piedi dietro al bancone, chi ha voglia di studiare?",
  "18 Minuti al Giorno è fatto per chi lavora: poco tempo, tutto spiegato. Vuoi vedere di cosa si tratta? Link qui sotto.",
].join("\n");
// La V1 senza lo «smanettone»: un copy che davvero non dice chi parla.
const V1_NEUTRA = V1.replace(", senza diventare uno smanettone.", ".");
// Un copy che si smentisce: lei nella prima battuta, lui nella seconda.
const CONTRASTO = [
  "Onestamente? La sera sono stanca morta e non ho tempo per niente, figurati per un corso online.",
  "Mi sono iscritto lo stesso, e ora ogni sera ci metto diciotto minuti. Link qui sotto.",
].join("\n");

sezione("I COPY VERI DI OGGI");
prova("v1 ammorbidita: «senza diventare uno smanettone» → uomo (con voce e volto di donna era un ad che si smentiva)",
  genereDelCopione(V1).genere === "uomo" && genereDelCopione(V1).prove.join(" | ") === "«senza diventare uno smanettone» → uomo");
prova("v1 senza lo «smanettone»: non dice chi parla → null, nessuna prova", chi(V1_NEUTRA) === null && genereDelCopione(V1_NEUTRA).prove.length === 0);
const v2 = genereDelCopione(V2);
prova("v2: uomo, da «faccio l'aiuto cuoco» e «Mi sono iscritto»",
  v2.genere === "uomo" && v2.prove.join(" | ") === "«faccio l'aiuto cuoco» → uomo | «Mi sono iscritto» → uomo");
prova("v3: «non sono uno smanettone» → uomo (stessa storia della v1: voce di donna, copy da uomo)",
  chi(V3) === "uomo" && genereDelCopione(V3).prove.join(" | ") === "«sono uno smanettone» → uomo");
prova("v1 rifatta al femminile: «senza diventare una smanettona» → donna",
  genereDelCopione(V1F).genere === "donna" && genereDelCopione(V1F).prove.join(" | ") === "«senza diventare una smanettona» → donna");
prova("v3 rifatta al femminile: «sono esperta» → donna",
  genereDelCopione(V3F).genere === "donna" && genereDelCopione(V3F).prove.join(" | ") === "«sono esperta» → donna");

sezione("LE TRE VARIANTI DEL 09/12");
prova("V4 (impiegato, cucina): «sono stanco» → uomo",
  chi(V4) === "uomo" && genereDelCopione(V4).prove.join(" | ") === "«sono stanco» → uomo");
prova("V5 (infermiera, panchina): «faccio l'infermiera» e «Mi sono iscritta» → donna",
  chi(V5) === "donna" && genereDelCopione(V5).prove.join(" | ") === "«faccio l'infermiera» → donna | «Mi sono iscritta» → donna");
prova("V6 (barista, scooter): «Faccio il barista» e «sono un trader» → uomo (senza l'articolo il copy non diceva niente)",
  chi(V6) === "uomo" && genereDelCopione(V6).prove.join(" | ") === "«Faccio il barista» → uomo | «sono un trader» → uomo");
prova("V6 con la scelta «Donna»: l'avviso nomina «Faccio il barista»",
  (controllaGenere(V6, "Donna") ?? "").includes("«Faccio il barista»") && controllaGenere(V6, "Uomo") === null);

sezione("LE FRASI DEL BRIEF");
prova("«Mi sono iscritto lo stesso» → uomo", chi("Mi sono iscritto lo stesso.") === "uomo");
prova("«faccio l'aiuto cuoco» → uomo", chi("Ho 42 anni e faccio l'aiuto cuoco.") === "uomo");
prova("anche con l'apostrofo tipografico e in maiuscolo", chi("faccio l’aiuto cuoco") === "uomo" && chi("FACCIO L'AIUTO CUOCO") === "uomo");
prova("«sono stanca» → donna", chi("La sera sono stanca.") === "donna");
prova("«sono a casa» → null", chi("Alle sei sono a casa.") === null);
const c = genereDelCopione(CONTRASTO);
prova("lei e lui nello stesso copy → null, con tutte e due le prove in ordine",
  c.genere === null && c.prove.join(" | ") === "«sono stanca» → donna | «Mi sono iscritto» → uomo");

sezione("NEL DUBBIO NON DECIDE");
for (const [frase, perche] of [
  ["Sono le sei e sono ancora in ufficio.", "l'ora e il posto"],
  ["Sono la sola persona che conosco che ci ha provato.", "un articolo"],
  ["Sono d'accordo, sono contro le scorciatoie e sono senza tempo.", "le preposizioni"],
  ["Sono ottimista, sono pediatra, sono osteopata.", "le parole che valgono per tutti e due"],
  ["Sono quattro anni che ci provo. Sono trenta euro al mese: sono trecento in un anno.", "i numeri"],
  ["Ciao, sono Luca.", "un nome proprio"],
  ["Ci sono ancora. Queste sono foto vere, sono euro buttati.", "le parole che non cambiano"],
  ["Ci sono stati problemi, ci sono state attese.", "il plurale"],
  ["Sono solo 18 minuti al giorno.", "«solo» con un numero dopo"],
  ["I corsi sono fuffa, i social sono tempo perso, sono roba da smanettoni.", "un nome dopo un «sono» plurale"],
  ["Sono via tutto il giorno e sono indietro con le bollette.", "gli avverbi di luogo"],
  ["Sei stanco? Guarda tu stesso.", "la seconda persona"],
  ["Mia mamma diceva sempre di risparmiare.", "la mamma di chi parla"],
  ["Ci sono un cameriere e una cuoca.", "«ci sono», non «io sono»"],
  ["Sono una frana con i numeri.", "un nome che non cambia con il sesso"],
  ["Sono un disastro e sono una frana.", "due nomi che valgono per tutti e due"],
  ["Sei una smanettona? Guarda tu stesso.", "la seconda persona"],
  ["Vuoi diventare una smanettona? Non serve.", "«diventare» dopo «vuoi»: parla di chi guarda"],
  ["Non devi essere uno smanettone: ti spiegano tutto.", "«essere» alla seconda persona"],
  ["Ci sono uno smanettone e una smanettona in ogni gruppo.", "«ci sono», non «io sono»"],
  ["Gli smanettoni ci riescono, ma io no.", "il plurale"],
  ["Faccio l'autista da dieci anni.", "«l'» davanti a un nome che non cambia: va bene a tutti e due"],
  ["Lavoro come barista.", "un nome che non cambia, senza articolo"],
  ["Sono barista, sono dentista, sono dipendente.", "un nome che non cambia, senza articolo"],
  ["Sono una lista di cose da fare, sono una pista.", "parole in «-ista» che non sono persone"],
  ["Ci sono un barista e una dentista in ogni quartiere.", "«ci sono», non «io sono»"],
  ["Sei un trader? Guarda tu stesso.", "la seconda persona"],
  ["Vuoi fare il barista? Non serve.", "«fare» dopo «vuoi»: parla di chi guarda"],
  ["Mio cugino fa il barista.", "la terza persona"],
  ["I corsi sono il futuro, le lezioni sono una guida.", "«sono» plurale: non parla di chi parla"],
] as const) prova(`${perche}: «${frase}» → null`, chi(frase) === null);

sezione("MESTIERI, FAMIGLIA, PARTICIPI");
for (const [frase, atteso] of [
  ["Faccio la commessa da dieci anni.", "donna"],
  ["Lavoro come cameriera.", "donna"],
  ["Sono un'infermiera.", "donna"],
  ["Sono impiegato in banca.", "uomo"],
  ["Mio marito non ci credeva.", "donna"],
  ["Mia moglie non ci credeva.", "uomo"],
  ["Sono papà di due bambini.", "uomo"],
  ["Sono una mamma che lavora.", "donna"],
  ["Sono stata licenziata a marzo.", "donna"],
  ["Ci sono stato anch'io.", "uomo"],
  ["C’ero stata anch’io.", "donna"],
  ["Mi sento rinato.", "uomo"],
  ["Ne sono convinta.", "donna"],
  ["Sono rimasta senza parole.", "donna"],
  ["Sono occupata tutto il giorno.", "donna"],
  ["Sono assolutamente convinto.", "uomo"],
  ["Sono sola, e la sera sono solo stanca.", "donna"],
  ["SONO STANCA.", "donna"],
] as const) prova(`«${frase}» → ${atteso}`, chi(frase) === atteso);

sezione("SMANETTONE E SMANETTONA");
for (const [frase, atteso] of [
  ["Cercavo qualcosa senza diventare una smanettona.", "donna"],
  ["Cercavo qualcosa senza diventare uno smanettone.", "uomo"],
  ["SENZA DIVENTARE UNA SMANETTONA.", "donna"],
  ["Io col computer non sono una smanettona.", "donna"],
  ["Io col computer non sono uno smanettone.", "uomo"],
  ["Non sono un smanettone, lo ammetto.", "uomo"],
  ["Sono smanettona da sempre.", "donna"],
  ["Sono smanettone da sempre.", "uomo"],
  ["Ero una smanettona del computer.", "donna"],
  ["Non sono mai stata una smanettona.", "donna"],
  ["Sono sempre stato uno smanettone.", "uomo"],
  ["Sarei una smanettona, se avessi tempo.", "donna"],
] as const) prova(`«${frase}» → ${atteso}`, chi(frase) === atteso);
prova("lo «smanettone» e una «commessa» nello stesso copy: tutte e due le prove, genere null",
  (() => { const r = genereDelCopione("Faccio la commessa. Senza diventare uno smanettone."); return r.genere === null && r.prove.join(" | ") === "«Faccio la commessa» → donna | «Senza diventare uno smanettone» → uomo"; })());

sezione("NOMI CHE NON CAMBIANO: L'ARTICOLO DECIDE");
for (const [frase, atteso] of [
  ["Faccio il barista.", "uomo"],
  ["Faccio la barista.", "donna"],
  ["Faccio lo stilista.", "uomo"],
  ["FACCIO IL BARISTA.", "uomo"],
  ["Sono un dentista.", "uomo"],
  ["Sono una dentista.", "donna"],
  ["Sono un artista.", "uomo"],
  ["Sono un'artista.", "donna"],
  ["Sono un’autista.", "donna"],
  ["Sono un autista.", "uomo"],
  ["Non sono un trader.", "uomo"],
  ["Non sono una trader.", "donna"],
  ["Sono ancora un dipendente.", "uomo"],
  ["Sono ancora una dipendente.", "donna"],
  ["Sono una dipendente di un'azienda.", "donna"],
  ["Ero un commerciante.", "uomo"],
  ["Ero una commerciante.", "donna"],
  ["Sarei una freelance, se avessi tempo.", "donna"],
  ["Facevo il tassista.", "uomo"],
  ["Facevo la tassista.", "donna"],
] as const) prova(`«${frase}» → ${atteso}`, chi(frase) === atteso);
prova("«Faccio il barista» e «sono stanca» nello stesso copy: tutte e due le prove, genere null, avviso sul copy",
  (() => {
    const t = "Faccio il barista e la sera sono stanca.";
    const r = genereDelCopione(t);
    return r.genere === null && r.prove.join(" | ") === "«Faccio il barista» → uomo | «sono stanca» → donna" && (controllaGenere(t, "Uomo") ?? "").startsWith("Nel copy chi parla è sia un uomo");
  })());

sezione("L'AVVISO QUANDO NON TORNANO");
prova("v2 con «Uomo»: nessun avviso", controllaGenere(V2, "Uomo") === null);
const avviso = controllaGenere(V2, "Donna") ?? "";
prova("v2 con «Donna»: l'avviso dice la scelta, la frase e cosa scegliere",
  avviso.startsWith("Hai scelto «Donna»") && avviso.includes("«faccio l'aiuto cuoco»") && avviso.includes("Scegli «Uomo»"));
prova("«sono stanca» con «Uomo»: si propone «Donna»", (controllaGenere("La sera sono stanca.", "Uomo") ?? "").includes("Scegli «Donna»"));
prova("copy che non lo dice: nessun avviso, qualunque sia la scelta", controllaGenere(V1_NEUTRA, "Uomo") === null && controllaGenere(V1_NEUTRA, "Donna") === null);
const avvisoV1 = controllaGenere(V1, "Donna") ?? "";
prova("v1 col copy da uomo e «Donna» scelta: l'avviso cita lo «smanettone» e propone «Uomo»",
  avvisoV1.startsWith("Hai scelto «Donna»") && avvisoV1.includes("«senza diventare uno smanettone»") && avvisoV1.includes("Scegli «Uomo»"));
prova("v1 rifatta al femminile con «Donna»: nessun avviso; con «Uomo»: propone «Donna»",
  controllaGenere(V1F, "Donna") === null && (controllaGenere(V1F, "Uomo") ?? "").includes("Scegli «Donna»"));
prova("nessuna scelta ancora: nessun avviso", controllaGenere(V2, undefined) === null && controllaGenere(V2, "") === null);
prova("copy con tutte e due: l'avviso c'è sempre, è il copy da sistemare",
  ["Uomo", "Donna", null].every((s) => (controllaGenere(CONTRASTO, s) ?? "").includes("sia un uomo («Mi sono iscritto») sia una donna («sono stanca»)")));
prova("la scelta si legge senza badare a maiuscole e spazi", genereDaScelta(" donna ") === "donna" && genereDaScelta("Uomo") === "uomo" && genereDaScelta("Altro") === null);

sezione("I FORMATI");
prova("«Chi parla» c'è solo in UGC realistico e B-roll + voce",
  FORMATI.filter((x) => x.controlli.some((k) => k.id === "genere")).map((x) => x.id).join() === "ugc-realistico,broll-voce");
prova("è la prima scelta, con Uomo e Donna", ["ugc-realistico", "broll-voce"].every((id) => {
  const k = formato(id).controlli[0];
  return k.id === "genere" && k.etichetta === "Chi parla" && k.opzioni.join() === "Uomo,Donna";
}));
prova("gli altri controlli di UGC realistico restano quelli", formato("ugc-realistico").controlli.slice(1).map((k) => k.id).join() === "volto,vestito,luogo,inquadratura");
prova("Persona che parla non cambia: cinque scelte, senza «Chi parla»", formato("persona-che-parla").controlli.map((k) => k.id).join() === "volto,voce,vestito,luogo,inquadratura");
prova("i due formati restano spenti: il motore fa solo Persona che parla", !formato("ugc-realistico").attivo && !formato("broll-voce").attivo);

sezione("LA GUIDA PREIMPOSTA «CHI PARLA» DAL COPY");
const alCopy = (testo: string, id = "ugc-realistico", scelte: Record<string, string> = {}): StatoGuida =>
  ({ ...iniziale(), partenza: "copione", testo, formato: id, passo: 2, battute: dividi(testo), scelte });
const s2 = muovi(alCopy(V2), { t: "avanti" });
prova("v2: entrando al passo 4 «Chi parla» è già «Uomo»", s2.passo === 3 && s2.scelte.genere === "Uomo");
prova("e sotto c'è il perché, senza avviso",
  chiParla(s2).nota === "Dal copy: parla un uomo («faccio l'aiuto cuoco», «Mi sono iscritto»)." && chiParla(s2).avviso === null);
prova("la scelta arriva al server con l'ad", richiesta(s2).scelte.genere === "Uomo");
let sD = muovi(s2, { t: "scelta", id: "genere", valore: "Donna" });
prova("se si sceglie «Donna» arriva l'avviso", (chiParla(sD).avviso ?? "").startsWith("Hai scelto «Donna»"));
for (const k of formato(sD.formato).controlli) if (!sD.scelte[k.id]) sD = muovi(sD, { t: "scelta", id: k.id, valore: k.opzioni[0] });
prova("l'avviso non ferma la guida: decide chi lavora", blocco(muovi(sD, { t: "nome", nome: "Prova" })) === null);
const s3 = muovi(alCopy(V2, "ugc-realistico", { genere: "Donna" }), { t: "avanti" });
prova("una scelta fatta prima non si tocca, e l'avviso la segnala", s3.scelte.genere === "Donna" && chiParla(s3).avviso !== null);
const s4 = muovi(alCopy(V1_NEUTRA), { t: "avanti" });
prova("v1 senza lo «smanettone»: il copy non lo dice, «Chi parla» resta da scegliere",
  s4.passo === 3 && !s4.scelte.genere && blocco(s4) === "Scegli «Chi parla»." && chiParla(s4).nota.startsWith("Il copy non dice"));
const s4F = muovi(alCopy(V1F), { t: "avanti" });
prova("v1 rifatta al femminile: entrando al passo 4 «Chi parla» è già «Donna», e sotto c'è la frase",
  s4F.passo === 3 && s4F.scelte.genere === "Donna" && chiParla(s4F).nota === "Dal copy: parla una donna («senza diventare una smanettona»)." && chiParla(s4F).avviso === null);
const s4M = muovi(alCopy(V3), { t: "avanti" });
prova("v3 col copy da uomo: «Chi parla» preimpostato su «Uomo»", s4M.passo === 3 && s4M.scelte.genere === "Uomo");
const s5 = muovi(alCopy(CONTRASTO), { t: "avanti" });
prova("copy con tutte e due: niente preimpostazione, avviso subito",
  s5.passo === 3 && !s5.scelte.genere && (chiParla(s5).avviso ?? "").includes("Sistema il copy"));
const s6 = muovi(alCopy(V2, "broll-voce"), { t: "avanti" });
prova("B-roll + voce: lo stesso, la voce sopra è di un uomo", s6.passo === 3 && s6.scelte.genere === "Uomo");
const s7 = muovi(alCopy(V2, "persona-che-parla"), { t: "avanti" });
prova("Persona che parla: nessun «Chi parla» aggiunto alle scelte", s7.passo === 3 && !("genere" in s7.scelte));

console.log(`\n${ok} passate, ${ko} fallite`);
process.exit(ko ? 1 : 0);
