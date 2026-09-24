/**
 * Prove del contesto di marca e del controllo del brand
 * (`lib/studio/contesto-bibbia.ts`, `lib/studio/controllo.ts`).
 *
 * `npx tsx scripts/prova-controllo.ts`. Nessun database, nessuna rete.
 *
 * La prova che conta più di tutte è la prima: che `06-base-dati/dati-canonici`
 * sia nel contesto. Era fuori da tutti e cinque i filtri del sistema, e il
 * modo in cui si scopriva un difetto così non era leggere il codice — era
 * chiedersi perché nessuna ad diceva mai un numero.
 */
import {
  CONTESTO, PERCORSI, INDISPENSABILI, vocePerPath,
  montaContesto, dichiaraBuchi, copertura,
  type Riga,
} from "../lib/studio/contesto-bibbia";
import {
  passi, controllo, riassunto, bibbiaMancante, type Fatto,
} from "../lib/studio/controllo";
import { sezioniPerTipo } from "../lib/bibbia/struttura";

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.005 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${n}`); }
  else { ko++; console.log(`  ✗ ${n}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);

titolo("il difetto da cui nasce il file");
eq("i dati canonici sono nel contesto",
   PERCORSI.includes("06-base-dati/dati-canonici"), true);
eq("e sono indispensabili, non contorno",
   INDISPENSABILI.includes("06-base-dati/dati-canonici"), true);
eq("le parole del cliente pure",
   INDISPENSABILI.includes("02-avatar/linguaggio"), true);
eq("e i divieti",
   INDISPENSABILI.includes("05-art-direction/cosa-non-fare"), true);
// I cinque filtri vecchi passavano per prefisso: uno di loro escludeva il
// gruppo 04, un altro il 05, tutti il 06. Il catalogo li copre tutti.
eq("il contesto attraversa tutti i gruppi della Bibbia",
   [...new Set(PERCORSI.map((p) => p.split("/")[0]))].sort(),
   ["00-brand-core", "01-product", "02-avatar", "03-competitor", "04-strategia", "05-art-direction", "06-base-dati"]);

titolo("l'integrità del catalogo");
eq("nessun percorso doppio", new Set(PERCORSI).size, PERCORSI.length);
eq("ogni voce ha un motivo",
   CONTESTO.filter((v) => v.perche.trim() === "").map((v) => v.path), []);
eq("ogni peso è 1, 2 o 3",
   CONTESTO.filter((v) => ![1, 2, 3].includes(v.peso)).map((v) => v.path), []);
// Le sezioni dichiarate nella struttura della Bibbia devono essere tutte
// raggiungibili dal contesto: una sezione che si compila e non arriva mai al
// modello e' esattamente il difetto che questo file esiste per chiudere.
// L'unione di tutti i tipi di attività: è il catalogo completo delle sezioni
// che un brand può vedersi chiedere di compilare.
const tutteLeSezioni = [...new Set(
  ["ecommerce", "infobusiness", "personal-brand", "digitale", "agenzia"]
    .flatMap((t) => sezioniPerTipo(t).map((s) => s.path)),
)];
const fuori = tutteLeSezioni.filter((p) => !PERCORSI.includes(p));
eq("nessuna sezione della struttura resta fuori dal contesto", fuori, []);
eq("un percorso inventato non ha voce", vocePerPath("99-boh/niente"), null);

titolo("il montaggio del contesto");
const righe: Riga[] = [
  { path: "00-brand-core/brand-core", content: "Un brand che vende sonno." },
  { path: "02-avatar/avatar", content: "Donne 45-60, dormono male da anni." },
  { path: "02-avatar/pain-points", content: "Si svegliano alle 3 e non riprendono." },
  { path: "02-avatar/linguaggio", content: "«mi giro dall'altra parte e aspetto»" },
  { path: "01-product/benefici", content: "Tiene la mandibola avanti." },
  { path: "06-base-dati/dati-canonici", content: "60 notti di prova, 129 euro." },
  { path: "05-art-direction/cosa-non-fare", content: "Mai promettere la guarigione." },
  { path: "05-art-direction/compliance", content: "Niente claim medici." },
  { path: "04-strategia/angle", content: "Il sonno che ti rubano le 3 di notte." },
  { path: "02-avatar/credenze", content: "Contorno." },
  { path: "04-strategia/landing", content: "   " },
];
const c = montaContesto(righe);
eq("le nove sezioni indispensabili entrano", c.usate.filter((p) => INDISPENSABILI.includes(p)).length, 9);
eq("il contorno pieno entra",             c.usate.includes("02-avatar/credenze"), true);
eq("una sezione con soli spazi conta come vuota", c.vuote.includes("04-strategia/landing"), true);
eq("i dati canonici sono nel testo",      c.testo.includes("129 euro"), true);
eq("ogni sezione porta il suo motivo nel testo",
   c.testo.includes("i numeri veri"), true);
