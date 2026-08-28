/**
 * Le prove del delivery.
 *
 * `npx tsx scripts/prova-delivery.ts`. Nessun database.
 *
 * Tre cose su cui si litiga: chi è in ritardo, cosa va registrato come
 * lezione, quanto costa un contratto. Una risposta che cambia a ogni
 * chiamata non serve a niente, e queste prove sono il motivo per cui non
 * cambia.
 */

import {
  PERCORSO, allarmi, daRegistrare, segnaposti, compila,
  consulenze, prossimaTappa, ordineCall, giorniNelPercorso, buchi, riassunto,
  punteggioCall, versoLivello2, tranche1, tranche2, ore,
  bonusUpsell, bonusDfy, bonusRecensione, liquidazione, TARIFFE_SDM,
  GIORNI_FERMO, SOGLIA_LEZIONE, SGOCCIOLI,
  type StatoStudente, type Argomento, type CallFatta, type Pacchetto, type Assegnazione,
} from "../lib/delivery-conti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const st = (x: Partial<StatoStudente> = {}): StatoStudente => ({
  studente_id: 1, nome: "Lara", stato: "attivo",
  ultima_tappa: "3", ritardo_settimane: 0, giorni_da_ultima: 3,
  prossima_call: "2026-09-01T10:00:00Z", call_saltate: 0, ...x,
});

// ─────────────────────────────────────────────────────────────
sezione("LA MAPPA DEL PERCORSO");

prova("undici procedure, due gate e la final review", PERCORSO.length === 14);
// La final review vale la tranche 2: se non è una tappa, «percorso completo»
// e «tranche 2 maturata» dicono due cose diverse.
prova("la final review chiude il percorso", PERCORSO[PERCORSO.length - 1].codice === "11");
prova("le due gate stanno dentro le fasi, non fra le fasi",
  PERCORSO.filter((t) => t.tipo === "gate").map((t) => t.fase).join(",") === "A,B");
prova("ogni gate dichiara i suoi criteri numerici",
  PERCORSO.filter((t) => t.tipo === "gate").every((t) => !!t.criteri));
prova("i due loop sono la (2) e la (10)",
  PERCORSO.filter((t) => t.tipo === "loop").map((t) => t.codice).join(",") === "2,10");
prova("i codici sono unici", new Set(PERCORSO.map((t) => t.codice)).size === PERCORSO.length);

// ─────────────────────────────────────────────────────────────
sezione("CHI VA RICHIAMATO OGGI");

prova("uno studente che va bene non produce allarmi", allarmi([st()]).length === 0);

const senzaCall = allarmi([st({ prossima_call: null })]);
prova("nessuna call in calendario è rosso, non giallo",
  senzaCall.length === 1 && senzaCall[0].gravita === "rosso");
prova("l'allarme dice cosa fare, non cosa guardare",
  senzaCall[0].fare.includes("fissare"));

const fermo = allarmi([st({ giorni_da_ultima: GIORNI_FERMO })]);
prova("due settimane di silenzio è giallo", fermo[0]?.gravita === "giallo");
prova("un mese di silenzio è rosso",
  allarmi([st({ giorni_da_ultima: GIORNI_FERMO * 2 })])[0]?.gravita === "rosso");

prova("una settimana di ritardo si corregge in call, tre no",
  allarmi([st({ ritardo_settimane: 1 })])[0].fare.includes("accorciare") &&
  allarmi([st({ ritardo_settimane: 3 })])[0].fare.includes("Delivery Manager"));

prova("due call saltate salgono di livello, non restano un promemoria",
  allarmi([st({ call_saltate: 2 })]).some((a) => a.gravita === "rosso" && a.cosa.includes("saltate")));

prova("uno studente finito non è un allarme",
  allarmi([st({ stato: "finito", prossima_call: null, giorni_da_ultima: 90 })]).length === 0);
prova("uno perso nemmeno: non si recupera con un promemoria",
  allarmi([st({ stato: "perso", prossima_call: null })]).length === 0);

const misti = allarmi([
  st({ studente_id: 2, nome: "Bruno", giorni_da_ultima: GIORNI_FERMO }),
  st({ studente_id: 3, nome: "Carla", prossima_call: null }),
]);
prova("i rossi vengono prima dei gialli", misti[0].gravita === "rosso");

// ─────────────────────────────────────────────────────────────
sezione("CORSO O CALL: COSA SI REGISTRA");

