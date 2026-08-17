// Le prove dell'allineamento delle varianti.
//
// Si esegue a mano: `npx tsx scripts/prova-variante.ts` dalla cartella
// dashboard. Non c'è un runner nel repo, e questo file non ne ha bisogno —
// esce con codice 1 se qualcosa non torna, che è tutto quello che serve a una
// funzione pura.
//
// Vale la pena averlo scritto perché da `allinea()` dipende quali clip vengono
// riusate e quali rigenerate, cioè quanto costa una variante. Due delle regole
// qui sotto sono nate da un errore vero, scoperto provando la funzione sul
// copione di un'ad esistente e non ragionandoci:
//
//   1. «uguale» significa battuta IDENTICA, non simile all'88%: riusare una
//      clip significa riusare il suo audio, e una parola cambiata fa dire alla
//      clip una cosa e al copione un'altra;
//   2. una scena vecchia e una nuova adiacenti sono una SOSTITUZIONE: senza
//      quella lettura, cambiare l'apertura produceva una variante con due
//      aperture — la vecchia tenuta e la nuova aggiunta sopra.

import { allinea, battute, somiglianza, stima, stessaBattuta } from "../lib/studio/variante";

let ko = 0;
const ok = (c: boolean, m: string) => { if (!c) { ko++; console.log("KO:", m); } };

// Il caso vero: cambia SOLO l'apertura, il resto è identico.
const vecchio = [
  "Se russi da anni, non è colpa tua.",
  "Il problema è la via aerea che vibra ogni notte.",
  "Il bite la tiene aperta mentre dormi.",
  "Migliaia di persone dormono già così.",
  "Paghi alla consegna, provalo stanotte.",
];
const nuovo = [
  "Tua moglie dorme in un'altra stanza da due anni?",
  "Il problema è la via aerea che vibra ogni notte.",
  "Il bite la tiene aperta mentre dormi.",
  "Migliaia di persone dormono già così.",
  "Paghi alla consegna, provalo stanotte.",
];
const a = allinea(vecchio, nuovo);
ok(a.uguali === 4, `apertura cambiata: uguali=${a.uguali}, atteso 4`);
ok(a.cambiate + a.aggiunte === 1, `una sola nuova, invece ${a.cambiate} cambiate + ${a.aggiunte} aggiunte`);
ok(a.passi.length === (a.cambiate === 1 ? 5 : 6), "lunghezza coerente");

// Una scena INSERITA in testa non deve far risultare cambiate tutte le altre:
// è il caso in cui il confronto posizionale sbaglierebbe l'ad intera.
const conInserimento = ["NUOVA riga che prima non c'era proprio, tutta diversa.", ...vecchio];
const b = allinea(vecchio, conInserimento);
ok(b.uguali === 5, `inserimento in testa: uguali=${b.uguali}, atteso 5`);
ok(b.aggiunte === 1, `inserimento: aggiunte=${b.aggiunte}, atteso 1`);
ok(b.fuori === 0, "nessuna scena persa per un inserimento");

// Una riga riformulata sullo stesso concetto resta nello STESSO slot, e da
// quando esistono tre bande finisce nel RITOCCO: somiglianza 0,875, cioè la
// stessa inquadratura con qualche parola in più.
//
// Prima questa asserzione diceva `cambiata`, e non era un errore: con due sole
// bande la scelta era fra riusare l'audio sbagliato e rifare tutto, e rifare
// tutto era l'unica risposta onesta. La regola che l'ha motivata resta intatta —
// «uguale» significa ancora battuta identica parola per parola, perché riusare
// una clip significa riusare il suo audio. Il ritocco non riusa l'audio: lo
// RIFÀ col lip-sync, e riusa soltanto il fotogramma. È il caso che prima non
// aveva un nome.
const c = allinea(["Il bite la tiene aperta mentre dormi."], ["Il bite tiene aperta la via aerea mentre dormi."]);
ok(c.passi.length === 1 && c.passi[0].tipo === "ritocco", `riformulazione: ${c.passi[0]?.tipo}`);
ok(c.uguali === 0 && c.ritocchi === 1, `la riformulazione non è «uguale»: uguali=${c.uguali}`);