eq("niente tagli con un budget normale",  c.tagliate.length, 0);

titolo("il taglio avviene per peso, non in coda");
const grosse: Riga[] = CONTESTO.map((v) => ({ path: v.path, content: "x".repeat(600) }));
const stretto = montaContesto(grosse, { budget: 2000, perSezione: 600 });
eq("qualcosa si taglia",     stretto.tagliate.length > 0, true);
eq("ma gli indispensabili non si tagliano mai",
   stretto.tagliate.filter((p) => INDISPENSABILI.includes(p)), []);
eq("e quando sforano lo si dichiara", stretto.sforato, true);
eq("con un budget che li regge non sfora niente",
   montaContesto(grosse, { budget: 9000, perSezione: 600 }).sforato, false);
eq("e li' il taglio resta dentro il budget",
   montaContesto(grosse, { budget: 9000, perSezione: 600 }).caratteri <= 9000, true);
eq("con finoA=1 entra solo l'essenziale",
   montaContesto(grosse, { finoA: 1, budget: 99999 }).usate.length, INDISPENSABILI.length);
eq("una sezione lunga non mangia le altre",
   montaContesto([{ path: "02-avatar/avatar", content: "y".repeat(5000) }], { perSezione: 100 })
     .caratteri < 200, true);
eq("senza righe non c'è testo", montaContesto([]).testo, "");
eq("e tutto risulta vuoto",     montaContesto([]).vuote.length, CONTESTO.length);

titolo("dichiarare al modello cosa non sa");
const buchi = dichiaraBuchi(montaContesto(righe));
eq("i buchi gravi si dichiarano",  buchi.includes("02-avatar/obiezioni"), true);
eq("con il motivo accanto",        buchi.includes("cosa pensa mentre legge"), true);
eq("e l'ordine di non inventarli", buchi.includes("Non colmare questi buchi inventando"), true);
// Il contorno mancante NON si dichiara: venti righe di buchi insegnano a
// ignorare l'avviso.
eq("il contorno mancante non entra", buchi.includes("02-avatar/dove"), false);
eq("una Bibbia completa non produce nessuna riga",
   dichiaraBuchi(montaContesto(CONTESTO.map((v) => ({ path: v.path, content: "pieno" })))), "");

titolo("la copertura dell'essenziale");
eq("nove su nove",  copertura(righe).piene, INDISPENSABILI.length);
eq("quota piena",   copertura(righe).quota, 1);
eq("una Bibbia vuota è a zero", copertura([]).quota, 0);
eq("e dice cosa manca",         copertura([]).mancanti.length, INDISPENSABILI.length);

// ─────────────────────────────────────────────────────────────
// Il controllo del brand
// ─────────────────────────────────────────────────────────────

const VUOTO: Fatto = {
  motore: false, modelli: 0, avatarConFoto: 0, avatarConVoce: 0,
  luoghi: 0, fotoProdotto: 0, bibbia: [], presetCompilati: 0, presetTotali: 11,
  presetMancanti: [], lingua: null, refAds: 0,
};
const PIENO: Fatto = {
  motore: true, modelli: 11, avatarConFoto: 3, avatarConVoce: 3,
  luoghi: 2, fotoProdotto: 4,
  bibbia: [...INDISPENSABILI, "04-strategia/angle"].map((path) => ({ path, pieno: true })),
  presetCompilati: 11, presetTotali: 11, presetMancanti: [], lingua: "it", refAds: 5,
};

