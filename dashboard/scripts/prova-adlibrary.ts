/**
 * Prove dell'Ad Library API (`lib/adlibrary/conti.ts`).
 *
 * `npx tsx scripts/prova-adlibrary.ts`. Nessun database, nessuna rete.
 *
 * La prova che conta più di tutte è la prima: che una richiesta di ads
 * COMMERCIALI fuori dall'UE venga fermata con una spiegazione. Quella chiamata
 * non fallisce — torna una lista vuota — e una lista vuota, senza spiegazione,
 * si legge come «il concorrente non fa pubblicità». È la bugia peggiore che
 * questo strumento possa dire.
 */
import {
  PAESI_COMMERCIALI, paeseCommerciale, paesiUtili, costruisciQuery,
  statoTetto, turno, mappaAd, durata, traduciErrore,
  CAMPI, PER_PAGINA, PAGINE_PER_CHIAMATA, CHIAMATE_ORA, QUOTA_USABILE,
  statoToken,
  type RigaApi,
} from "../lib/adlibrary/conti";

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.005 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${n}`); }
  else { ko++; console.log(`  ✗ ${n}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);

titolo("dove l'api risponde davvero");
eq("l'Italia c'è",              paeseCommerciale("IT"), true);
eq("anche in minuscolo",        paeseCommerciale(" it "), true);
eq("il Regno Unito pure",       paeseCommerciale("GB"), true);
eq("gli Stati Uniti no",        paeseCommerciale("US"), false);
eq("ventotto paesi in elenco",  PAESI_COMMERCIALI.length, 28);
eq("i muti si dichiarano, non si nascondono",
   paesiUtili(["IT", "US", "DE", "BR"]), { utili: ["IT", "DE"], muti: ["US", "BR"], vale: true });
eq("un elenco tutto fuori UE non vale", paesiUtili(["US", "CA"]).vale, false);
eq("i doppioni si tolgono",     paesiUtili(["IT", "it", "IT"]).utili, ["IT"]);

titolo("la query: gli errori che non fallirebbero");
// Il caso centrale: ads commerciali fuori dall'UE. La chiamata tornerebbe
// vuota, e la lista vuota si legge come «non fanno ads».
const fuori = costruisciQuery({ pagine: ["123"], paesi: ["US"] });
eq("commerciali fuori dall'UE si ferma", fuori.ok, false);
eq("e spiega che non e' assenza di ads",
   !fuori.ok && fuori.error.includes("non significa che non facciano pubblicità"), true);
// Le ads politiche invece fuori dall'UE ci sono: l'API nasce per quelle.
eq("le politiche fuori dall'UE si possono chiedere",
   costruisciQuery({ pagine: ["123"], paesi: ["US"], tipo: "POLITICAL_AND_ISSUE_ADS" }).ok, true);

const q = costruisciQuery({ pagine: ["1", "2"], paesi: ["IT", "US"] });
eq("con l'Italia si parte",            q.ok, true);
eq("i paesi muti vengono tolti",
   q.ok && JSON.parse(q.params.ad_reached_countries), ["IT"]);
eq("e lo si dichiara",                 q.ok && q.avvisi.some((a) => a.includes("US")), true);
eq("si dichiara anche che non c'è la spesa",
   q.ok && q.avvisi.some((a) => a.includes("non hanno spesa")), true);
eq("le pagine viaggiano come JSON",    q.ok && JSON.parse(q.params.search_page_ids), ["1", "2"]);
eq("i campi sono quelli chiesti",      q.ok && q.params.fields, CAMPI.join(","));
eq("senza pagine e senza termini non si parte",
   costruisciQuery({ paesi: ["IT"] }).ok, false);
eq(`oltre ${PAGINE_PER_CHIAMATA} pagine si ferma`,
   costruisciQuery({ pagine: Array.from({ length: 11 }, (_, i) => String(i)), paesi: ["IT"] }).ok, false);
