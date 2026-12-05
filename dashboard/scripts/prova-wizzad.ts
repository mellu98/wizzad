// Prove della logica pura delle schermate di wizzad.ai (tappa 2):
// menu, formati, copy, conto in euro, stato delle scene, percorso guidato.
//
// `npx tsx scripts/prova-wizzad.ts` dalla cartella dashboard.

import { MENU, PIEDE, sezioneDi } from "../lib/wizzad/menu";
import { FORMATI, formato } from "../lib/wizzad/formati";
import { avvisoDurata, dividi, minuti, promessaDiGuadagno, riepilogo, secondiDi } from "../lib/wizzad/copione";
import { contoAd, costoJob, euro, stimaSuiSecondi, type RigaJob } from "../lib/wizzad/conto";
import { avanzamento, azioni, statoDi, type ScenaUI } from "../lib/wizzad/scene";
import { blocco, iniziale, muovi, richiesta, riassunti, type StatoGuida } from "../lib/wizzad/guida";
import { pathDelBrand, preparaAd } from "../lib/wizzad/crea";
import { CARTELLE, cartellaDi, durata, filtra, origineDi } from "../lib/wizzad/libreria";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

sezione("IL MENU È QUELLO DELL'ARTEFATTO");
prova("Crea, Libreria, Brand, in quest'ordine", MENU.map((v) => v.etichetta).join(",") === "Crea,Libreria,Brand");
prova("sotto Crea: Ad video, Statiche, Contenuti", MENU[0].sotto.map((s) => s.etichetta).join(",") === "Ad video,Statiche,Contenuti");
prova("in fondo: Impostazioni e costi", PIEDE.etichetta === "Impostazioni e costi");
prova("niente «Le tue ads» né «Risultati» (fuori dalla V1)",
  ![...MENU.map((v) => v.etichetta), ...MENU.flatMap((v) => v.sotto.map((s) => s.etichetta))].some((e) => /tue ads|risultati/i.test(e)));
prova("ogni indirizzo sta sotto /wizzad", [...MENU.map((v) => v.href), ...MENU.flatMap((v) => v.sotto.map((s) => s.href)), PIEDE.href].every((h) => h.startsWith("/wizzad")));
prova("un'ad in lavorazione accende Crea · Ad video", sezioneDi("/wizzad/ad/12").voce === "ad-video" && sezioneDi("/wizzad/ad/12").sezione === "crea");
prova("la Libreria accende Libreria", sezioneDi("/wizzad/libreria").sezione === "libreria");
prova("«/wizzad/ad-video» non si confonde con «/wizzad/ad»", sezioneDi("/wizzad/ad-video").voce === "ad-video");
prova("Impostazioni accende il piede", sezioneDi("/wizzad/impostazioni").sezione === "impostazioni");

sezione("I FORMATI: UNO ALLA VOLTA (REGOLA 5)");
prova("sono dodici, nell'ordine deciso", FORMATI.length === 12 && FORMATI[0].nome === "Persona che parla" && FORMATI[11].nome === "Cartone a episodi");
prova("ne è attivo uno solo: Persona che parla", FORMATI.filter((f) => f.attivo).map((f) => f.id).join() === "persona-che-parla");
prova("Persona che parla ha il costo misurato: 1,02 €", formato("persona-che-parla").costoMisurato === 1.02);
prova("ogni formato ha la ricetta intera", FORMATI.every((f) => Object.values(f.ricetta).every((v) => v.length > 3)));
prova("ogni formato ha almeno una variante", FORMATI.every((f) => f.varianti.length > 0));
prova("un formato sconosciuto ricade sul primo", formato("boh").id === "persona-che-parla");
prova("nomi e id unici", new Set(FORMATI.map((f) => f.id)).size === 12 && new Set(FORMATI.map((f) => f.nome)).size === 12);