titolo("il controllo: i due estremi");
eq("un brand vuoto è al buio",       controllo(VUOTO).livello, "al buio");
eq("e ha passi bloccanti",           controllo(VUOTO).bloccanti.length, 2);
eq("un brand completo è controllato", controllo(PIENO).livello, "controllato");
eq("e non ha un prossimo passo",      controllo(PIENO).prossimo, null);
eq("i passi sono gli stessi in tutti e due i casi",
   passi(VUOTO).length, passi(PIENO).length);
eq("undici passi",                    passi(PIENO).length, 11);

titolo("l'ordine è per costo, non per facilità");
const ids = passi(VUOTO).map((p) => p.id);
eq("il motore viene per primo",  ids[0], "motore");
eq("poi il volto",               ids[1], "volto");
eq("poi le parole del cliente",  ids[2], "parole");
eq("i numeri veri subito dopo",  ids[3], "numeri");
// Chi «migliora» non puo' mai precedere chi «ferma».
const g = passi(VUOTO).map((p) => p.gravita);
eq("le gravità non si mescolano",
   g.indexOf("migliora") > g.lastIndexOf("ferma"), true);
eq("ogni passo dice cosa si rompe senza",
   passi(VUOTO).filter((p) => p.senza.trim() === "").map((p) => p.id), []);
eq("e dove si sistema",
   passi(VUOTO).filter((p) => !p.dove.startsWith("/")).map((p) => p.id), []);

titolo("il caso vero: il preset vuoto su sette brand su sette");
const soloPreset: Fatto = { ...PIENO, presetCompilati: 0, presetMancanti: ["stile", "formato"] };
const cp = controllo(soloPreset);
eq("il preset non è fatto",     cp.passi.find((p) => p.id === "preset")!.fatto, false);
eq("ed è il prossimo passo",    cp.prossimo!.id, "preset");
eq("non blocca la generazione", cp.bloccanti.length, 0);
eq("ma il livello scende",      cp.livello !== "controllato", true);
eq("e il riassunto nomina il problema, non il punteggio",
   riassunto(cp).includes("riparte da zero"), true);
// Il preset si considera fatto a due terzi: chiedere 11 campi su 11 avrebbe
// tenuto il passo rosso per sempre.
eq("sette campi su undici bastano",
   controllo({ ...PIENO, presetCompilati: 7 }).passi.find((p) => p.id === "preset")!.fatto, true);
eq("sei no",
   controllo({ ...PIENO, presetCompilati: 6 }).passi.find((p) => p.id === "preset")!.fatto, false);

titolo("il caso vero: tre brand su sette senza Bibbia");
const senzaBibbia: Fatto = { ...PIENO, bibbia: [] };
const cb = controllo(senzaBibbia);
eq("le parole del cliente mancano", cb.passi.find((p) => p.id === "parole")!.fatto, false);
eq("i numeri veri pure",            cb.passi.find((p) => p.id === "numeri")!.fatto, false);
eq("i divieti pure",                cb.passi.find((p) => p.id === "divieti")!.fatto, false);
eq("ma si genera lo stesso",        cb.bloccanti.length, 0);
eq("ed è il punto: nessuno se ne accorge dall'interfaccia",
   cb.livello, "parziale");
eq("l'elenco di cosa compilare porta il motivo di ognuna",
   bibbiaMancante(senzaBibbia).every((x) => x.perche.length > 0), true);
eq("e sono gli indispensabili",     bibbiaMancante(senzaBibbia).length, INDISPENSABILI.length);
eq("con la Bibbia piena non manca niente", bibbiaMancante(PIENO).length, 0);

titolo("il riassunto guarda il primo problema");
eq("con un blocco, lo nomina",
   riassunto(controllo(VUOTO)).startsWith("Non si genera"), true);
eq("a posto, lo dice",
   riassunto(controllo(PIENO)).includes("solo dal copione"), true);

titolo("la quota pesa: chi ferma vale piu' di chi migliora");
// Un brand a cui manca solo il riferimento nel Brandtracker sta molto meglio
// di uno a cui manca il motore, anche se in tutti e due i casi manca un passo.
const soloRef = controllo({ ...PIENO, refAds: 0 });
const soloMotore = controllo({ ...PIENO, motore: false, modelli: 0 });
eq("un solo passo mancante, due situazioni diverse",
   soloRef.quota > soloMotore.quota, true);
eq("e solo una delle due è al buio",
   [soloRef.livello, soloMotore.livello], ["buono", "al buio"]);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