const arg = (t: string, id: number, suMisura = false, tappa: string | null = "1"): Argomento =>
  ({ tema: t, trascrizione_id: id, tappa, su_misura: suMisura });

const ripetuto = daRegistrare([
  arg("cos'è un brand DTC", 1), arg("cos'è un brand DTC", 2), arg("cos'è un brand DTC", 3),
  arg("il margine di questo prodotto", 1, true),
  arg("il margine di questo prodotto", 2, true),
  arg("il margine di questo prodotto", 3, true),
]);
prova("quello che si spiega uguale a tutti diventa una lezione",
  ripetuto.length === 1 && ripetuto[0].tema === "cos'è un brand dtc");
prova("quello che richiede il materiale del cliente resta una call",
  !ripetuto.some((r) => r.tema.includes("margine")));

prova("sotto la soglia non si registra niente",
  daRegistrare([arg("x", 1), arg("x", 2)]).length === 0 && SOGLIA_LEZIONE === 3);

// È il caso che tiene onesta la regola: ripetersi nella stessa call è una
// call disordinata, non un buco nel corso.
prova("tre volte nella STESSA call non fanno una lezione",
  daRegistrare([arg("y", 7), arg("y", 7), arg("y", 7)]).length === 0);

// E questo è il caso che protegge chi guarda: nel dubbio si tiene in call.
prova("una sola lettura «su misura» toglie l'argomento dal corso",
  daRegistrare([arg("z", 1), arg("z", 2), arg("z", 3), arg("z", 4, true)]).length === 0);

const conTappe = daRegistrare([
  arg("le 12 dimensioni", 1, false, "1"),
  arg("le 12 dimensioni", 2, false, "2"),
  arg("le 12 dimensioni", 3, false, "1"),
]);
prova("la lezione dice in quali tappe serve, senza ripetere le tappe",
  conTappe[0].tappe.join(",") === "1,2");

// ─────────────────────────────────────────────────────────────
sezione("I SEGNAPOSTI DEI TEMPLATE");

const recap = "Ciao [NOME CLIENTE], eccoti il recap di [DATA].\nBrand: [BRAND 1] · [BRAND 2]\nCiao [NOME CLIENTE].";
prova("i buchi si contano una volta sola, nell'ordine in cui compaiono",
  segnaposti(recap).join("|") === "NOME CLIENTE|DATA|BRAND 1|BRAND 2");
prova("il minuscolo non è un segnaposto: è testo", segnaposti("ciao [nome]").length === 0);

const fatto = compila(recap, { "NOME CLIENTE": "Lara", DATA: "12/09" });
prova("i compilati spariscono, i vuoti restano visibili",
  fatto.includes("Ciao Lara") && fatto.includes("[BRAND 1]") && !fatto.includes("[DATA]"));
prova("un valore di soli spazi non conta come compilato",
  compila("[X]", { X: "   " }) === "[X]");
prova("lo stesso segnaposto si compila ovunque compaia",
  (fatto.match(/Lara/g) ?? []).length === 2);

// ─────────────────────────────────────────────────────────────
sezione("QUANTE CONSULENZE RESTANO");

const start: Pacchetto = { codice: "start", nome: "Start", linea: "mentorship", call_incluse: 3, durata_giorni: null };
const brandIta: Pacchetto = { codice: "brand_ita", nome: "Brand ITA", linea: "done4you", call_incluse: null, durata_giorni: null };

prova("con un pacchetto a numero si contano", consulenze(1, null, start).rimaste === 2);
prova("finite significa zero rimaste, non «non si contano»",
  consulenze(3, null, start).finite && consulenze(3, null, start).rimaste === 0);
prova("non si va sotto zero: quattro fatte su tre non fa «meno una»",
  consulenze(4, null, start).rimaste === 0);

// La distinzione che rende leggibile il foglio dei clienti.
prova("illimitate resta null fino in fondo, non diventa un numero grande",
  consulenze(12, null, brandIta).rimaste === null && !consulenze(12, null, brandIta).finite);

prova("quello che è stato PAGATO vince sull'etichetta del pacchetto",
  consulenze(1, 5, start).rimaste === 4);
prova("due rimaste sono gli sgoccioli, tre no",
  consulenze(1, 3, start).agliSgoccioli && !consulenze(1, 4, start).agliSgoccioli && SGOCCIOLI === 2);
prova("finite non è «agli sgoccioli»: è un'altra conversazione",
  consulenze(3, 3, start).finite && !consulenze(3, 3, start).agliSgoccioli);