sezione("IL COPY PRIMA DELLE SCENE");
prova("2,2 parole al secondo: 11 parole sono 5 secondi", secondiDi("uno due tre quattro cinque sei sette otto nove dieci undici") === 5);
prova("una battuta corta vale almeno 2 secondi", secondiDi("Ciao.") === 2);
prova("minuti: 34 → 0:34, 75 → 1:15", minuti(34) === "0:34" && minuti(75) === "1:15");
{
  const b = dividi("Non hai sbagliato tu.\nTi hanno detto di trovare il prodotto.\nIl problema è il modello.\nGuarda la lezione gratuita.");
  prova("una riga per battuta, quando le righe ci sono", b.length === 4);
  prova("il primo blocco è il gancio, l'ultimo l'invito", b[0].blocco === "Gancio" && b[3].blocco === "L'invito");
  prova("il riepilogo conta battute e durata", riepilogo(b) === `4 battute · ${minuti(b.reduce((a, x) => a + x.secondi, 0))}`);
}
{
  const t = Array.from({ length: 12 }, (_, i) => `Questa è la frase numero ${i + 1}.`).join(" ");
  const b = dividi(t);
  prova("un testo su una riga si divide per frasi, in al massimo 6 blocchi", b.length === 6);
  prova("nessuna frase si perde", b.map((x) => x.testo).join(" ") === t);
}
prova("un testo vuoto non fa battute", dividi("   ").length === 0);
prova("«in tre mesi fatturi 10.000 €» è una promessa di guadagno", promessaDiGuadagno("In tre mesi fatturi 10.000 euro."));
prova("«5.000 € al mese» è una promessa di guadagno", promessaDiGuadagno("Arrivi a 5.000 € al mese."));
prova("«il problema è il modello» non lo è", !promessaDiGuadagno("Il problema non è il prodotto. È il modello."));
prova("troppo corto per il formato: lo dice coi minuti", (avvisoDurata(dividi("Ciao.\nCiao."), 20, 40) ?? "").includes("almeno 0:20"));
prova("nei secondi del formato: nessun avviso", avvisoDurata([{ blocco: "Gancio", testo: "x", secondi: 30 }], 20, 40) === null);

sezione("IL CONTO IN EURO");
prova("euro all'italiana", euro(1.02) === "1,02 €" && euro(12) === "12,00 €");
prova("sotto i 10 centesimi quattro cifre", euro(0.0165) === "0,0165 €");
prova("senza numero, una lineetta", euro(null) === "—" && euro(NaN) === "—");
const J = (id: number, scene_id: number | null, kind: string, status: string, est: number, act: number | null): RigaJob =>
  ({ id, scene_id, kind, model: "m", status, cost_estimate: est, cost_actual: act, created_at: "2026-12-05" });
prova("conta il costo vero se c'è", costoJob(J(1, 1, "video", "done", 0.5, 0.41)) === 0.41);
prova("un lavoro aperto pesa la sua stima", costoJob(J(1, 1, "video", "running", 0.5, null)) === 0.5);
prova("un lavoro fallito senza costo non pesa", costoJob(J(1, 1, "video", "error", 0.5, null)) === 0);
prova("i numeri dal database arrivano come testo: si leggono", costoJob({ ...J(1, 1, "video", "done", 0, null), cost_actual: "0.61" }) === 0.61);
{
  const c = contoAd([J(52, 1, "video", "done", 0.6, 0.61), J(53, 2, "video", "done", 0.4, 0.41), J(158, 2, "video", "done", 0.4, 0.41)]);
  prova("il totale somma tutto, scarti compresi: 1,43 €", c.totale === 1.43);
  prova("il rifacimento vecchio è uno scarto: 0,41 €", c.scarti === 0.41);
  prova("la scena 2 costa le sue due generazioni", c.perScena.get(2) === 0.82);
  prova("rifare la scena 2 non tocca il conto della scena 1", c.perScena.get(1) === 0.61);
}
prova("la stima del catalogo (10 s) si scala sui secondi, per eccesso", stimaSuiSecondi(0.46, 15) === 0.69 && stimaSuiSecondi(0.46, 7) === 0.33);

sezione("UNA CLIP ALLA VOLTA (REGOLA 4)");
const S = (o: Partial<ScenaUI>): ScenaUI => ({ id: 1, idx: 0, speech: "x", prompt: null, direttive: null, duration_s: 8, start_image_url: null, video_url: null, audio_url: null, status: "draft", error: null, ...o });
prova("senza niente: da fare", statoDi(S({})) === "da_fare");
prova("col fotogramma: fotogramma pronto", statoDi(S({ start_image_url: "u" })) === "frame");
prova("con la clip: pronta", statoDi(S({ start_image_url: "u", video_url: "v", status: "done" })) === "pronta");
prova("mentre genera: in lavorazione, anche se una clip vecchia c'è", statoDi(S({ video_url: "v", status: "generating" })) === "in_corso");
prova("la clip senza fotogramma non si può fare, e dice perché", (azioni(S({})).find((a) => a.id === "video")!.motivo ?? "").includes("fotogramma"));
prova("mentre genera non si rilancia niente", azioni(S({ status: "generating" })).every((a) => a.motivo));
prova("cambiare la battuta non spende", azioni(S({})).find((a) => a.id === "battuta")!.spende === false);
prova("con la clip, il bottone dice «Rifai la clip»", azioni(S({ start_image_url: "u", video_url: "v" })).find((a) => a.id === "video")!.etichetta === "Rifai la clip");
{
  const a = avanzamento([S({ id: 1, video_url: "v" }), S({ id: 2 })]);
  prova("avanzamento: 1 su 2, non tutte", a.pronte === 1 && a.totale === 2 && !a.tutte);
  prova("nessuna scena non è «tutte pronte»", !avanzamento([]).tutte);
}