// Due righe senza coppia nello STESSO punto sono una sostituzione, non una
// cancellazione più un'aggiunta: è il caso del hook riscritto da zero, e senza
// questa lettura la variante nascerebbe con due aperture.
const d = allinea(["Paghi alla consegna, provalo stanotte."], ["I parassiti costruiscono pareti nel tuo intestino."]);
ok(d.cambiate === 1, `hook riscritto: cambiate=${d.cambiate}, atteso 1`);
ok(d.fuori === 0 && d.aggiunte === 0, `sostituzione: fuori=${d.fuori} aggiunte=${d.aggiunte}`);

// Ma NON adiacenti restano separate: una scena tolta a metà e una aggiunta in
// fondo sono due cose diverse, e accorparle sposterebbe una clip di posto.
const g = allinea(
  ["Uno uno uno uno.", "Due due due due.", "Tre tre tre tre."],
  ["Uno uno uno uno.", "Tre tre tre tre.", "Quattro quattro quattro quattro."],
);
ok(g.uguali === 2, `non adiacenti: uguali=${g.uguali}, atteso 2`);
ok(g.fuori === 1 && g.aggiunte === 1, `non adiacenti: fuori=${g.fuori} aggiunte=${g.aggiunte}`);
ok(g.cambiate === 0, "una scena tolta a metà non si accorpa con una aggiunta in fondo");

// Una scena tolta dal copy nuovo esce come «fuori», non come cambiata.
const e = allinea(vecchio, vecchio.filter((_, i) => i !== 2));
ok(e.fuori === 1 && e.uguali === 4, `taglio: fuori=${e.fuori} uguali=${e.uguali}`);

// Copy vuoto: tutto fuori, niente accoppiato.
const f = allinea(vecchio, []);
ok(f.fuori === 5 && f.uguali === 0, "copy vuoto");
ok(allinea([], nuovo).aggiunte === 5, "progetto senza scene: tutto aggiunto");

// La pulizia dell'incollato: numerazione, etichette e virgolette via.
const bt = battute(`1. "Prima riga."\n\nSCENA 2 — Seconda riga.\n- Terza riga.\nHOOK: Quarta riga.\n\n`);
ok(bt.length === 4, `battute: ${bt.length} invece di 4 → ${JSON.stringify(bt)}`);
ok(bt[0] === "Prima riga." && bt[1] === "Seconda riga." && bt[3] === "Quarta riga.", `pulizia: ${JSON.stringify(bt)}`);
// Due copie identiche con numerazione diversa devono risultare identiche.
ok(somiglianza(battute("1. Ciao mondo")[0], battute("- Ciao mondo")[0]) === 1, "la formattazione non conta");
ok(stessaBattuta("Ciao, mondo!", "ciao mondo"), "punteggiatura e maiuscole non si sentono");
ok(stessaBattuta("Perché è così", "Perche e cosi"), "gli accenti non cambiano il parlato");
// Una parola in più È una battuta diversa: la clip riusata direbbe altro.
ok(!stessaBattuta("il bite la tiene aperta", "il bite tiene aperta la via aerea"),
   "una battuta riformulata non è la stessa battuta");

// La stima: quattro clip riusate non si ripagano.
const media = [1, 2, 3, 4, 5].map((idx) => ({ idx, conFrame: true, conClip: true }));
const s = stima(a.passi, media, 0.05, 0.5, false);
ok(s.clipRiusate === 4 && s.clipDaFare === 1, `stima: riusate=${s.clipRiusate} daFare=${s.clipDaFare}`);
ok(Math.abs(s.risparmio - (4 * 0.5 + 4 * 0.05)) < 1e-9, `risparmio=${s.risparmio}`);
ok(Math.abs(s.costo - 0.55) < 1e-9, `costo=${s.costo}`);
// Tagliando le scene fuori, non si riusa il loro materiale.
const s2 = stima(e.passi, media, 0.05, 0.5, true);
ok(s2.clipRiusate === 4, `taglio: riusate=${s2.clipRiusate}`);
const s3 = stima(e.passi, media, 0.05, 0.5, false);
ok(s3.clipRiusate === 5, `tenendo: riusate=${s3.clipRiusate}`);
// Una scena senza clip non può essere riusata: va nel da fare.
const s4 = stima(a.passi, media.map((m) => ({ ...m, conClip: false })), 0.05, 0.5, false);
ok(s4.clipRiusate === 0 && s4.clipDaFare === 5, `senza clip: ${s4.clipRiusate}/${s4.clipDaFare}`);

console.log(`allineamento sul caso reale: ${a.uguali} uguali, ${a.cambiate} cambiate, ${a.aggiunte} aggiunte, ${a.fuori} fuori`);

// ── Il caso vero: il copione di un'ad esistente, 18 scene ─────────────────


