// La struttura della Bibbia, adattata a che cosa vende il brand.
//
// Un e-commerce ha materiali, misure e contenuto della confezione; un
// infobusiness ha un metodo, dei moduli e dei risultati; un personal brand ha
// una storia e dei lead magnet; un prodotto digitale ha licenze e
// aggiornamenti. Dare a tutti le stesse caselle significa chiederne otto vuote
// a ognuno — e una Bibbia piena di caselle vuote non si compila, si abbandona.
//
// Due livelli:
//   - il TRONCO (nessun `tipi`): vale per chiunque venda qualcosa. Ci sta
//     l'AVATAR, che è comune di proposito: chi compra viene prima di cosa si
//     vende, e nessun tipo di business ne è esente;
//   - i RAMI (`tipi: [...]`): compaiono solo per chi ne ha bisogno.
//
// Le sezioni del tronco sono quelle già seminate dal trigger su `brands`
// (migration 0095). I rami nascono quando servono, con `assicuraStruttura`.
//
// Solo dati: questo file attraversa il confine client/server.

import { FAMIGLIE } from "@/lib/bibbia/angoli-conti";

export type SezioneBibbia = {
  /** gruppo/slug, la chiave naturale della riga in bibbia_sections */
  path: string;
  titolo: string;
  /** cosa ci va scritto, detto a chi la compila a mano */
  hint: string;
  /** la chiave nel tool AI: corta, senza trattini */
  chiave: string;
  /** l'istruzione all'AI quando compila dalle fonti */
  descrizione: string;
  /** i tipi di attività che hanno questa sezione. Assente = tutti. */
  tipi?: string[];
  /** true se fa parte della ricerca profonda sull'avatar */
  deep?: boolean;
  /**
   * true se questa sezione la scrive SOLO una persona.
   *
   * Non e' prudenza generica: vale per i dati canonici, che sono numeri
   * verificabili. Farli scrivere a un modello leggendo una landing produce
   * numeri plausibili — ed e' esattamente il caso peggiore, perche' poi ogni
   * ad li cita come se fossero veri.
   */
  soloUmano?: boolean;
};

export const gruppoDi = (path: string) => path.split("/")[0];

// ── Il tronco ──────────────────────────────────────────────────────────────
const TRONCO: SezioneBibbia[] = [
  {
    path: "00-brand-core/brand-core", titolo: "Brand core", chiave: "brand_core",
    hint: "Chi sei, come parli, cosa ti distingue.",
    descrizione: "Identità e posizionamento: che promessa fa, con che tono parla, cosa lo distingue. Se c'è una fonte di tipo SITO, l'identità si ricava soprattutto da lì.",
  },
  {
    path: "01-product/benefici", titolo: "Benefici", chiave: "benefici",
    hint: "Cosa ottiene chi compra, come lo vive lui.",
    descrizione: "I benefici promessi, ognuno come lo vive il cliente. Solo quelli scritti, senza aggiungerne.",
  },
  {
    path: "02-avatar/avatar", titolo: "Avatar", chiave: "avatar",
    hint: "Chi compra: età, situazione, contesto di vita.",
    descrizione: "A chi parlano le pagine: età, lavoro, situazione familiare ed economica, contesto di vita del cliente tipo, per come lo ritraggono o gli si rivolgono.",
  },
  {
    path: "02-avatar/pain-points", titolo: "Pain points", chiave: "pain_points",
    hint: "I problemi che sente, con le sue parole.",
    descrizione: "I problemi e i fastidi nominati o mostrati: le scene di dolore quotidiano usate per farsi riconoscere.",
  },
  {
    path: "02-avatar/gap-emotivo", titolo: "Gap emotivo", chiave: "gap_emotivo",
    hint: "Da che stato parte, a che stato vuole arrivare.",
    descrizione: "La distanza emotiva fra il prima e il dopo raccontata: da che stato si parte, a che stato si promette di arrivare.",
  },
  {
    path: "04-strategia/angle", titolo: "Angle", chiave: "angle",
    hint: "Le leve con cui attacchi, una per riga.",
    descrizione: `Gli angoli di comunicazione usati, come elenco puntato: ogni leva distinta con cui si attacca (una per riga, con -), ognuna col tag della sua famiglia [famiglia: id] scelto fra: ${FAMIGLIE.map((f) => f.id).join(", ")}. Un confronto di prezzo porta entrambe le cifre sulla stessa riga.`,
  },
  {
    path: "04-strategia/landing", titolo: "Landing", chiave: "landing",
    hint: "Com'è costruita la pagina che vende.",
    descrizione: "La struttura della pagina di vendita: in che ordine arrivano le sezioni (hook, prova, offerta…), che offerta fa, che garanzie e che CTA usa. Più l'URL.",
  },
];