eq("una ricerca testuale funziona",
   costruisciQuery({ termini: "materasso", paesi: ["IT"] }).ok, true);
const grande = costruisciQuery({ pagine: ["1"], paesi: ["IT"], limite: 9999 });
eq("il limite non sfora la pagina",  grande.ok && grande.params.limit, String(PER_PAGINA));
const attive = costruisciQuery({ pagine: ["1"], paesi: ["IT"], soloAttive: true });
eq("«solo attive» si traduce",       attive.ok && attive.params.ad_active_status, "ACTIVE");

titolo("il tetto: e' dell'app, non del brand");
const t = statoTetto(0);
eq("si usa l'80% del tetto",     t.restano, Math.floor(CHIAMATE_ORA * QUOTA_USABILE));
eq("a meta' ne restano meno",    statoTetto(100).restano, Math.floor(CHIAMATE_ORA * QUOTA_USABILE) - 100);
eq("esaurito si dichiara",       statoTetto(1000).esaurito, true);
eq("e non va sotto zero",        statoTetto(1000).restano, 0);
eq("un tetto diverso si passa",  statoTetto(0, 500).restano, 400);

titolo("il turno: a rotazione, non per ordine di arrivo");
eq("il primo giro parte dal primo", turno(["a", "b", "c"], null), "a");
eq("poi tocca al secondo",          turno(["a", "b", "c"], "a"), "b");
eq("e si torna in cima",            turno(["a", "b", "c"], "c"), "a");
eq("un brand sconosciuto riparte dal primo", turno(["a", "b"], "zz"), "a");
eq("senza brand non c'e' turno",    turno([], null), null);

titolo("la mappatura: quello che l'api non manda resta null");
const riga: RigaApi = {
  id: "9988", page_id: "77", page_name: "Materassi Srl",
  ad_creative_bodies: ["Dormi male da anni?", "Provalo 60 notti."],
  ad_creative_link_titles: ["60 notti di prova"],
  ad_delivery_start_time: "2026-06-14T09:00:00+0000",
  ad_snapshot_url: "https://www.facebook.com/ads/archive/render_ad/?id=9988",
  publisher_platforms: ["facebook", "instagram"],
  languages: ["it"],
  eu_total_reach: 120000,
  target_locations: [{ name: "Italy" }, { name: "Svizzera", excluded: true }],
  beneficiary_payers: [{ beneficiary: "Materassi Srl", payer: "Materassi Srl" }],
};
const m = mappaAd(riga)!;
eq("l'id e' la chiave",              m.ad_archive_id, "9988");
eq("il corpo unisce le righe",       m.corpo, "Dormi male da anni?\n\nProvalo 60 notti.");
eq("la data perde il fuso",          m.inizio_reale, "2026-06-14");
eq("senza data di fine e' attiva",   m.attiva, true);
eq("e la fine resta null",           m.fine_reale, null);
eq("il reach c'e'",                  m.reach_eu, 120000);
eq("i luoghi esclusi non entrano",   m.target!.luoghi, ["Italy"]);
eq("il pagante si legge",            m.pagante, "Materassi Srl");
// Cio' che l'API non manda non si inventa: null, non zero.
const scarna = mappaAd({ id: "1" })!;
eq("un'ad scarna resta scarna",      scarna.corpo, null);
eq("il reach mancante e' null, non zero", scarna.reach_eu, null);
eq("nessun target inventato",        scarna.target, null);
eq("una riga senza id si scarta",    mappaAd({ page_id: "9" }), null);
eq("con la data di fine non e' attiva",
   mappaAd({ id: "2", ad_delivery_stop_time: "2026-08-01T00:00:00+0000" })!.attiva, false);

