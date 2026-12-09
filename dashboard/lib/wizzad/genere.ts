// Chi parla nel copione: un uomo o una donna? (richiesta di Lory, 07/12/2026)
//
// Dal copy si capisce quando chi parla dice qualcosa di sé al maschile o al
// femminile: «mi sono iscritto», «sono stanca», «faccio l'aiuto cuoco»,
// «mio marito». Volto e voce dell'ad devono essere dello stesso sesso di chi
// parla, o l'ad si smentisce da sola alla prima frase.
//
// Puro: legge solo il testo. Guarda solo la prima persona: «sei stanco?»
// parla di chi guarda, non di chi parla. Nel dubbio non decide: meglio «il
// copy non lo dice» che una scelta sbagliata fatta al posto di chi lavora.

export type Genere = "uomo" | "donna";
export type LetturaGenere = { genere: Genere | null; prove: string[] };

// Niente \b: per JavaScript «à» non è una lettera, e «papà\b» non chiuderebbe mai.
const L = "\\p{L}";
const INIZIO = `(?<![${L}])`;
const FINE = `(?![${L}])`;
const SP = "\\s+";
// «Ci sono un cameriere e una cuoca» è «ci sono», non «io sono»: davanti a un mestiere o a un parente non conta.
const NON_CI = `(?<!(?:^|[^${L}])(?:ci|ce${SP}ne)${SP})`;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, SP);
const alternative = (parole: string[]) => [...parole].sort((a, b) => b.length - a.length).map(esc).join("|");

// Fra il verbo e la parola possono stare uno o due avverbi: «sono sempre stanca», «sono un po' stanco».
const AVVERBI = ["un po'", "po'", "ancora", "sempre", "già", "molto", "troppo", "tanto", "poco", "così", "davvero",
  "proprio", "anche", "pure", "mai", "mica", "più", "ormai", "solo", "soltanto", "parecchio", "abbastanza",
  "piuttosto", "quasi", "appena", "ben", "super", "mega", "ultra", "iper"];
const AVV = `(?:${SP}(?:${alternative(AVVERBI)}|[${L}]+mente))`;

// «Sono / ero / mi sono / mi sento …» e la parola che dice il sesso. «Sono» è anche la
// terza plurale: con un aggettivo la parola dopo è al plurale («sono stanchi», «sono
// arrivate»), con un nome no («i corsi sono fuffa»): i nomi più comuni stanno fra le neutre.
const ESSERE = new RegExp(
  `${INIZIO}(?:(?:(?:mi|ci|me${SP}ne|ce${SP}ne|ne)${SP})?(?:sono|ero|sarò|sarei)|mi${SP}(?:sento|sentivo|sentirò|sentirei))` +
  `${AVV}{0,2}${SP}(?:(stat[oa])${AVV}{0,2}${SP})?([${L}]+)${FINE}`, "giu");

// Le parole in -o e in -a che dopo «sono» non dicono niente di chi parla.
const NEUTRE = new Set([
  // articoli e preposizioni: «sono a casa», «sono le sei», «sono la sola persona», «sono alla fermata»
  "il", "lo", "la", "le", "gli", "un", "uno", "una", "da", "di", "in", "con", "su", "per", "tra", "fra",
  "al", "allo", "alla", "ai", "agli", "alle", "dal", "dallo", "dalla", "dai", "dagli", "dalle", "del", "dello",
  "della", "dei", "degli", "delle", "nel", "nello", "nella", "nei", "negli", "nelle", "sul", "sullo", "sulla",
  "sui", "sugli", "sulle", "col", "coi", "senza", "verso", "contro", "dopo", "prima", "fino", "circa", "presso",
  "dentro", "fuori", "sopra", "sotto", "dietro", "davanti", "accanto", "intorno", "attorno", "oltre", "insieme",
  "vicino", "lontano",
  // avverbi, quantità e pronomi: «ci sono ancora», «sono solo 18 minuti», «sono io», «non sono nessuno».
  // Anche «solo»: «sono sola» resta donna, ma «sono solo» da solo non si legge.
  ...AVVERBI, "ora", "qua", "quanto", "adesso", "apposta", "presto", "spesso", "almeno", "ovunque", "altrove",
  "magari", "comunque", "tipo", "meglio", "peggio", "via", "avanti", "indietro", "tanta", "troppa", "molta", "poca",
  "tutto", "tutta", "io", "tu", "lui", "lei", "noi", "voi", "loro", "questo", "questa", "quello", "quella",
  "qualcuno", "nessuno", "ognuno", "ciascuno", "nulla", "niente", "altro", "altra",
  // nomi dopo un «sono» plurale: «i social sono tempo perso», «sono roba da smanettoni», «sono fuffa»
  "tempo", "roba", "fuffa", "truffa", "fregatura",
  // parole che non cambiano: «sono foto vere», «sono euro buttati», «sono pro»
  "foto", "video", "audio", "auto", "moto", "euro", "demo", "promo", "info", "logo", "pro", "rosa", "viola", "lilla",
  // nomi che valgono per tutti e due: «sono capo reparto», «sono medico», «sono vittima di…»
  "capo", "medico", "architetto", "avvocato", "notaio", "chirurgo", "membro", "collega", "atleta", "pilota", "guida",
  "ipocrita", "belga", "pirata", "vittima", "causa", "persona", "autodidatta", "analfabeta", "cosmopolita",
  "acrobata", "geometra", "poeta",
]);
// «Sono ottimista», «sono pediatra», «sono osteopata»: vanno bene a tutti e due. Niente «-asta»
// o «-pata» in generale: si porterebbero via «sono rimasta» e «sono occupata».
const INVARIABILI = /(?:ista|iota|iatra|opata|entusiasta)$/u;

