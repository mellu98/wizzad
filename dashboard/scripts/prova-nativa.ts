/**
 * Prove dell'ad nativa lunga (`lib/studio/nativa.ts`).
 *
 * `npx tsx scripts/prova-nativa.ts`. Nessun database, nessuna rete.
 *
 * I frammenti di copy usati come materiale sono l'esempio svolto del metodo di
 * partenza — l'ad del lenzuolo grounding, che nel documento arriva già finita.
 * Provare i controlli su un'ad vera è l'unico modo per accorgersi dei falsi
 * positivi: un controllo che segnala «3.20» come due frasi o «sei stanca» come
 * un numero a lettere passerebbe qualunque prova costruita a tavolino.
 */
import {
  righe, frasi, parole, numeriALettere,
  controllaHook, controllaCorpo, primeTreRighe, pubblicabile,
  controllaTitolo, desideriGemelli, formaVoglio,
  variabiliMobili, pianoLancio, spesaPerLeggere, rischioDiSbagliare,
  giorniPerLeggere, budgetPerLeggereIn, passoBudget,
  PRIMA_RIGA_MAX, PAROLE_MIN, PAROLE_MAX, BLOCCO_MAX, TITOLO_META_MAX,
  AD_SET, AD_PER_SET, PASSO, GIORNI_ACCETTABILI,
  type Assetto, type Desiderio, type Soglie,
} from "../lib/studio/nativa";

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.005 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${n}`); }
  else { ko++; console.log(`  ✗ ${n}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);

/** Un rilievo che parla di questa regola c'è? */
const cita = (r: { regola: string }[], pezzo: string) =>
  r.some((x) => x.regola.toLowerCase().includes(pezzo.toLowerCase()));

// ── Materiale vero ────────────────────────────────────────────────────────

/** L'hook «pain callout» dell'esempio svolto, riga per riga come sta nel doc. */
const HOOK_VERO = [
  "I fall asleep in 10 minutes flat.",
  "It's 3:20am that gets me, eyes open, heart going, 4 years of it now.",
  "And for 8 months I thought I was making the whole thing up.",
  "Let me back up.",
].join("\n\n");

/** Un pezzo del corpo: serve a provare che su copy vero non escono falsi positivi. */
const CORPO_VERO = [
  "I'm 52.",
  "I've never had trouble getting to sleep in my life.",
  "10:30, lights off, gone.",
  "Which is why nobody ever took it seriously.",
  "Mine starts 4 hours in.",
  "Every night, around 3:20, then ping.",
  "Wide awake.",
  "I'd lie there doing sums.",
  "2 hours 40 till the alarm.",
  "If I drop off right now I can still get 2.",
  "You start negotiating with it.",
].join("\n\n");

titolo("le unità: righe, frasi, parole");
eq("le righe vuote non contano",       righe("a\n\n\nb").length, 2);
eq("una riga è una frase",             frasi("Wide awake.").length, 1);
eq("due frasi sulla stessa riga si vedono",
   frasi("Wide awake. I'd lie there.").length, 2);
// Il caso che rompe ogni splitter ingenuo, e in questo formato c'è sempre.
eq("un'ora non è due frasi",           frasi("Every night, around 3.20, then ping.").length, 1);
eq("un decimale non è due frasi",      frasi("1.2 volts down to about 0.01.").length, 1);
eq("una virgola decimale nemmeno",     frasi("Ha perso 3,5 chili.").length, 1);
// Una frase che finisce con una cifra è comunque una frase finita.
eq("una frase che finisce con un numero si chiude",
   frasi("I can still get 2. You start negotiating.").length, 2);
eq("i puntini sono un delimitatore solo", frasi("Poi... niente.").length, 2);
eq("una riga vuota non ha frasi",      frasi("   ").length, 0);
eq("le parole si contano",             parole("  una   due  "), 2);
eq("vuoto vale zero",                  parole("   "), 0);

titolo("i numeri a lettere, e i falsi positivi che non deve produrre");
eq("«ventiquattro» non è nell'elenco (non serve: si segnala «venti»)",
   numeriALettere("ventiquattro ore").length, 0);
eq("«tre settimane» si segnala",       numeriALettere("tre settimane")[0].parola, "tre");
eq("«three weeks» pure",               numeriALettere("three weeks")[0].parola, "three");
// I tre casi per cui l'elenco è volutamente incompleto.
eq("«sei stanca» non è un numero",     numeriALettere("sei stanca da mesi").length, 0);
eq("«un» articolo non è un numero",    numeriALettere("un giorno qualsiasi").length, 0);
eq("«the one that» non è un numero",   numeriALettere("the one that worked").length, 0);
eq("dentro una parola non conta",      numeriALettere("trenino").length, 0);