// ── L'avatar in profondità: vale per TUTTI ─────────────────────────────────
//
// «Chi compra» in tre righe è un identikit, non una ricerca. Queste sono le
// domande che cambiano il copy: cosa crede oggi, con che parole lo dice, cosa
// gli ha già fatto perdere fiducia, cosa scatena l'acquisto. Si compilano
// dalle fonti quando ci sono, e dalla ricerca profonda quando la chiedi.
const AVATAR_DEEP: SezioneBibbia[] = [
  {
    path: "02-avatar/giornata", titolo: "Giornata tipo", chiave: "giornata", deep: true,
    hint: "Dove il problema lo tocca davvero, ora per ora.",
    descrizione: "La giornata del cliente tipo e i MOMENTI precisi in cui il problema si presenta: quando, dove, con chi. Servono scene girabili, non aggettivi.",
  },
  {
    path: "02-avatar/credenze", titolo: "Credenze", chiave: "credenze", deep: true,
    hint: "Cosa crede oggi, e cosa deve credere per comprare.",
    descrizione: "Cosa il cliente crede OGGI del problema e delle soluzioni (anche le convinzioni sbagliate), e la credenza che deve avere PRIMA dell'offerta perché comprare abbia senso.",
  },
  {
    path: "02-avatar/obiezioni", titolo: "Obiezioni", chiave: "obiezioni", deep: true,
    hint: "Perché dice di no, in ordine di frequenza.",
    descrizione: "Le obiezioni reali all'acquisto in ordine di peso (prezzo, tempo, sfiducia, «non fa per me», «l'ho già provato»), ognuna con la ragione vera che ci sta sotto.",
  },
  {
    path: "02-avatar/linguaggio", titolo: "Le sue parole", chiave: "linguaggio", deep: true,
    hint: "Come descrive il problema lui, non tu.",
    descrizione: "Le PAROLE ESATTE con cui il cliente descrive il problema e il risultato desiderato: frasi da recensioni, forum, commenti. Riportate testuali, mai ripulite in aziendalese.",
  },
  {
    path: "02-avatar/dove", titolo: "Dove sta", chiave: "dove", deep: true,
    hint: "Che feed guarda, chi segue, di chi si fida.",
    descrizione: "Dove il cliente passa il tempo online e di chi si fida: piattaforme, community, tipi di creator e formati che consuma. Serve a scegliere il formato dell'ad, non a fare targeting.",
  },
  {
    path: "02-avatar/trigger", titolo: "Trigger d'acquisto", chiave: "trigger", deep: true,
    hint: "L'evento che lo fa muovere adesso.",
    descrizione: "Gli eventi scatenanti che spingono a comprare ORA invece che «un giorno»: cosa è successo poco prima dell'acquisto. Concreti e databili, non stati d'animo.",
  },
  {
    path: "02-avatar/gia-provato", titolo: "Cosa ha già provato", chiave: "gia_provato", deep: true,
    hint: "Le soluzioni fallite e perché lo hanno deluso.",
    descrizione: "Le alternative che il cliente ha già provato e perché non hanno funzionato — il limite tecnico di ognuna, non il giudizio. È il materiale della sezione «soluzioni fallite» di ogni ad.",
  },
];

// ── I rami, per tipo ───────────────────────────────────────────────────────
const FISICO = ["ecommerce"];
const FORMAZIONE = ["infobusiness", "personal-brand"];
const DIGITALE = ["digitale", "infobusiness"];