// «Sono quattro anni che…», «sono trecento euro»: un numero scritto in lettere non è un aggettivo.
const PEZZI_NUMERO = ["zero", "un", "uno", "due", "tre", "tré", "quattro", "cinque", "sei", "sette", "otto", "nove",
  "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto",
  "diciannove", "vent", "venti", "trent", "trenta", "quarant", "quaranta", "cinquant", "cinquanta", "sessant",
  "sessanta", "settant", "settanta", "ottant", "ottanta", "novant", "novanta", "cento", "mille", "mila",
].sort((a, b) => b.length - a.length);
function eNumero(p: string): boolean {
  for (let s = p; s;) {
    const pezzo = PEZZI_NUMERO.find((x) => s.startsWith(x));
    if (!pezzo) return false;
    s = s.slice(pezzo.length);
  }
  return true;
}

function dallaParola(parola: string): Genere | null {
  // «Sono Luca», «sono Andrea»: un nome proprio non si legge dalla vocale.
  if (/^\p{Lu}\p{Ll}/u.test(parola)) return null;
  const p = parola.toLowerCase();
  if (p.length < 3 || NEUTRE.has(p) || INVARIABILI.test(p) || eNumero(p)) return null;
  if (p.endsWith("o")) return "uomo";
  if (p.endsWith("a")) return "donna";
  return null;
}

// I mestieri: «faccio l'aiuto cuoco», «lavoro come cameriera», «sono un'infermiera».
// Solo quelli che hanno una forma per lui e una per lei: «sono barista» non dice niente.
const MESTIERI: [string, string][] = [
  ["aiuto cuoco", "aiuto cuoca"], ["cuoco", "cuoca"], ["impiegato", "impiegata"], ["commesso", "commessa"],
  ["cameriere", "cameriera"], ["infermiere", "infermiera"], ["operaio", "operaia"], ["cassiere", "cassiera"],
  ["magazziniere", "magazziniera"], ["parrucchiere", "parrucchiera"], ["segretario", "segretaria"],
  ["maestro", "maestra"], ["ragioniere", "ragioniera"], ["pizzaiolo", "pizzaiola"], ["fornaio", "fornaia"],
  ["panettiere", "panettiera"], ["pasticciere", "pasticciera"], ["addetto", "addetta"], ["fattorino", "fattorina"],
  ["postino", "postina"], ["poliziotto", "poliziotta"], ["muratore", "muratrice"], ["meccanico", "meccanica"],
  ["idraulico", "idraulica"], ["artigiano", "artigiana"], ["venditore", "venditrice"], ["operatore", "operatrice"],
  ["programmatore", "programmatrice"], ["educatore", "educatrice"], ["imprenditore", "imprenditrice"],
  ["lavoratore", "lavoratrice"], ["pensionato", "pensionata"], ["casalingo", "casalinga"],
];
const DI_MESTIERE = new Map<string, Genere>(MESTIERI.flatMap(([m, f]): [string, Genere][] => [[m, "uomo"], [f, "donna"]]));
const MESTIERE = new RegExp(
  `${INIZIO}(?:(?:faccio|facevo|farò)${SP}(?:(?:il|lo|la)${SP}|l')` +
  `|(?:lavoro|lavoravo)${SP}come${SP}(?:(?:il|lo|la)${SP}|l')?` +
  `|${NON_CI}(?:sono|ero)${SP}(?:(?:un|uno|una)${SP}|un')?)(${alternative([...DI_MESTIERE.keys()])})${FINE}`, "giu");