titolo("l'hook vero passa");
const rh = controllaHook(HOOK_VERO, { marca: "Terra", prodotto: "grounding sheet" });
eq("nessun rilievo",   rh.length, 0);
eq("ed è pubblicabile", pubblicabile(rh), true);

titolo("l'hook: cosa non passa");
eq("un punto interrogativo ferma",
   controllaHook("Dormi male da anni?").some((r) => r.gravita === "ferma"), true);
eq("e lo dice",
   cita(controllaHook("Dormi male da anni?"), "interrogativo"), true);
eq("un trattino lungo ferma",
   cita(controllaHook("Mi sveglio alle 3 — ogni notte."), "trattino"), true);
eq("la marca nell'hook ferma",
   cita(controllaHook("Ho provato Terra e non ci credevo.", { marca: "Terra" }), "Terra"), true);
eq("il prodotto nell'hook ferma",
   cita(controllaHook("Il lenzuolo non funzionava.", { prodotto: "lenzuolo" }), "lenzuolo"), true);
// La marca dentro un'altra parola non è la marca.
eq("«terracotta» non è «Terra»",
   controllaHook("Il pavimento in terracotta era gelido.", { marca: "Terra" }).length, 0);
eq("un numero a lettere a metà frase ferma",
   controllaHook("Sono andata avanti tre anni.").some((r) => r.gravita === "ferma"), true);
// La sola eccezione che il metodo concede: a inizio frase si accetta.
eq("a inizio frase avvisa e basta",
   controllaHook("Tre anni.").every((r) => r.gravita === "avvisa"), true);
eq(`una prima riga oltre ${PRIMA_RIGA_MAX} parole avvisa`,
   cita(controllaHook(Array.from({ length: 25 }, () => "parola").join(" ")), "primo respiro"), true);
eq("un hook vuoto ferma", controllaHook("   ")[0].gravita, "ferma");

titolo("il corpo vero non produce falsi positivi");
// Il corpo di prova è corto per costruzione, quindi la lunghezza si dichiara a
// parte: quello che conta qui è che nient'altro suoni.
const rc = controllaCorpo(CORPO_VERO, { paroleRiferimento: parole(CORPO_VERO) });
eq("nessun rilievo su copy vero", rc.length, 0);

titolo("il corpo: la lunghezza");
const finto = (n: number) => Array.from({ length: n }, (_, i) => `Riga numero ${i}.`).join("\n\n");
eq(`sotto ${PAROLE_MIN} parole si dice`,
   cita(controllaCorpo(finto(30)), "banda del formato"), true);
eq("un'ad lunga il giusto non lo dice",
   cita(controllaCorpo(finto(340)), "banda del formato"), false);
eq("un'ad ridicolmente corta ferma",
   controllaCorpo("Ciao.").some((r) => r.gravita === "ferma"), true);
// Con un'ad di riferimento che gira già, è la sua lunghezza a decidere.
eq("dentro lo scarto del riferimento non si dice niente",
   cita(controllaCorpo(finto(100), { paroleRiferimento: parole(finto(100)) }), "riferimento"), false);
eq("fuori dallo scarto sì",
   cita(controllaCorpo(finto(100), { paroleRiferimento: 1000 }), "riferimento"), true);
eq("il riferimento vince sulla banda",
   cita(controllaCorpo(finto(100), { paroleRiferimento: parole(finto(100)) }), "banda del formato"), false);

titolo("il corpo: un pensiero per riga, e i muri");
eq("due frasi su una riga fermano",
   controllaCorpo("Wide awake. I'd lie there.\n\n" + finto(340))
     .some((r) => r.gravita === "ferma" && r.regola.includes("frasi sulla stessa riga")), true);
eq(`un blocco di ${BLOCCO_MAX + 1} righe avvisa`,
   cita(controllaCorpo("a.\nb.\nc.\nd.\n\ne.\n\n" + finto(340)), "muro"), true);
eq(`${BLOCCO_MAX} righe di fila vanno bene`,
   cita(controllaCorpo("a.\nb.\nc.\n\nd.\n\n" + finto(340)), "muro"), false);
// Il caso che rendeva il controllo inutile: un testo scritto tutto con
// interruzioni singole non ha blocchi, ha una convenzione diversa.
eq("senza righe vuote il controllo dei muri non si applica",
   cita(controllaCorpo(Array.from({ length: 40 }, (_, i) => `Riga ${i}.`).join("\n")), "muro"), false);

titolo("il corpo: le regole di voce");
const base = "\n\n" + finto(340);
eq("il trattino lungo ferma",
   cita(controllaCorpo("Mi sono svegliata — di nuovo." + base), "trattino"), true);