// Il copione VERO del progetto 9 (18 scene, tutte con clip e frame).
const reale = ["Questo ristorante perde 20 clienti al giorno. E il proprietario non se ne accorge.","Il proprietario si chiama Marco. Si mangia davvero bene, il locale è curato.","Ma su Google maps ha 3,7 stelle. e ogni giorno succede sempre la stessa cosa...","Una coppia cerca su internet. Apre Google Maps, legge 3,7 stelle e decide di andare da un'altra parte, dove la media delle recensioni è più alta.","Ieri anche un gruppo di 6 amici, che voleva passare una bella serata, vede il punteggio delle recensioni, sempre 3,7 stelle. E sceglie di andare da un'altra parte.","meno 80 euro Una famiglia. meno 250 euro Un gruppo di sei. Ogni giorno decine di clienti guardano la tua scheda google e decidono di andare altrove.","Se vedi sempre meno clienti nel tuo locale, sta succedendo proprio questo da anni oramai.","Hai perso centinaia se non migliaia di clienti per una stupida stellina su google maps.","Nessuno di loro è mai entrato. Locale sempre più vuoto. Incassi in discesa. I clienti hanno deciso in tre secondi, guardando lo schermo e vedono su google maps 3,7 stelle.","Questo invece è Luca. Stesso quartiere, stesso tipo di locale. ","Luca ha fatto una cosa sola: ha fatto rimuovere dalla sua scheda le recensioni illecite. False. Di gente che non ha mai mangiato da lui. Lasciate da un concorrente sleale.","Magari Vecchie di anni. Il suo punteggio era come quello di Marco, 3,7 stelle con 120 recensioni.","Ora il suo punteggio è di 4,7 stelle.","Sono state eliminate quelle vecchie di anni. Lasciate da clienti finti che ha fatto scrivere il concorrente.","Perché dal 7 aprile la legge dice chiaramente che quelle recensioni lì non possono restare online.","Adesso chi cerca dove mangiare in zona trova Luca. Legge 4,7 stelle. Prenota senza pensarci due volte.","Il cliente che prima ti scartava a priori, ora entra, spende e Luca incassa. Il locale è sempre più pieno, Luca non perde più clienti per una stupida stellina su google maps.",'Noi facciamo esattamente questo. Analizziamo la tua scheda Google, individuiamo le recensioni che violano le regole di Google e la nuova normativa, e le facciamo rimuovere. Zero anticipo. Paghi solo le recensioni che spariscono davvero. Se restano online, non ci devi niente. Scrivici "GOOGLE" in DM: entro 24 ore ti diciamo quante recensioni possiamo togliere dalla tua scheda.'];

// La variante come la farebbe il CEO: cambia SOLO l'apertura, incollando il
// copione col resto identico e con la numerazione che si porta dietro.
const copyIncollato = [
  "1. Hai 3,7 stelle su Google? Ecco quanto ti costa ogni sera.",
  "2. Il proprietario si chiama Marco. Si mangia davvero bene, il locale è curato.",
  ...reale.slice(2).map((r, i) => `${i + 3}. ${r}`),
].join("\n");

const nuove = battute(copyIncollato);
const ar = allinea(reale, nuove);
const mediaReale = reale.map((_, i) => ({ idx: i + 1, conFrame: true, conClip: true }));
const sr = stima(ar.passi, mediaReale, 0.05, 0.5, false);

console.log(`copione vero: ${reale.length} scene → ${nuove.length}`);
console.log(`uguali ${ar.uguali} · cambiate ${ar.cambiate} · aggiunte ${ar.aggiunte} · fuori ${ar.fuori}`);
console.log(`riusa ${sr.clipRiusate} clip e ${sr.frameRiusati} immagini = ${sr.risparmio.toFixed(2)} € non rispesi`);
console.log(`da rifare ${sr.clipDaFare} clip e ${sr.frameDaFare} immagini = ${sr.costo.toFixed(2)} €`);
// La stampa del piano serve a leggerlo con gli occhi quando cambia qualcosa.
for (const p of ar.passi) {
  const t = p.tipo === "fuori" ? p.originale.testo : p.nuovo.testo;
  console.log(` ${p.tipo === "uguale" ? "=" : p.tipo === "cambiata" ? "≠" : p.tipo === "aggiunta" ? "+" : "·"} ${t.slice(0, 62)}`);
}
ok(ar.uguali === 17, `copione vero: uguali=${ar.uguali}, atteso 17`);
ok(ar.cambiate === 1 && ar.aggiunte === 0 && ar.fuori === 0, "copione vero: una sola scena da rifare");
ok(sr.clipRiusate === 17 && sr.clipDaFare === 1, `copione vero: riusate=${sr.clipRiusate} daFare=${sr.clipDaFare}`);