// Chi è, detto con un nome: «sono un uomo», «faccio la mamma», «mio marito». «Mia mamma» invece
// no: è la madre di chi parla, e una mamma ce l'hanno tutti.
const ESSERE_O_FARE = `${INIZIO}${NON_CI}(?:sono|ero|faccio|facevo)${SP}`;
const PERSONE: [RegExp, Genere][] = [
  [new RegExp(`${ESSERE_O_FARE}(?:(?:il|un)${SP})?(?:uomo|ragazzo|marito|fidanzato|nonno|padre|papà|papa')${FINE}`, "giu"), "uomo"],
  [new RegExp(`${ESSERE_O_FARE}(?:(?:la|una)${SP})?(?:donna|ragazza|moglie|fidanzata|nonna|madre|mamma)${FINE}`, "giu"), "donna"],
  [new RegExp(`${INIZIO}mia${SP}(?:moglie|fidanzata)${FINE}`, "giu"), "uomo"],
  [new RegExp(`${INIZIO}mio${SP}(?:marito|fidanzato)${FINE}`, "giu"), "donna"],
];

// Il nome con cui chi parla si descrive e che ha una forma per lui e una per lei: «non sono
// uno smanettone», «senza diventare una smanettona». Come per i mestieri contano solo i nomi
// con due forme: «sono una frana» e «sono un disastro» non dicono niente di chi parla.
// Vale dopo «sono / ero / sarò / sarei» e dopo «senza diventare», che nel copy è chi racconta
// cosa cercava («cercavo qualcosa in più: senza ore davanti al computer, senza diventare una
// smanettona»). Restano fuori «sei una smanettona?», «vuoi diventare uno smanettone?» e «non
// devi essere uno smanettone»: parlano di chi guarda, come ogni seconda persona.
const NOMI_DUE_FORME: [string, string][] = [["smanettone", "smanettona"]];
const DI_NOME = new Map<string, Genere>(NOMI_DUE_FORME.flatMap(([m, f]): [string, Genere][] => [[m, "uomo"], [f, "donna"]]));
const NOME = new RegExp(
  `${INIZIO}(?:${NON_CI}(?:sono|ero|sarò|sarei)${AVV}{0,2}|senza${SP}diventare)${SP}` +
  `(?:(?:un|uno|una)${SP})?(${alternative([...DI_NOME.keys()])})${FINE}`, "giu");

// I nomi di persona che non cambiano fra lui e lei — «barista», «dentista», «dipendente»,
// «trader» — da soli non dicono niente («sono barista»), ma con l'articolo sì: «faccio il
// barista», «sono una dipendente», «non sono un trader». «Un'» davanti a una vocale è
// femminile («sono un'artista»), «l'» non decide («faccio l'autista»). Lista chiusa di
// persone e non un suffisso: con «-ista» ci finirebbero «una lista» e «una pista». Con
// «sono» valgono solo gli articoli indeterminati: «questi corsi sono il futuro» non parla
// di chi parla. Il «ci sono» e la seconda persona restano fuori, come sempre.
const SENZA_DUE_FORME = [
  "barista", "dentista", "giornalista", "farmacista", "autista", "tassista", "elettricista", "commercialista",
  "fisioterapista", "estetista", "pianista", "artista", "stilista", "cantante", "commerciante", "insegnante", "consulente",
  "dipendente", "professionista", "pendolare", "freelance", "trader", "dropshipper", "influencer", "single", "genitore",
];
const DI_ARTICOLO = new Map<string, Genere>([
  ["il", "uomo"], ["lo", "uomo"], ["un", "uomo"], ["uno", "uomo"], ["la", "donna"], ["una", "donna"], ["un'", "donna"],
]);
const PERSONA_SENZA_FORME = new RegExp(
  `${INIZIO}(?:(?:faccio|facevo|farò)${SP}(il|lo|la)${SP}` +
  `|${NON_CI}(?:sono|ero|sarò|sarei)${AVV}{0,2}${SP}(?:(un|uno|una)${SP}|(un')))` +
  `(${alternative(SENZA_DUE_FORME)})${FINE}`, "giu");

type Segno = { i: number; frase: string; genere: Genere };