eq("una percentuale avvisa",
   cita(controllaCorpo("Il 40% delle notti." + base), "durate"), true);
eq("due parole in maiuscolo avvisano",
   cita(controllaCorpo("Era DAVVERO tutto SBAGLIATO." + base), "enfasi"), true);
eq("una sola parola in maiuscolo va bene",
   cita(controllaCorpo("Era DAVVERO tutto sbagliato." + base), "enfasi"), false);
eq("un disclaimer ferma",
   controllaCorpo("Certo, potrebbe non funzionare per tutti." + base)
     .some((r) => r.gravita === "ferma" && r.regola.includes("disclaimer")), true);

titolo("il corpo: la chiusura");
// «solo oggi» dentro la storia è una frase; in fondo è una CTA.
eq("una CTA dura in chiusura avvisa",
   cita(controllaCorpo(finto(340) + "\n\nCompra adesso dal link."), "verificare"), true);
eq("la stessa parola all'inizio non si tocca",
   cita(controllaCorpo("Compra e basta, mi sono detta." + base), "verificare"), false);
eq("il prezzo in chiusura avvisa",
   cita(controllaCorpo(finto(340) + "\n\nCosta 129 €."), "prezzo sta sulla pagina"), true);

titolo("le prime tre righe: l'unica parte che quasi tutti leggono");
eq("sono tre",              primeTreRighe(HOOK_VERO).length, 3);
eq("la prima è la prima",   primeTreRighe(HOOK_VERO)[0], "I fall asleep in 10 minutes flat.");
eq("un testo di due righe ne dà due", primeTreRighe("a\n\nb").length, 2);

titolo("i titoli: le due versioni dell'esempio svolto");
const t1 = controllaTitolo({
  pieno: "Read This If You Fall Asleep Fine But Wake At 3",
  meta: "asleep fine, awake at 3am",
});
eq("undici parole nella versione advertorial", t1.parole, 11);
eq("venticinque caratteri nel campo Meta",     t1.caratteri, 25);
eq("nessun rilievo",                           t1.rilievi.length, 0);

titolo("i titoli: cosa non passa");
eq(`sopra ${TITOLO_META_MAX} caratteri ferma`,
   controllaTitolo({ pieno: "Read This If You Wake At 3am And Cannot Get Back", meta: "leggi questo se ti svegli alle 3 di notte e non riesci a riaddormentarti" })
     .rilievi.some((r) => r.gravita === "ferma" && r.regola.includes("caratteri")), true);
eq("il punto esclamativo ferma",
   controllaTitolo({ pieno: "Read This If You Wake At 3am Every Night!", meta: "sveglia alle 3" })
     .rilievi.some((r) => r.regola.includes("esclamativo")), true);
eq("il prezzo nel titolo ferma",
   controllaTitolo({ pieno: "Il lenzuolo che costa 129 € e si misura davvero bene", meta: "129 euro" })
     .rilievi.some((r) => r.regola.includes("Prezzo")), true);
eq("un titolo advertorial troppo corto avvisa",
   controllaTitolo({ pieno: "Sveglia alle 3", meta: "sveglia alle 3" })
     .rilievi.some((r) => r.gravita === "avvisa" && r.regola.includes("advertorial")), true);
eq("un campo Meta mancante ferma",
   controllaTitolo({ pieno: "Read This If You Fall Asleep Fine But Wake At 3", meta: "" })
     .rilievi.some((r) => r.gravita === "ferma"), true);

titolo("i desideri: la metà del test che si può contare");
const desideri: Desiderio[] = [
  { n: 1, testo: "Voglio tornare a sentirmi me stessa" },
  { n: 2, testo: "Voglio smettere di avere male la notte" },
  { n: 3, testo: "Voglio smettere di buttare soldi in cose che smettono di funzionare" },
];
eq("tre desideri distinti non si accoppiano", desideriGemelli(desideri).length, 0);
eq("lo stesso desiderio riscritto si accoppia",
   desideriGemelli([...desideri, { n: 4, testo: "Voglio tornare a sentirmi me stessa di nuovo" }]), [[1, 4]]);
// La metà che questo controllo NON prende, e che è dichiarata nel codice.
eq("due desideri semanticamente gemelli NON vengono presi da qui",
   desideriGemelli([
     { n: 1, testo: "Voglio dormire meglio" },
     { n: 2, testo: "Voglio più energia" },
   ]).length, 0);
eq("un «voglio» è un desiderio",       formaVoglio("Voglio tornare a dormire"), true);
eq("«I want» pure",                    formaVoglio("I want to feel like myself again"), true);
eq("un beneficio del prodotto no",     formaVoglio("Dormire otto ore filate"), false);

