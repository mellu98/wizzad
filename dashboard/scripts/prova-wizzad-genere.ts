// Prove del filtro «uomo o donna» (lib/wizzad/genere.ts) e di «Chi parla»
// nella guida. In testa i tre copy veri dell'UGC «18 Minuti al Giorno» del
// 07/12/2026, come stanno nelle ad consegnate.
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
// Un copy che si smentisce: lei nella prima battuta, lui nella seconda.
const CONTRASTO = [
  "Onestamente? La sera sono stanca morta e non ho tempo per niente, figurati per un corso online.",
  "Mi sono iscritto lo stesso, e ora ogni sera ci metto diciotto minuti. Link qui sotto.",
].join("\n");

sezione("I COPY VERI DI OGGI");
prova("v1 ammorbidita: non dice chi parla → null, nessuna prova", chi(V1) === null && genereDelCopione(V1).prove.length === 0);
const v2 = genereDelCopione(V2);
prova("v2: uomo, da «faccio l'aiuto cuoco» e «Mi sono iscritto»",
  v2.genere === "uomo" && v2.prove.join(" | ") === "«faccio l'aiuto cuoco» → uomo | «Mi sono iscritto» → uomo");
prova("v3: «non sono uno smanettone» non decide → null", chi(V3) === null);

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

sezione("L'AVVISO QUANDO NON TORNANO");
prova("v2 con «Uomo»: nessun avviso", controllaGenere(V2, "Uomo") === null);
const avviso = controllaGenere(V2, "Donna") ?? "";
prova("v2 con «Donna»: l'avviso dice la scelta, la frase e cosa scegliere",
  avviso.startsWith("Hai scelto «Donna»") && avviso.includes("«faccio l'aiuto cuoco»") && avviso.includes("Scegli «Uomo»"));
prova("«sono stanca» con «Uomo»: si propone «Donna»", (controllaGenere("La sera sono stanca.", "Uomo") ?? "").includes("Scegli «Donna»"));
prova("copy che non lo dice: nessun avviso, qualunque sia la scelta", controllaGenere(V1, "Uomo") === null && controllaGenere(V1, "Donna") === null);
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
const s4 = muovi(alCopy(V1), { t: "avanti" });
prova("v1: il copy non lo dice, «Chi parla» resta da scegliere",
  s4.passo === 3 && !s4.scelte.genere && blocco(s4) === "Scegli «Chi parla»." && chiParla(s4).nota.startsWith("Il copy non dice"));
const s5 = muovi(alCopy(CONTRASTO), { t: "avanti" });
prova("copy con tutte e due: niente preimpostazione, avviso subito",
  s5.passo === 3 && !s5.scelte.genere && (chiParla(s5).avviso ?? "").includes("Sistema il copy"));
const s6 = muovi(alCopy(V2, "broll-voce"), { t: "avanti" });
prova("B-roll + voce: lo stesso, la voce sopra è di un uomo", s6.passo === 3 && s6.scelte.genere === "Uomo");
const s7 = muovi(alCopy(V2, "persona-che-parla"), { t: "avanti" });
prova("Persona che parla: nessun «Chi parla» aggiunto alle scelte", s7.passo === 3 && !("genere" in s7.scelte));

console.log(`\n${ok} passate, ${ko} fallite`);
process.exit(ko ? 1 : 0);