/** I punti del copy in cui chi parla dice il suo sesso, nell'ordine in cui compaiono. */
function segni(testo: string): Segno[] {
  // L'apostrofo tipografico vale quello dritto: stessa lunghezza, quindi le posizioni restano quelle del testo.
  const t = String(testo ?? "").replace(/[’‘`´]/g, "'");
  const trovati = new Map<number, Segno>();
  const metti = (i: number, frase: string, genere: Genere | null) => {
    if (genere && !trovati.has(i)) trovati.set(i, { i, frase: frase.replace(/\s+/g, " ").trim(), genere });
  };
  // Prima le frasi più precise: dove un mestiere o un nome hanno già deciso, la regola della vocale non parla.
  for (const m of t.matchAll(MESTIERE)) metti(m.index!, m[0], DI_MESTIERE.get(m[1].toLowerCase().replace(/\s+/g, " ")) ?? null);
  for (const [re, genere] of PERSONE) for (const m of t.matchAll(re)) metti(m.index!, m[0], genere);
  for (const m of t.matchAll(NOME)) metti(m.index!, m[0], DI_NOME.get(m[1].toLowerCase()) ?? null);
  for (const m of t.matchAll(PERSONA_SENZA_FORME)) metti(m.index!, m[0], DI_ARTICOLO.get((m[1] ?? m[2] ?? m[3]).toLowerCase()) ?? null);
  for (const m of t.matchAll(ESSERE)) metti(m.index!, m[0], dallaParola(m[1] ?? m[2]));
  return [...trovati.values()].sort((a, b) => a.i - b.i);
}

const cita = (s: Segno[]) => s.slice(0, 2).map((x) => `«${x.frase}»`).join(", ");
const unUnaDi = (g: Genere) => (g === "uomo" ? "un uomo" : "una donna");

/** Chi parla nel copy. null se il copy non lo dice, o se dice tutte e due le cose: le prove le elencano. */
export function genereDelCopione(testo: string): LetturaGenere {
  const tutti = segni(testo);
  const generi = new Set(tutti.map((s) => s.genere));
  return { genere: generi.size === 1 ? tutti[0].genere : null, prove: tutti.map((s) => `«${s.frase}» → ${s.genere}`) };
}

/** «Uomo» / «Donna», come le opzioni del controllo «Chi parla». */
export const etichettaGenere = (g: Genere) => (g === "uomo" ? "Uomo" : "Donna");

/** La scelta del controllo letta come genere: «Uomo» → uomo. Qualsiasi altra cosa → null. */
export function genereDaScelta(scelta: unknown): Genere | null {
  const v = typeof scelta === "string" ? scelta.trim().toLowerCase() : "";
  return v === "uomo" || v === "donna" ? v : null;
}

/** La riga sotto «Chi parla»: da dove viene la scelta proposta, o che il copy non lo dice. */
export function notaGenere(testo: string): string {
  const tutti = segni(testo);
  const generi = new Set(tutti.map((s) => s.genere));
  if (generi.size === 1) return `Dal copy: parla ${unUnaDi(tutti[0].genere)} (${cita(tutti)}).`;
  if (generi.size === 2) return "Dal copy: parla sia un uomo sia una donna.";
  return "Il copy non dice se parla un uomo o una donna: scegli tu.";
}

/**
 * L'avviso quando copy e scelta non tornano. null se tornano, se il copy non
 * dice niente o se non c'è ancora una scelta. Un copy che dice tutte e due
 * le cose si segnala sempre: è il copy da sistemare, qualunque sia la scelta.
 */
export function controllaGenere(testo: string, scelto: unknown): string | null {
  const tutti = segni(testo);
  const uomo = tutti.filter((s) => s.genere === "uomo");
  const donna = tutti.filter((s) => s.genere === "donna");
  if (uomo.length && donna.length) {
    return `Nel copy chi parla è sia un uomo (${cita(uomo)}) sia una donna (${cita(donna)}). Sistema il copy, poi scegli chi parla.`;
  }
  const g = genereDaScelta(scelto);
  if (!g) return null;
  const contro = g === "uomo" ? donna : uomo;
  if (!contro.length) return null;
  const giusto: Genere = g === "uomo" ? "donna" : "uomo";
  return `Hai scelto «${etichettaGenere(g)}», ma nel copy parla ${unUnaDi(giusto)}: ${cita(contro)}. Scegli «${etichettaGenere(giusto)}», oppure cambia il copy.`;
}
