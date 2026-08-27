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
  PERCORSO, allarmi, daRegistrare, simulaContratto, segnaposti, compila,
  consulenze, prossimaTappa, ordineCall, giorniNelPercorso,
  GIORNI_FERMO, SOGLIA_LEZIONE, SGOCCIOLI,
  type StatoStudente, type Argomento, type CallFatta, type Pacchetto,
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

prova("undici procedure più due gate", PERCORSO.length === 13);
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
sezione("QUANTO COSTA UN CONTRATTO DIVERSO");

const tariffe = { fisso_mensile: 500, per_call: 25, per_studente_mese: 40, bonus_gate: 50, bonus_completamento: 200 };
const azioni = { call_fatte: 20, studenti_seguiti: 5, gate_passate: 2, completamenti: 1 };
const s = simulaContratto(tariffe, azioni);

prova("il totale è la somma delle voci, e le voci restano separate",
  s.fisso === 500 && s.call === 500 && s.studenti === 200 && s.gate === 100 &&
  s.completamenti === 200 && s.totale === 1500);
prova("il costo per call è quello che si confronta col prezzo di vendita",
  s.per_call_effettivo === 75);
prova("zero call non produce una divisione per zero: produce «non lo so»",
  simulaContratto(tariffe, { ...azioni, call_fatte: 0 }).per_call_effettivo === null);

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

const finito = PERCORSO.filter((t) => t.codice !== "10")
  .flatMap((t, i) => t.codice === "2" ? [c("2", i), c("2", i + 40), c("2", i + 80)] : [c(t.codice, i)]);
prova("la (10) non si supera mai: è il regime di crociera",
  prossimaTappa(PERCORSO, finito).tappa?.codice === "10");
// Il perché cambia solo DOPO il primo giro: prima la (10) è una tappa come
// le altre, e dire «non si esce» a chi non ci è ancora entrato è rumore.
prova("dopo il primo giro dichiara che non si esce",
  prossimaTappa(PERCORSO, [...finito, c("10", 99)]).perche.includes("non si esce"));

prova("quante ne mancano si conta sul percorso, non sul contratto",
  prossimaTappa(PERCORSO, [c("0", 1)]).mancanti === PERCORSO.length - 2);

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

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