sezione("IL PERCORSO GUIDATO: UN PASSO ALLA VOLTA (REGOLA 6)");
{
  let s: StatoGuida = iniziale();
  prova("si parte dal passo 1, con il video consigliato", s.passo === 0 && s.partenza === "video");
  prova("senza video non si va avanti, e lo dice", blocco(s) === "Carica il video di partenza." && muovi(s, { t: "avanti" }).passo === 0);
  s = muovi(s, { t: "video", video: { nome: "ad.mp4", path: "brand/x/ad.mp4" }, trascrizione: "Prima frase del gancio, molto chiara e diretta.\nSeconda frase che spiega il problema vero di chi guarda.\nTerza frase con la prova concreta di uno studente che ce l'ha fatta.\nQuarta frase che chiude e invita alla lezione gratuita di domenica." });
  s = muovi(s, { t: "avanti" });
  prova("col video si passa al formato", s.passo === 1);
  const fermo = muovi(s, { t: "formato", formato: "podcast" });
  prova("un formato non ancora attivo non fa andare avanti", muovi(fermo, { t: "avanti" }).passo === 1 && (blocco(fermo) ?? "").includes("arriva dopo"));
  s = muovi(s, { t: "avanti" });
  prova("al copy, le battute nascono dalla trascrizione", s.passo === 2 && s.battute.length === 4);
  const corto = muovi(s, { t: "battuta", i: 0, testo: "" });
  prova("una battuta vuota ferma il passo", (blocco(corto) ?? "").includes("vuota"));
  s = muovi(s, { t: "battuta", i: 1, testo: "Ti hanno detto che basta trovare il prodotto vincente, ma il problema vero è il modello di business con cui lavori ogni giorno da solo." });
  prova("cambiare una battuta ricalcola solo i suoi secondi", s.battute[1].secondi === secondiDi(s.battute[1].testo) && s.battute[0].testo.startsWith("Prima"));
  const giro = muovi(muovi(s, { t: "indietro" }), { t: "avanti" });
  prova("tornare indietro e avanti non riscrive il copy cambiato", giro.battute[1].testo === s.battute[1].testo);
  if (!blocco(s)) {
    s = muovi(s, { t: "avanti" });
    prova("al passo 4 manca ancora la scelta", s.passo === 3 && (blocco(s) ?? "").startsWith("Scegli"));
    for (const c of formato(s.formato).controlli) s = muovi(s, { t: "scelta", id: c.id, valore: c.opzioni[0] });
    prova("senza nome non si crea", blocco(s) === "Dai un nome all'ad.");
    s = muovi(s, { t: "nome", nome: "SDM · persona che parla" });
    prova("con tutte le scelte e il nome si può creare", blocco(s) === null);
    const r = richiesta(s);
    prova("la richiesta porta formato, battute e scelte", r.formato === "persona-che-parla" && r.battute.length === 4 && Object.keys(r.scelte).length === 4 && r.video_path === "brand/x/ad.mp4");
    prova("i riassunti a sinistra dicono le scelte", riassunti(s)[0] === "ad.mp4" && riassunti(s)[2].startsWith("4 battute"));
  } else {
    prova(`il copy della prova sta nei secondi (${blocco(s)})`, false);
  }
  prova("«vai» avanti non salta un passo bloccato", muovi(iniziale(), { t: "vai", passo: 3 }).passo === 0);
  prova("«vai» indietro funziona sempre", muovi({ ...iniziale(), passo: 2 }, { t: "vai", passo: 0 }).passo === 0);
  prova("dal copione: si divide il testo incollato", muovi(muovi(muovi(iniziale(), { t: "partenza", partenza: "copione" }), { t: "testo", testo: "Uno due tre.\nQuattro cinque." }), { t: "avanti" }).passo === 1);
}