// ─────────────────────────────────────────────────────────────
sezione("CHE CALL TOCCA ADESSO");

const c = (tappa: string | null, i: number, stato = "fatta"): CallFatta =>
  ({ id: i, tappa, quando: `2026-0${Math.min(9, i)}-01T10:00:00Z`, stato });

prova("chi non è partito comincia dalla (0)",
  prossimaTappa(PERCORSO, []).tappa?.codice === "0");
prova("e lo dice invece di farlo indovinare",
  prossimaTappa(PERCORSO, []).perche.includes("non è ancora partito"));

prova("fatta la (0), tocca la (1)",
  prossimaTappa(PERCORSO, [c("0", 1)]).tappa?.codice === "1");
prova("le programmate non contano: contano le fatte",
  prossimaTappa(PERCORSO, [c("0", 1, "programmata")]).tappa?.codice === "0");

// Il caso che tiene onesto il calcolo: i loop non si superano con un giro.
prova("la (2) è un loop: un giro non la supera",
  prossimaTappa(PERCORSO, [c("0", 1), c("1", 2), c("2", 3)]).tappa?.codice === "2");
prova("tre giri sì, e si esce comunque",
  prossimaTappa(PERCORSO, [c("0", 1), c("1", 2), c("2", 3), c("2", 4), c("2", 5)]).tappa?.codice === "3");
prova("e il perché dice a che giro siamo",
  prossimaTappa(PERCORSO, [c("0", 1), c("1", 2), c("2", 3)]).perche.includes("su tre"));

const finito = PERCORSO.filter((t) => t.codice !== "10" && t.codice !== "11")
  .flatMap((t, i) => t.codice === "2" ? [c("2", i), c("2", i + 40), c("2", i + 80)] : [c(t.codice, i)]);
prova("la (10) non si supera mai: è il regime di crociera",
  prossimaTappa(PERCORSO, finito).tappa?.codice === "10");
// Il perché cambia solo DOPO il primo giro: prima la (10) è una tappa come
// le altre, e dire «non si esce» a chi non ci è ancora entrato è rumore.
prova("dopo il primo giro dichiara che non si esce",
  prossimaTappa(PERCORSO, [...finito, c("10", 99)]).perche.includes("non si esce"));

prova("quante ne mancano si conta sul percorso, non sul contratto",
  prossimaTappa(PERCORSO, [c("0", 1)]).mancanti === PERCORSO.length - 2);

// Chi entra a percorso iniziato — l'onboarding l'ha già fatto altrove, o
// arriva da un pacchetto precedente — non ha call registrate. Senza la
// tappa iniziale il sistema gli propone la (0), e il coach la rifà.
prova("chi comincia dalla (3) non si sente proporre la (0)",
  prossimaTappa(PERCORSO, [], "3").tappa?.codice === "3");
prova("la tappa iniziale non finge che le call prima siano state fatte",
  prossimaTappa(PERCORSO, [], "3").perche.includes("non è ancora partito"));
prova("con la tappa iniziale il percorso avanza normalmente da lì",
  prossimaTappa(PERCORSO, [c("3", 1)], "3").tappa?.codice === "gate_a");
prova("una tappa iniziale che non esiste nel percorso non taglia niente",
  prossimaTappa(PERCORSO, [], "non-esiste").tappa?.codice === "0");
prova("nessuna tappa iniziale è il caso normale: si parte dalla prima",
  prossimaTappa(PERCORSO, [], null).tappa?.codice === "0");

// Un percorso senza mappa: è il caso di done4you e agency finché le tappe
// non sono scritte. La risposta giusta è «niente», non la mappa di un altro.
prova("un percorso vuoto non propone niente",
  prossimaTappa([], []).tappa === null);

// ── I buchi fra una call e l'altra ────────────────────────────────────────
//
// Due specie che si correggono in modi opposti: una tappa mancante è o una
// call non registrata o un salto voluto; un buco di tempo è quasi sempre un
// blocco che nessuno ha detto.

const c2 = (tappa: string | null, giorno: string) => ({ tappa, quando: `2026-0${giorno}` });

prova("fra la (1) e la (3) manca la (2), e lo dice",
  buchi(PERCORSO, [c2("1", "1-01"), c2("3", "1-08")]).some(
    (b) => b.tipo === "tappa" && b.saltate.includes("2")));