// ── Il secondo caso vero: l'ad riscritta per un ALTRO PUBBLICO ─────────────
//
// È il caso che ha fatto nascere la terza banda, e va tenuto sotto prova perché
// è quello che il CEO fa davvero: non «cambio l'apertura», ma «riscrivo l'ad per
// un altro pubblico tenendo la struttura». Copione reale del progetto 3 (28
// scene, un dropshipper) contro quello del progetto 11 (lo stesso schema per un
// freelance con partita IVA).
//
// Con due bande il verdetto era 5 uguali e 23 cambiate: corretto e inutile,
// perché fra quelle 23 ce n'erano sei in cui cambiava solo il nome del
// personaggio. Il numero da guardare è il riuso complessivo: 5 su 28 (18%) non
// vale la pena di premere il bottone, 11 su 28 (39%) sì.
const p3 = ["Questo è un pelato. E ha un negozio online.","sono 3 anni che prova a fare ecommerce","Come tutte le sere, il pelato sta cercando il prodotto vincente del mese su AliExpress.","Il pelato scrolla, apre schede, chiude schede. E ha già cambiato tre prodotti quest'anno. Il pelato sta ancora cercando.","Il pelato ha lanciato 3 store quest'anno con 0 risultati seguendo il corso da 1000 ore del guru di turno.","Il pelato è rimasto con migliaia di euro spesi in pubblicità e quasi nessuna vendita.","Il pelato crede che l'ecommerce non funzioni e sta per mollare tutto, è esausto.","Luca invece è al bar, una bella colazione, caffè, ha il telefono appoggiato sul tavolo. Questo è Luca","Luca ha un vero brand ecommerce. Luca non ha nessun pensiero per la testa.","Luca guarda il telefono due secondi, lo gira a faccia in giù, riprende il caffè.","Stamattina i clienti del brand di Luca hanno ricomprato. Da soli. Luca non ha fatto niente.","Pelato al pc. Luca che esce dal bar.","Il pelato vende un prodotto che ha trovato. Luca vende un prodotto che ha costruito. il pelato compete sul prezzo.","Luca ha margini oltre il quaranta per cento.","Il prodotto del pelato si satura in due settimane e deve ricominciare da capo.","I clienti di Luca finiscono il prodotto e tornano a comprare.","Il negozio del pelato non lo compra nessuno. Il brand di Luca, un giorno, glielo comprano.","il pelato non lavora meno di Luca.","il pelato lavora molto di più. È solo che sta costruendo la cosa sbagliata.","Il pelato non ce la fa più, vuole mollare l'ecommerce e tornare alla sua triste vita di tutti i giorni.","fermo qui! aspetta!","Io sono Max Schipilliti, sono nel settore dell'ecommerce dal 2019","l'anno scorso ho venduto il mio brand ecommerce in america a 177.000€ ad un fondo d'investimento.","Dopo averlo scalato da 0 a più di 650.000$ di vendite in 8 mesi.","Non sono un mago, ho semplicemente lavorato come un imprenditore, ho creato un brand al posto di un negozietto che vende cinesate.","Dal 2022 aiuto persone proprio come quel pelato a lanciare dei brand ecommerce profittevoli con margini superiori al 40%","Se anche tu stai facendo come il pelato, ho registrato una lezione gratuita dove ti spiego come si costruisce un brand da dieci a quaranta mila euro al mese, con margini veri e clienti che ricomprano.","Clicca il link qui sotto."];
const p11 = ["Questo è un pelato. E ha la partita IVA.","Sono tre anni che lavora in proprio.","Come tutte le sere, sta sistemando le modifiche di un cliente. Sono le undici e mezza.","Apre il messaggio, risponde, richiude. Quest'anno ha già perso due clienti. E ne sta ancora cercando.","Ha mandato quaranta preventivi quest'anno. Gliene hanno accettati sei. E ha comprato il corso da mille ore del guru di turno per trovarne altri.","Gli restano centinaia di ore lavorate e le fatture ancora da incassare.","Crede che mettersi in proprio sia una fregatura, sta per tornare dipendente. È esausto.","Lui invece è al bar. Colazione, caffè, telefono appoggiato sul tavolo. Questo è Luca.","Ha un vero brand ecommerce. Stamattina non deve consegnare niente a nessuno.","Guarda il telefono due secondi, lo gira a faccia in giù, riprende il caffè.","Stamattina i suoi clienti hanno comprato. Da soli. Lui non ha fatto niente.","Uno al pc. L'altro che esce dal bar.","Uno vende le sue ore. L'altro vende un prodotto. E chi vende ore compete sul prezzo con uno che fa la stessa cosa dall'altra parte del mondo, a metà.","Quaranta per cento di margine. E non lo fa lavorando.","Il pelato consegna il progetto, incassa, e il primo del mese riparte da zero. Ogni volta.","I clienti dell'altro finiscono il prodotto e tornano a comprare.","Il suo lavoro non lo può comprare nessuno: se si ferma lui, si ferma tutto. Il brand di Luca, un giorno, glielo comprano.","E non è che lavori di meno.","Lavora molto di più. È solo che, dopo tre anni, non ha costruito niente di suo.","Non ce la fa più. Vuole chiudere la partita IVA e tornare a fare il cameriere al bar di paese","fermo qui! aspetta!","Io sono Max Schipilliti, sono nel settore dell'ecommerce dal 2019","l'anno scorso ho venduto il mio brand ecommerce in america a 177.000€ ad un fondo d'investimento.","Dopo averlo scalato da 0 a più di 650.000$ di vendite in 8 mesi.","Non sono un mago. Ho semplicemente smesso di vendere il mio tempo e ho costruito una cosa che vende anche quando non ci sono io.","Dal 2022 aiuto persone in quella situazione a lanciare brand ecommerce profittevoli, con margini superiori al 40%.","Se anche tu stai vendendo le tue ore come quel pelato, ho registrato una lezione gratuita dove ti spiego come si costruisce un brand da dieci a quaranta mila euro al mese, con margini veri e clienti che ricomprano.","Clicca il link qui sotto."];