titolo("la longevita': da inferenza a fatto");
// Con le date dell'API il numero e' di Meta: esatto dal primo giorno.
const d1 = durata({ inizio_reale: "2026-06-14" }, "2026-09-01");
eq("79 giorni in aria",        d1.giorni, 79);
eq("la fonte e' l'api",        d1.fonte, "api");
eq("ed e' una prova",          d1.certa, true);
eq("un'ad spenta si chiude sulla sua fine",
   durata({ inizio_reale: "2026-06-01", fine_reale: "2026-06-15" }, "2026-09-01").giorni, 14);
// Senza API si ricade sugli avvistamenti, e si dichiara che e' un'altra cosa.
const d2 = durata({ prima_vista: "2026-08-01", ultima_vista: "2026-08-20" }, "2026-09-01");
eq("19 giorni visti",          d2.giorni, 19);
eq("la fonte sono gli avvistamenti", d2.fonte, "avvistamenti");
eq("e NON e' una prova",       d2.certa, false);
eq("e lo dice",                d2.nota.includes("non per cui è girata"), true);
// L'API vince sempre sugli avvistamenti: e' il dato di Meta contro il nostro.
eq("con tutte e due, vince l'api",
   durata({ inizio_reale: "2026-01-01", prima_vista: "2026-08-01" }, "2026-09-01").fonte, "api");
eq("senza niente non c'e' durata",
   durata({}, "2026-09-01").giorni, 0);
eq("e nemmeno una bugia",      durata({}, "2026-09-01").certa, false);

titolo("gli errori del fornitore, tradotti in leve");
eq("il tetto dice di aspettare",
   traduciErrore(613, "").leva.includes("Riprende da solo"), true);
eq("il token scaduto manda a rigenerarlo",
   traduciErrore(190, "Session has expired").leva.includes("rigenerato"), true);
eq("l'accesso mancante nomina il documento",
   traduciErrore(null, "Application must be verified").leva.includes("documento"), true);
eq("una richiesta invalida nomina il caso vero",
   traduciErrore(100, "Unsupported get request").leva.includes("fuori dall'UE"), true);
eq("un errore ignoto non inventa una leva",
   traduciErrore(null, "boh").testo, "boh");

titolo("il token: quanto vive, e quando dirlo");
{
  const ora = "2026-09-01T12:00:00.000Z";
  // Un token da system user non scade: e' una risposta, non un buco.
  eq("senza scadenza e' valido",       statoToken(null, ora).valido, true);
  eq("e non allarma nessuno",          statoToken(null, ora).urgente, false);

  // Il caso che rompe l'integrazione: il token dell'Explorer.
  const breve = statoToken("2026-09-01T13:30:00.000Z", ora);
  eq("un token di un'ora e mezza e' urgente", breve.urgente, true);
  eq("e dice che e' dell'Explorer",    breve.testo.includes("Explorer"), true);
  eq("ma e' ancora valido adesso",     breve.valido, true);

  // Sessanta giorni: il token allungato, il caso normale.
  const lungo = statoToken("2026-10-31T12:00:00.000Z", ora);
  eq("sessanta giorni non allarmano",  lungo.urgente, false);
  eq("e si contano in giorni",         lungo.giorni, 60);

  // La settimana prima: si rifa' adesso, non quando smette.
  const vicino = statoToken("2026-09-06T12:00:00.000Z", ora);
  eq("cinque giorni avvisano",         vicino.urgente, true);
  eq("e non parlano di Explorer",      vicino.testo.includes("Explorer"), false);

  // Scaduto: non e' «zero giorni», e' «non funziona piu'».
  const morto = statoToken("2026-08-31T12:00:00.000Z", ora);
  eq("un token scaduto non e' valido", morto.valido, false);
  eq("e lo dice",                      morto.testo.includes("scaduto"), true);

  // Una data illeggibile non diventa una scadenza inventata.
  eq("una data rotta non inventa",     statoToken("boh", ora).giorni, null);
  eq("e non dichiara il token morto",  statoToken("boh", ora).valido, true);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