const RAMI: SezioneBibbia[] = [
  // e-commerce: l'oggetto vero
  {
    path: "01-product/caratteristiche", titolo: "Caratteristiche", chiave: "caratteristiche", tipi: FISICO,
    hint: "Materiali, misure, funzionamento, contenuto della confezione.",
    descrizione: "Le caratteristiche CONCRETE del prodotto dichiarate nelle pagine: materiali, misure, funzionamento, cosa c'è nella confezione.",
  },
  {
    path: "01-product/fonte-prodotto", titolo: "Fonte prodotto", chiave: "fonte_prodotto", tipi: FISICO,
    hint: "Fornitore, costo, tempi di consegna.",
    descrizione: "Da dove arriva il prodotto se la pagina lo dichiara: origine, produzione, tempi di spedizione, resi.",
  },

  // formazione e servizi: il metodo è il prodotto
  {
    path: "01-product/metodo", titolo: "Il metodo", chiave: "metodo", tipi: [...FORMAZIONE, "digitale"],
    hint: "Il meccanismo unico: come si ottiene il risultato, passo per passo.",
    descrizione: "Il METODO con un nome e dei passi: come si ottiene il risultato e perché funziona dove le alternative si fermano. È il meccanismo unico — senza, resta «funziona meglio», che non è un argomento.",
  },
  {
    path: "01-product/programma", titolo: "Cosa include", chiave: "programma", tipi: [...FORMAZIONE, "digitale"],
    hint: "Moduli, durata, formato, cosa si porta a casa.",
    descrizione: "Cosa comprende l'offerta: moduli o fasi, durata, formato (video, live, 1-a-1, community), materiali, cosa resta a chi compra.",
  },
  {
    path: "01-product/risultati", titolo: "Risultati e prove", chiave: "risultati", tipi: [...FORMAZIONE, "digitale"],
    hint: "Casi reali, numeri dichiarati, percorso di chi ce l'ha fatta.",
    descrizione: "I risultati dichiarati e le prove portate: casi con nome e numero, testimonianze, percorso e tempi di chi ha già fatto il percorso. SOLO quelli scritti nelle pagine — mai inventati.",
  },
  {
    path: "01-product/autorita", titolo: "Autorità", chiave: "autorita", tipi: FORMAZIONE,
    hint: "Perché dovrebbero ascoltare proprio te.",
    descrizione: "Da dove viene la credibilità di chi insegna: percorso, numeri propri, riconoscimenti, anni di mestiere, cosa ha costruito. Solo ciò che le pagine sostengono.",
  },

  // personal brand: la persona è il prodotto
  {
    path: "00-brand-core/storia", titolo: "La tua storia", chiave: "storia", tipi: ["personal-brand"],
    hint: "Da dove vieni: il punto di partenza in cui il pubblico si riconosce.",
    descrizione: "La storia personale come viene raccontata: il punto di partenza (in cui il pubblico si riconosce), la svolta, dove si è arrivati. È l'asse di ogni ad in prima persona.",
  },
  {
    path: "05-art-direction/presenza", titolo: "Presenza e formati", chiave: "presenza", tipi: ["personal-brand"],
    hint: "Come ti presenti: look, ambienti, formati ricorrenti.",
    descrizione: "Come la persona si presenta: look ricorrente, ambienti in cui si riprende, formati che usa (parlato a camera, vlog, podcast), e i tratti visivi che la rendono riconoscibile.",
  },

  // lead magnet: chi cattura contatti prima di vendere
  {
    path: "04-strategia/lead-magnet", titolo: "Lead magnet", chiave: "lead_magnet",
    tipi: [...FORMAZIONE, "digitale"],
    hint: "Cosa regali per avere il contatto, e cosa promette.",
    descrizione: "I lead magnet offerti: che cosa sono (guida, webinar, lezione gratuita, checklist, prova), che promessa fanno, a chi si rivolgono e cosa chiedono in cambio. Se la pagina è essa stessa un lead magnet, dillo.",
  },

  // prodotti digitali: quello che si compra e si scarica
  {
    path: "01-product/licenze", titolo: "Licenze e aggiornamenti", chiave: "licenze", tipi: DIGITALE,
    hint: "Cosa si compra davvero: uso, aggiornamenti, supporto.",
    descrizione: "Cosa comprende l'acquisto di un prodotto digitale: tipo di licenza o abbonamento, su quanti dispositivi o progetti, aggiornamenti inclusi, supporto, politica di rimborso.",
  },
  // ── Le tre che il catalogo non nominava ─────────────────────────────────
  // Esistevano come righe nel database e si compilavano da `/bibbia`, ma senza
  // hint, senza posto nell'ordine e fuori da ogni percorso guidato. Sono anche
  // tre delle otto sezioni senza cui il copy si scrive al buio.
  {
    path: "06-base-dati/dati-canonici", titolo: "I numeri veri", chiave: "daticanonici",
    soloUmano: true,
    hint: "I numeri che puoi dimostrare: durata della prova, quantita' nella confezione, prezzo, tempi di consegna, percentuali con la fonte accanto. Uno per riga. Se un numero non lo puoi provare, non scriverlo qui.",
    descrizione: "NON compilare questa sezione automaticamente: contiene i numeri che ogni ad citera' come veri, e vanno verificati da una persona.",
  },
  {
    path: "05-art-direction/cosa-non-fare", titolo: "Cosa non fare", chiave: "cosanonfare",
    hint: "I divieti del brand: parole che non usate mai, promesse che non fate, toni che non vi appartengono, confronti che non volete. Uno per riga.",
    descrizione: "Ricava dai materiali del brand cosa NON viene mai detto o mostrato: registri assenti, promesse che il brand evita, confronti che non fa. Non inventare divieti: scrivi solo quelli deducibili dalle fonti.",
  },
  {
    path: "05-art-direction/compliance", titolo: "Compliance", chiave: "compliance",
    hint: "Cosa non si puo' affermare nella tua categoria senza farsi bloccare o denunciare: claim sanitari, promesse di guadagno, prima/dopo, garanzie di risultato.",
    descrizione: "Elenca i limiti pubblicitari della categoria di questo brand: quali affermazioni sono vietate o rischiose sulle piattaforme, e con quale formulazione si dicono le stesse cose in modo ammesso.",
  },
];