prova("due tappe consecutive non sono un buco",
  buchi(PERCORSO, [c2("0", "1-01"), c2("1", "1-08")]).length === 0);
prova("un loop ripetuto non è un salto",
  buchi(PERCORSO, [c2("2", "1-01"), c2("2", "1-08"), c2("2", "1-15")]).length === 0);
prova("una call senza tappa non è un salto: è una call non classificata",
  buchi(PERCORSO, [c2("1", "1-01"), c2(null, "1-08"), c2("2", "1-15")]).length === 0);
prova("il gate in mezzo viene contato fra le mancanti",
  buchi(PERCORSO, [c2("3", "1-01"), c2("4", "1-08")]).some(
    (b) => b.tipo === "tappa" && b.saltate.includes("gate_a")));

// Il ritmo non è uguale per tutti: il metro è la mediana di QUESTO cliente.
prova("un buco di tempo si misura sul ritmo suo, non su una costante",
  buchi(PERCORSO, [c2("0", "1-01"), c2("1", "1-08"), c2("2", "1-15"), c2("3", "3-01")]).some(
    (b) => b.tipo === "tempo" && b.giorni >= 40));
prova("chi fa una call ogni due settimane non è fermo",
  !buchi(PERCORSO, [c2("0", "1-01"), c2("1", "1-15"), c2("2", "1-29"), c2("3", "2-12")]).some(
    (b) => b.tipo === "tempo"));
prova("con due sole call non si inventa un ritmo",
  !buchi(PERCORSO, [c2("0", "1-01"), c2("1", "3-01")]).some((b) => b.tipo === "tempo"));
prova("nessuna call, nessun buco", buchi(PERCORSO, []).length === 0);

// ─────────────────────────────────────────────────────────────
sezione("L'ORDINE È STATO RISPETTATO?");

const fin1 = [c("0", 1)];
prova("la tappa che toccava è in ordine",
  ordineCall(PERCORSO, fin1, "1").esito === "in ordine");

const salto = ordineCall(PERCORSO, fin1, "3");
prova("saltare si vede", salto.esito === "saltata");
prova("e si dice QUALI tappe sono state scavalcate",
  salto.saltate.join(",") === "1,2");
prova("il messaggio dice dove si scopre il danno, non solo che c'è",
  salto.cosa.includes("gate"));

prova("tornare indietro è un'altra cosa dal saltare",
  ordineCall(PERCORSO, [c("0", 1), c("1", 2), c("2", 3), c("2", 4), c("2", 5)], "1").esito === "indietro");

prova("una tappa che non sta nel percorso non produce un falso allarme",
  ordineCall(PERCORSO, fin1, "inventata").esito === "in ordine");

// ─────────────────────────────────────────────────────────────
sezione("DA QUANTO È DENTRO");

const oggi = new Date("2026-03-01T12:00:00Z");
prova("i giorni si contano dalla data di inizio",
  giorniNelPercorso("2026-02-01", oggi) === 28);
prova("senza data non si inventa uno zero", giorniNelPercorso(null, oggi) === null);
prova("una data illeggibile nemmeno", giorniNelPercorso("boh", oggi) === null);
prova("una data futura non produce giorni negativi",
  giorniNelPercorso("2026-06-01", oggi) === 0);

// ─────────────────────────────────────────────────────────────
sezione("IL PUNTEGGIO DI UNA CALL");

const pt = (a: number, c: number, p: number, criticita = false) =>
  ({ atteggiamento: a, competenza: c, procedura: p, criticita });

prova("il totale è su dieci", punteggioCall(pt(3, 3, 4)).totale === 10);
prova("otto è alta, sette no",
  punteggioCall(pt(3, 2, 3)).alta && !punteggioCall(pt(2, 2, 3)).alta);

// Le due condizioni stanno insieme: il contratto le mette sullo stesso piano.
prova("un 9 con una criticità NON è una call alta",
  punteggioCall(pt(3, 3, 3, true)).totale === 9 && !punteggioCall(pt(3, 3, 3, true)).alta);

prova("una call non valutata torna null, non zero",
  punteggioCall({ atteggiamento: null, competenza: null, procedura: null, criticita: false }).totale === null);
prova("un punteggio fuori scala viene riportato dentro",
  punteggioCall(pt(9, 9, 9)).totale === 10);

// ─────────────────────────────────────────────────────────────
sezione("IL PASSAGGIO AL LIVELLO 2");