const ap = allinea(p3, p11);
const mediaP = p3.map((_, i) => ({ idx: i + 1, conFrame: true, conClip: true }));
const sp = stima(ap.passi, mediaP, 0.05, 0.6, false, 0.1);
console.log(`\naltro pubblico: ${p3.length} scene → ${p11.length}`);
console.log(`uguali ${ap.uguali} · ritocchi ${ap.ritocchi} · cambiate ${ap.cambiate} · aggiunte ${ap.aggiunte} · fuori ${ap.fuori}`);
console.log(`riusa ${sp.clipRiusate} clip intere, ridoppia ${sp.ridoppi}, rifà ${sp.clipDaFare}`);
console.log(`costo ${sp.costo.toFixed(2)} € · non rispesi ${sp.risparmio.toFixed(2)} €`);
for (const p of ap.passi) {
  if (p.tipo === "uguale" || p.tipo === "cambiata") continue;
  if (p.tipo === "ritocco") console.log(`  ~ ${p.sim.toFixed(2)} ${p.nuovo.testo.slice(0, 58)}`);
}
// L'accoppiamento resta perfetto: ogni scena col suo posto, niente derive.
ok(ap.passi.every((p) => p.tipo !== "aggiunta" && p.tipo !== "fuori"),
  "altro pubblico: nessuna scena senza coppia, l'allineamento tiene");
ok(ap.uguali === 5, `altro pubblico: uguali=${ap.uguali}, atteso 5`);
ok(ap.ritocchi === 6, `altro pubblico: ritocchi=${ap.ritocchi}, atteso 6`);
ok(ap.cambiate === 17, `altro pubblico: cambiate=${ap.cambiate}, atteso 17`);
// Il numero che decide se la variante vale la pena: 11 scene su 28 non si
// rigenerano da zero, contro 5 di prima.
ok(sp.clipRiusate + sp.ridoppi === 11, `riuso complessivo=${sp.clipRiusate + sp.ridoppi}, atteso 11`);
ok(sp.frameRiusati === 11, `frame riusati=${sp.frameRiusati}, atteso 11`);
// Sei ridoppi a 0,10 € invece di sei clip a 0,60 € più sei frame a 0,05 €.
ok(Math.abs(sp.costo - (17 * 0.65 + 6 * 0.1)) < 0.01, `costo=${sp.costo.toFixed(2)}`);

console.log(ko === 0 ? "\ntutto ok" : `\n${ko} falliti`);
process.exit(ko === 0 ? 0 : 1);