titolo("il lancio: cosa deve restare fermo");
const set = (desiderio: string): Assetto => ({
  desiderio, offerta: "129 € + tester", landing: "/lenzuolo", immagini: "lotto-A", pagina: "/prodotti/terra",
});
const treSet = [set("me stessa"), set("male la notte"), set("soldi buttati")];
eq("tre ad set identici tranne il desiderio", variabiliMobili(treSet), []);
eq("un'offerta diversa si vede",
   variabiliMobili([...treSet.slice(0, 2), { ...set("soldi buttati"), offerta: "99 €" }]), ["l'offerta"]);
eq("due cose diverse si vedono tutte e due",
   variabiliMobili([...treSet.slice(0, 2), { ...set("x"), offerta: "99 €", landing: "/altra" }]),
   ["l'offerta", "la landing"]);
eq("con un ad set solo non c'è confronto", variabiliMobili([set("x")]), []);

titolo("il piano del lancio");
// CPA target 30 €, kill multiple 2: 60 € per ad set prima che «zero ordini»
// significhi qualcosa, cioè 180 € in tutto.
const s: Soglie = { cpaTarget: 30, killMultiple: 2 };
eq("la spesa per leggere è k × CPA target", spesaPerLeggere(s), 60);
eq("e il rischio è e^(−k)",                 rischioDiSbagliare(s), Math.exp(-2));
eq("cioè circa il 13,5%",                   Math.round(rischioDiSbagliare(s)! * 1000) / 10, 13.5);
eq("con 60 € al giorno servono 3 giorni",   giorniPerLeggere(60, s), 3);
eq("con 180 € al giorno ne basta 1",        giorniPerLeggere(180, s), 1);
eq("per leggerlo in 3 giorni servono 60 € al giorno", budgetPerLeggereIn(3, s), 60);
eq("un k più alto rende il lancio più prudente da solo",
   spesaPerLeggere({ cpaTarget: 30, killMultiple: 3 })! > spesaPerLeggere(s)!, true);
eq("senza CPA target non si inventa un numero", spesaPerLeggere({ cpaTarget: 0, killMultiple: 2 }), null);
eq("e nemmeno un numero di giorni",             giorniPerLeggere(100, { cpaTarget: 0, killMultiple: 2 }), null);

const p = pianoLancio(treSet, s, 180, desideri);
eq("tre ad set",                     p.adSet, AD_SET);
eq(`${AD_SET * AD_PER_SET} ad`,      p.ads, 9);
eq("venticinque coppie hook×titolo", p.combinazioni, 25);
eq("un giorno per leggere",          p.giorniPerLeggere, 1);
// L'unico avviso che resta su un lancio sano è quello sul CBO, che vale sempre.
eq("su un lancio sano resta solo l'avviso sul CBO", p.avvisi.length, 1);
eq("e parla del CBO",                p.avvisi[0].includes("CBO"), true);

titolo("il piano: quello che non lascia passare");
const av = (x: { avvisi: string[] }, pezzo: string) => x.avvisi.some((a) => a.includes(pezzo));
eq("due ad set invece di tre",
   av(pianoLancio(treSet.slice(0, 2), s, 180), "invece di 3"), true);
eq("un'offerta che si muove col desiderio",
   av(pianoLancio([...treSet.slice(0, 2), { ...set("x"), offerta: "99 €" }], s, 180), "potrebbe aver perso"), true);
eq("lo stesso desiderio su due ad set",
   av(pianoLancio([set("me stessa"), set("me stessa"), set("altro")], s, 180), "stesso desiderio"), true);
eq("un desiderio vuoto",
   av(pianoLancio([set(""), set("a"), set("b")], s, 180), "non può restare vuota"), true);
eq("un desiderio non scritto come «voglio»",
   av(pianoLancio(treSet, s, 180, [{ n: 1, testo: "Dormire meglio" }]), "con le sue parole"), true);
eq(`un test più lungo di ${GIORNI_ACCETTABILI} giorni lo dice`,
   av(pianoLancio(treSet, s, 20, []), "prima che"), true);
eq("e dice quanto servirebbe al giorno",
   av(pianoLancio(treSet, s, 20, []), "€ al giorno"), true);
eq("senza CPA target lo dichiara invece di stimare",
   av(pianoLancio(treSet, { cpaTarget: 0, killMultiple: 2 }, 180), "v_cpa_target"), true);

titolo("il passo del budget viene dal verdetto, non da qui");
eq("si scala del 20%",     passoBudget("scala"), PASSO);
eq("si scende del 20%",    passoBudget("modifica"), -PASSO);
eq("staccare è -100%",     passoBudget("stacca"), -1);
eq("«tieni» non muove",    passoBudget("tieni"), 0);
eq("«attesa» nemmeno",     passoBudget("attesa"), 0);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