const call = (n: number, quando: string, alta = true, autonomia = "autonoma") =>
  ({ autonomia, stato: "fatta", quando, punteggio: alta ? pt(3, 3, 4) : pt(1, 1, 1) });

const dieci = Array.from({ length: 10 }, (_, i) =>
  call(i, `2026-0${i < 9 ? 1 : 2}-${String(10 + i).padStart(2, "0")}T10:00:00Z`));

prova("dieci call alte fanno scattare il livello", versoLivello2(dieci).raggiunto);
prova("nove no, e dice quante ne mancano",
  !versoLivello2(dieci.slice(0, 9)).raggiunto && versoLivello2(dieci.slice(0, 9)).mancanti === 1);

// La regola che vale soldi: non è retroattivo.
prova("decorre dal primo del mese SUCCESSIVO alla decima",
  versoLivello2(dieci).dal === "2026-03-01");

// Il contratto dice «condotte in autonomia»: l'affiancamento è formazione.
const conAffiancate = [...dieci.slice(0, 9), call(99, "2026-02-20T10:00:00Z", true, "affiancata")];
prova("le call in affiancamento non contano per il passaggio",
  !versoLivello2(conAffiancate).raggiunto);

prova("nemmeno quelle sotto soglia",
  !versoLivello2([...dieci.slice(0, 9), call(99, "2026-02-20T10:00:00Z", false)]).raggiunto);

// ─────────────────────────────────────────────────────────────
sezione("LE DUE TRANCHE DELLA FEE");

const a = (x: Partial<Assegnazione> = {}): Assegnazione => ({
  fee: 200, stato: "chiuso", sessioni_erogate: 12, sessioni_previste: 12,
  handover_ok: true, garanzia_estesa: false, ...x,
});

prova("al Livello 1 la fee non matura",
  tranche1(a(), 1).importo === 0 && tranche2(a(), 1).importo === 0);
prova("al Livello 2 sono metà e metà",
  tranche1(a(), 2).importo === 100 && tranche2(a(), 2).importo === 100);

// La regola che rende ordinato il passaggio di consegne.
prova("senza handover la tranche 2 non è dovuta",
  tranche2(a({ handover_ok: false }), 2).importo === 0);
prova("ma la tranche 1 resta acquisita lo stesso",
  tranche1(a({ handover_ok: false }), 2).importo === 100);

const meta = tranche2(a({ stato: "interrotto", sessioni_erogate: 6 }), 2);
prova("interrotto a metà: tranche 2 proporzionale", meta.importo === 50);
prova("e il perché dice il conto", meta.perche.includes("6 sessioni su 12"));
prova("più sessioni del previsto non fanno più del 100%",
  tranche2(a({ stato: "interrotto", sessioni_erogate: 30 }), 2).importo === 100);
prova("interrotto senza sapere quante sessioni prevedeva: non si inventa una quota",
  tranche2(a({ stato: "interrotto", sessioni_previste: null }), 2).perche.includes("a mano"));

prova("stornato: niente, né prima né seconda",
  tranche1(a({ stato: "stornato" }), 2).importo === 0 &&
  tranche2(a({ stato: "stornato" }), 2).importo === 0);
prova("un percorso ancora in corso non fa maturare la seconda",
  tranche2(a({ stato: "in corso" }), 2).importo === 0);

prova("la garanzia estesa aggiunge il 50% della fee, una volta sola",
  tranche2(a({ garanzia_estesa: true }), 2).importo === 200);
prova("un Pack senza fee non produce niente",
  tranche1(a({ fee: null }), 2).importo === 0 && tranche2(a({ fee: null }), 2).importo === 0);

// ─────────────────────────────────────────────────────────────
sezione("LE ORE, E LA NON CUMULABILITÀ");

const o = ore([
  { minuti: 60, clienteConFee: false },
  { minuti: 90, clienteConFee: false },
  { minuti: 120, clienteConFee: true },
], 30);

prova("si pagano solo le ore su clienti SENZA fee", o.ore_a_ora === 2.5 && o.importo === 75);
// Sbagliare qui significa pagare due volte lo stesso lavoro.
prova("le ore dentro la fee non spariscono: si contano a parte", o.ore_dentro_fee === 2);
prova("le tariffe del contratto sono 20 e 30",
  TARIFFE_SDM[1].tariffa_oraria === 20 && TARIFFE_SDM[2].tariffa_oraria === 30);
prova("nessuna ora non produce un importo negativo", ore([], 30).importo === 0);

