/**
 * Le prove dello studio delle ads dei concorrenti.
 *
 * `npx tsx scripts/prova-studio-concorrenti.ts`. Nessun database.
 *
 * Il caso vero da cui nasce: le ads americane dei bite su misura (indiretti)
 * e dei bite da bollire (diretti), trascritte e lette insieme, per capire
 * quali argomenti portare in Italia e quali no.
 */

import {
  normalizzaLetturaVideo, chiaveAngolo, eItaliano, testoPerRiadatta, mercatoNorm,
  dossier, testoDossier, REGOLE_TRASFERIMENTO, type RigaStudio,
} from "../lib/studio/studio-concorrenti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

sezione("LA LETTURA DI UN'AD SI RIPULISCE");
const l = normalizzaLetturaVideo({
  angolo: "Qualità da dentista, senza il dentista.", consapevolezza: "soluzione",
  gancio: "  Il mio dentista voleva 600 dollari  ", gancio_originale: "My dentist wanted $600",
  obiezioni: ["è scomodo?", "È scomodo?", "", "costa troppo"],
  beat: [{ parte: "gancio", cosa: "il preventivo del dentista" }, { parte: "", cosa: "senza parte" }],
  prove: ["4.8 stelle", "4.8 stelle"],
});
prova("angolo minuscolo, senza punteggiatura, al massimo cinque parole", l.angolo === "qualità da dentista senza il");
prova("consapevolezza del catalogo passa", l.consapevolezza === "soluzione");
prova("consapevolezza inventata diventa null", normalizzaLetturaVideo({ consapevolezza: "curioso" }).consapevolezza === null);
prova("spazi tolti dal gancio", l.gancio === "Il mio dentista voleva 600 dollari");
prova("obiezioni senza doppioni (maiuscole comprese) né vuote", l.obiezioni.join("|") === "è scomodo?|costa troppo");
prova("un beat senza parte si scarta", l.beat.length === 1);
prova("prove senza doppioni", l.prove.length === 1);
prova("input vuoto: niente errori, tutto null o vuoto", normalizzaLetturaVideo(null).angolo === null && normalizzaLetturaVideo(undefined).beat.length === 0);
prova("chiaveAngolo: «Prezzo vs dentista.» = «prezzo vs dentista»", chiaveAngolo("Prezzo vs dentista.") === chiaveAngolo("prezzo vs dentista"));

sezione("LA LINGUA");
prova("«eng» non è italiano: si traduce", !eItaliano("eng"));
prova("«ita» e «it» sono italiano", eItaliano("ita") && eItaliano("it") && eItaliano("it-IT"));
prova("senza codice si traduce (nel dubbio)", !eItaliano(null));
prova("a Riadatta va la traduzione, non l'inglese: il controllo di somiglianza confronta italiano con italiano",
  testoPerRiadatta({ trascrizione: "My dentist wanted 600", trascrizione_it: "Il mio dentista voleva 600", lingua_audio: "eng" }) === "Il mio dentista voleva 600");
prova("un'ad italiana passa com'è, col testo dell'inserzione in coda",
  testoPerRiadatta({ trascrizione: "Digrigni i denti?", trascrizione_it: null, lingua_audio: "ita", corpo: "Prova 60 notti" }) === "Digrigni i denti?\n\nProva 60 notti");
prova("senza traduzione, piuttosto l'originale che niente",
  testoPerRiadatta({ trascrizione: "Grinding?", trascrizione_it: null, lingua_audio: "eng" }) === "Grinding?");

sezione("IL MERCATO");
prova("«USA», «Stati Uniti», «america», «US» sono lo stesso mercato",
  ["USA", "Stati Uniti", "america", "US"].every((m) => mercatoNorm(m) === "USA"));
prova("«Italia» e «IT» sono lo stesso mercato", mercatoNorm("Italia") === "Italia" && mercatoNorm("IT") === "Italia");
prova("vuoto resta vuoto: non si indovina", mercatoNorm("") === null && mercatoNorm(null) === null);
prova("«Australia» non diventa «USA» per una lettera", mercatoNorm("australia") === "Australia");