/** Tutte le sezioni previste per un tipo di attività. */
export function sezioniPerTipo(tipo: string | null | undefined): SezioneBibbia[] {
  const t = tipo ?? "";
  const vale = (s: SezioneBibbia) => !s.tipi || s.tipi.includes(t);
  // Chi non ha ancora detto cosa fa (o «sto provando») riceve il tronco più i
  // rami del commercio: è la forma più comune, e si riadatta appena sceglie.
  const fallback = (s: SezioneBibbia) => !s.tipi || s.tipi.includes("ecommerce");
  const filtro = ["ecommerce", "infobusiness", "personal-brand", "digitale", "agenzia"].includes(t) ? vale : fallback;
  return [...TRONCO, ...AVATAR_DEEP, ...RAMI].filter(filtro);
}

/**
 * Le sezioni che si compilano dalle fonti: tutte tranne la ricerca profonda e
 * quelle che deve scrivere una persona.
 */
export const sezioniDaFonti = (tipo: string | null | undefined) =>
  sezioniPerTipo(tipo).filter((s) => !s.deep && !s.soloUmano);

/** Le sezioni della ricerca profonda sull'avatar. */
export const sezioniDeep = (tipo: string | null | undefined) =>
  sezioniPerTipo(tipo).filter((s) => s.deep && !s.soloUmano);

/**
 * Come si compila una sezione: dalle fonti, con la ricerca profonda, o solo a
 * mano.
 *
 * Serve al setup guidato: dire «ti mancano otto sezioni» senza dire quali si
 * riempiono da sole e' il modo di farne compilare zero.
 */
export function comeSiCompila(path: string): "fonti" | "profonda" | "persona" | null {
  const s = [...TRONCO, ...AVATAR_DEEP, ...RAMI].find((x) => x.path === path);
  if (!s) return null;
  if (s.soloUmano) return "persona";
  return s.deep ? "profonda" : "fonti";
}

/**
 * Una sezione NON è del tipo scelto?
 *
 * Vero solo per le sezioni che il catalogo assegna esplicitamente ad altri
 * tipi: «contenuto della confezione» per un corso, «moduli» per un
 * e-commerce. Le sezioni storiche che il catalogo non nomina (mercato,
 * funnel, regole visive, decisioni…) valgono per tutti e restano.
 *
 * Serve a mettere ordine, non a cancellare: una sezione non pertinente ma
 * COMPILATA resta visibile, in fondo e dichiarata. Il lavoro di qualcuno non
 * si nasconde perché ha cambiato un'etichetta.
 */
export function nonPertinente(path: string, tipo: string | null | undefined): boolean {
  const s = [...TRONCO, ...AVATAR_DEEP, ...RAMI].find((x) => x.path === path);
  if (!s || !s.tipi) return false;
  return !sezioniPerTipo(tipo).some((x) => x.path === path);
}