// Il bug trovato seminando dati veri: al Livello 1 la fee per Pack NON
// esiste — il contratto la prevede solo dal Livello 2 — quindi non c'è
// niente con cui non cumulare, e TUTTE le ore si pagano a ora. Prima un
// coach in affiancamento risultava pagato zero.
const l1 = ore([
  { minuti: 60, clienteConFee: true },
  { minuti: 60, clienteConFee: true },
], 20, 1);
prova("al Livello 1 tutte le ore si pagano a ora: la fee non esiste ancora",
  l1.ore_a_ora === 2 && l1.ore_dentro_fee === 0 && l1.importo === 40);
prova("al Livello 2 le stesse ore stanno dentro la fee",
  ore([{ minuti: 60, clienteConFee: true }], 30, 2).importo === 0);

// ─────────────────────────────────────────────────────────────
sezione("I BONUS");

// La lettura sbagliata che viene naturale: il differenziale invece del pieno.
prova("l'upsell è sul prezzo PIENO del Pack nuovo", bonusUpsell(4000, 2.5) === 100);
prova("e sul netto incassato, se ci sono commissioni",
  bonusUpsell(4000, 2.5, 200) === 95);
prova("il DFY è il 10% del ticket netto", bonusDfy(1500, 10) === 150);

const tar = { bonus_recensione: 25, bonus_recensione_video: 75 };
prova("recensione scritta: venticinque", bonusRecensione(false, tar) === 25);
// L'altra lettura sbagliata che viene naturale: sommarli.
prova("scritta più video è settantacinque, non cento", bonusRecensione(true, tar) === 75);

prova("il maturato di un mese si liquida il 5 del successivo",
  liquidazione("2026-08") === "2026-09-05" && liquidazione("2026-12-01") === "2027-01-05");


// ── Il passaggio di consegne ──────────────────────────────────────────────
//
// La domanda non è «come sta andando»: è «domani questo cliente lo segue un
// altro coach». Ogni riga che manca si dichiara invece di sparire.

console.log("\nIL PASSAGGIO DI CONSEGNE");

const base = {
  nome: "Marta Bianchi", stato: "attivo", pacchetto: "6K in 60",
  percorso: "mentorship", coach: "Lorenzo",
  iniziato_il: "2026-07-23", giorni: 35,
  call_fatte: 5, call_rimaste: 7,
  prossima: { codice: "3", nome: "Fornitori e campioni" },
  prossima_call: "2026-08-30", ultima_call: "2026-08-21",
  call: [{ quando: "2026-08-21", tappa: "2", nome: "Revisione prodotti", trascrizione: false }],
  aperte: [{ titolo: "Mandare le 3 referenze di sito", scadenza: "2026-08-25", fonte: "promessa" }],
  materiali: [{ cosa: "store", url: "https://esempio.it" }],
  note: null as string | null,
  buchi: [] as ReturnType<typeof buchi>,
};

prova("il passaggio di consegne dice dove sta",
  riassunto(base).includes("Tocca la (3) Fornitori e campioni"));
prova("dice cosa gli è stato promesso e non è arrivato",
  riassunto(base).includes("Mandare le 3 referenze di sito") &&
  riassunto(base).includes("(detto in call)"));
prova("una call senza trascrizione è dichiarata",
  riassunto(base).includes("trascrizione mancante"));

// È l'informazione più importante del documento, e un elenco che salta le
// righe vuote la nasconde proprio quando serve.
prova("«nessuna call in calendario» viene detto, non omesso",
  riassunto({ ...base, prossima_call: null }).includes("NESSUNA CALL IN CALENDARIO"));
prova("i materiali mancanti si dichiarano",
  riassunto({ ...base, materiali: [] }).includes("nessun link salvato"));
prova("le call illimitate restano illimitate",
  riassunto({ ...base, call_rimaste: null }).includes("Rimaste: illimitate"));
prova("chi non è partito lo dice",
  riassunto({ ...base, call_fatte: 0, prossima: null, call: [] }).includes("Non è ancora partito"));

// Un passaggio di consegne che cambia a ogni apertura è un passaggio di
// consegne di cui non ci si fida.
prova("lo stesso cliente produce lo stesso testo due volte",
  riassunto(base) === riassunto(base));

prova("i buchi finiscono nel documento",
  riassunto({ ...base, buchi: [{ tipo: "tappa", saltate: ["2"], fra: ["1", "3"] }] })
    .includes("mancano (2)"));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