sezione("IL DOSSIER — solo ads americane");
const r = (id: number, marca: string, relazione: string, angolo: string | null, extra: Partial<RigaStudio> = {}): RigaStudio => ({
  ad_id: id, marca, relazione, mercato: "USA", angolo, gancio: null, consapevolezza: null, meccanismo: null,
  promessa: null, obiezioni: [], giorni: 0, attiva: true, ...extra,
});
const usa: RigaStudio[] = [
  r(1, "Remi", "indiretto", "qualità da dentista", { giorni: 90, gancio: "Il dentista voleva 600 $", obiezioni: ["costa troppo"], meccanismo: "impronta a casa" }),
  r(2, "Remi", "indiretto", "qualità da dentista", { giorni: 30, gancio: "Stessa protezione, un quinto del prezzo", obiezioni: ["Costa troppo!"] }),
  r(3, "SmileGuard", "diretto", "prezzo", { giorni: 50, gancio: "Il bite che costa meno di una cena", obiezioni: ["è scomodo"] }),
  r(4, "SmileGuard", "diretto", "mal di testa al risveglio", { giorni: 20 }),
  r(5, "Remi", "indiretto", "mal di testa al risveglio", { giorni: 10 }),
  r(6, "Remi", "indiretto", null),
];
const d = dossier(usa);
prova("conta solo le ads lette", d.ads === 5);
prova("per relazione: 2 dirette, 3 indirette", d.per_relazione.diretto === 2 && d.per_relazione.indiretto === 3);
prova("il varco solido viene prima di tutto", d.angoli[0].angolo === "qualità da dentista" && d.angoli[0].arena.tipo === "varco" && d.angoli[0].arena.solido);
prova("l'angolo usato da diretti e indiretti è una verità di categoria",
  d.angoli.find((a) => a.angolo === "mal di testa al risveglio")?.arena.tipo === "categoria");
prova("lo scontro frontale sta prima della verità di categoria",
  d.angoli.findIndex((a) => a.angolo === "prezzo") < d.angoli.findIndex((a) => a.angolo === "mal di testa al risveglio"));
prova("i ganci arrivano dalle ads più longeve per prime",
  d.angoli[0].ganci[0] === "Il dentista voleva 600 $");
prova("le obiezioni si contano per significato: «costa troppo» e «Costa troppo!» sono una", d.obiezioni[0].ads === 2);
prova("senza ads italiane «solo all'estero» non si dichiara mai", d.angoli.every((a) => !a.solo_estero));
prova("…e lo si dice in un avviso", d.avvisi.some((a) => a.includes("Nessuna ad di un concorrente italiano")));
prova("un'ad caricata e non letta è dichiarata, non nascosta", d.avvisi.some((a) => a.includes("1 ad caricata non è ancora letta")));
prova("con 5 ads lette lo stadio del mercato non si decide (sotto 6)",
  d.sofisticazione[0].mercato === "USA" && d.sofisticazione[0].lettura.stadio === null);

sezione("IL DOSSIER — con un concorrente italiano letto");
const conIt = dossier([...usa, r(7, "Dr. Brux", "diretto", "prezzo", { mercato: "Italia", giorni: 40 })]);
prova("ora «solo all'estero» si può dire: il varco americano non c'è fra gli italiani",
  conIt.angoli.find((a) => a.angolo === "qualità da dentista")?.solo_estero === true);
prova("un angolo che c'è anche in Italia non è «solo estero»",
  conIt.angoli.find((a) => a.angolo === "prezzo")?.solo_estero === false);
prova("i mercati si contano separati", conIt.per_mercato.find((m) => m.mercato === "Italia")?.ads === 1);

sezione("LA DURATA");
const senzaData = dossier([r(1, "Remi", "indiretto", "x", { giorni: 0 })]);
prova("un'ad senza durata chiede la data «in onda dal»", senzaData.avvisi.some((a) => a.includes("in onda dal")));

sezione("IL TESTO PER CHI SCRIVE");
const t = testoDossier(conIt);
prova("porta gli angoli col loro posto nell'arena", t.includes("«qualità da dentista» — Varco"));
prova("dichiara «solo all'estero»", t.includes("SOLO ALL'ESTERO"));
prova("porta i ganci veri", t.includes("Il dentista voleva 600 $"));
prova("e le regole del trasferimento: i loro numeri non attraversano", t.includes("NON attraversano mai") && REGOLE_TRASFERIMENTO.includes("DIRETTO"));
prova("sta dentro il tetto", testoDossier(conIt, 400).length <= 400);
prova("senza ads lette non c'è testo", testoDossier(dossier([])) === "");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