sezione("DAL PERCORSO ALL'AD: IL SERVER NON SI FIDA");
{
  const buona = {
    nome: "SDM · prova", formato: "persona-che-parla", variante: "Ripresa unica", partenza: "video",
    video_path: "upload/max/abc.mp4", angolo: "Il modello è sbagliato",
    battute: [{ blocco: "Gancio", testo: "Non hai sbagliato tu." }, { blocco: "L'invito", testo: "Guarda la lezione gratuita." }],
    scelte: { volto: "avatar:7", vestito: "Polo blu", luogo: "Ufficio, scrivania", inquadratura: "Mezzo busto" },
  };
  const r = preparaAd(buona, "max");
  prova("una richiesta buona passa", r.ok);
  if (r.ok) {
    prova("una scena per battuta, nell'ordine", r.ad.scene.length === 2 && r.ad.scene[0].idx === 0 && r.ad.scene[1].speech === "Guarda la lezione gratuita.");
    prova("il volto «avatar:7» diventa l'avatar 7", r.ad.avatarId === 7);
    prova("chi e dove vanno uguali su ogni scena", r.ad.scene.every((s) => s.direttive === r.ad.scene[0].direttive) && (r.ad.scene[0].direttive ?? "").includes("Luogo: Ufficio, scrivania"));
    prova("le scelte restano sull'ad", r.ad.wizzad.scelte.vestito === "Polo blu" && r.ad.wizzad.formato === "persona-che-parla");
    prova("ogni scena fra 2 e 15 secondi", r.ad.scene.every((s) => s.duration_s >= 2 && s.duration_s <= 15));
  }
  prova("il video di un altro progetto si rifiuta", !preparaAd({ ...buona, video_path: "upload/altro/abc.mp4" }, "max").ok);
  prova("un percorso con «..» si rifiuta", !pathDelBrand("upload/max/../altro/x.mp4", "max"));
  prova("un formato non attivo si rifiuta anche dal server", !preparaAd({ ...buona, formato: "podcast" }, "max").ok);
  prova("un formato inventato si rifiuta", !preparaAd({ ...buona, formato: "boh" }, "max").ok);
  prova("una battuta vuota si rifiuta", !preparaAd({ ...buona, battute: [{ blocco: "x", testo: " " }] }, "max").ok);
  prova("senza una scelta del passo 4 si rifiuta", !preparaAd({ ...buona, scelte: { volto: "avatar:7" } }, "max").ok);
  prova("senza nome si rifiuta", !preparaAd({ ...buona, nome: "" }, "max").ok);
  prova("un volto scritto a parole non inventa un avatar", (() => { const x = preparaAd({ ...buona, scelte: { ...buona.scelte, volto: "Un avatar" } }, "max"); return x.ok && x.ad.avatarId === null; })());
}

sezione("LA LIBRERIA");
{
  const V = [
    { id: 1, tipologia: "talking_head", source: "upload", titolo: "Max alla scrivania", copione: "Il problema è il modello", luogo: "Ufficio" },
    { id: 2, tipologia: "broll", source: "generated", titolo: "Pacchi sul tavolo", copione: null, luogo: "Magazzino" },
    { id: 3, tipologia: null, source: "reference", titolo: "Ad concorrente", copione: null, luogo: null },
  ];
  prova("una clip senza tipologia va in «Da classificare»", cartellaDi(null) === "da_classificare" && cartellaDi("boh") === "da_classificare");
  prova("ogni cartella ha un nome", CARTELLE.every((c) => c.nome.length > 2) && CARTELLE.some((c) => c.id === "da_classificare"));
  prova("il caricato è girato, il generato è IA, il riferimento è solo studio", origineDi("upload") === "girato" && origineDi("generated") === "ia" && origineDi("reference") === "studio");
  prova("filtro per cartella", filtra(V, { cartella: "broll", origine: "tutte", q: "" }).map((x) => x.id).join() === "2");
  prova("filtro per origine", filtra(V, { cartella: "tutte", origine: "girato", q: "" }).map((x) => x.id).join() === "1");
  prova("la ricerca legge anche il copione", filtra(V, { cartella: "tutte", origine: "tutte", q: "MODELLO" }).map((x) => x.id).join() === "1");
  prova("durata: 12,4 s → 0:12", durata(12.4) === "0:12" && durata(null) === "");
}

console.log(`\n${ok} passate, ${ko} fallite`);
process.exit(ko ? 1 : 0);
