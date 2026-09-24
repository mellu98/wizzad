// La caccia agli angoli: le famiglie da coprire, e il controllo dei numeri.
//
// File PURO — prove in `scripts/prova-angoli-conti.ts`.
//
// La sezione «angle» della Bibbia si compilava da quello che la landing già
// dice: un angolo che la pagina non usa non usciva mai. Per un bite
// anti-bruxismo il più forte era proprio uno di quelli — «il bite del
// dentista costa dieci volte tanto» — e restava una riga fra quattordici.
//
// Qui stanno due cose che non devono dipendere da un modello:
//
//  1. le FAMIGLIE di angoli da coprire sempre. Un modello a cui si chiede
//     «trova angoli» torna ai tre che conosce; una lista di famiglie gli
//     dice dove guardare, e la copertura si conta invece di sperarla;
//  2. il CONTROLLO dei rapporti. «Dieci volte meno» è matematica: se accanto
//     ci sono 450 € e 44,90 € il conto torna, se ci sono 400 € e 54,90 € no.
//     Un rapporto sbagliato in un'ad è una pratica commerciale ingannevole,
//     e il modello lo sbaglia volentieri perché «dieci» suona meglio di sette.

export type Consapevolezza = "ignaro" | "problema" | "soluzione" | "prodotto" | "pronto";

export type Famiglia = {
  id: string;
  nome: string;
  /** la domanda che il ricercatore si fa per trovarne uno */
  domanda: string;
  /** un esempio della forma, non del contenuto */
  forma: string;
  /** cosa serve per poterlo mandare in onda */
  prova: string;
  consapevolezza: Consapevolezza[];
};

export const FAMIGLIE: Famiglia[] = [
  {
    id: "prezzo-professionale", nome: "Il professionista costa X volte tanto",
    domanda: "Qual è l'alternativa professionale o «seria» (dentista, clinica, centro, specialista) e quanto costa, in euro, rispetto a noi?",
    forma: "«Il [professionista]: 450 € e tre settimane. Questo: 45 € e arriva dopodomani.» — con il rapporto scritto (dieci volte meno).",
    prova: "prezzi pubblici dell'alternativa, con la fonte, scritti come «costo indicativo»; il confronto deve reggere sul primo acquisto e sul tempo, non su un anno se il nostro è un consumabile",
    consapevolezza: ["soluzione", "prodotto"],
  },
  {
    id: "prova-prima", nome: "Prova prima di investire",
    domanda: "Chi sta per spendere tanto sull'alternativa cara ha paura di sbagliare: possiamo essere il modo economico di scoprire se la soluzione fa per lui?",
    forma: "«Prima di spendere 450 €, scopri con 45 € se fa per te.»",
    prova: "garanzia o prova con rimborso, pagamento alla consegna",
    consapevolezza: ["soluzione"],
  },
  {
    id: "tempo", nome: "Stanotte contro fra tre settimane",
    domanda: "Quanto si aspetta con l'alternativa (appuntamento, produzione, spedizione) e quanto con noi?",
    forma: "«Hai l'appuntamento fra tre settimane. E stanotte?»",
    prova: "tempi di consegna dichiarati, tempi tipici dell'alternativa con fonte",
    consapevolezza: ["prodotto", "pronto"],
  },
  {
    id: "costo-inazione", nome: "Quanto costa non fare niente",
    domanda: "Che danno cresce se il problema resta, e quanto costa ripararlo a ogni gradino?",
    forma: "«La domanda non è se ti costerà, è a quale gradino ti fermi»: gradino per gradino, con le cifre.",
    prova: "costi indicativi delle riparazioni con fonte; niente promesse di prevenzione",
    consapevolezza: ["problema"],
  },
  {
    id: "proteggi-investimento", nome: "Proteggi quello che hai già pagato",
    domanda: "Il cliente ha già speso qualcosa che il problema mette a rischio?",
    forma: "«Hai speso 1.200 € di capsule. Stanotte le stringi.»",
    prova: "fonte che collega il problema al danno di quell'investimento",
    consapevolezza: ["prodotto"],
  },
  {
    id: "problema-nascosto", nome: "Il sintomo che non collega al problema",
    domanda: "Quale fastidio quotidiano ha la stessa causa ma il cliente lo attribuisce ad altro?",
    forma: "«Pensava fosse il cuscino. Erano i denti.» — racconto, mai «tu hai».",
    prova: "fonte sul collegamento; nessuna promessa sul sintomo",
    consapevolezza: ["ignaro"],
  },
  {
    id: "chi-lo-vive", nome: "Chi lo subisce accanto",
    domanda: "Chi vive il problema senza averlo (partner, figli, colleghi), e compra al suo posto?",
    forma: "«Lo senti ogni notte. Lui no.»",
    prova: "recensioni o forum in cui compra un'altra persona",
    consapevolezza: ["problema", "soluzione"],
  },
  {
    id: "soluzione-fallita", nome: "Quello che hai già provato",
    domanda: "Cosa ha già provato, e qual è il limite tecnico di ognuna (non «è peggio»: cosa non fa)?",
    forma: "«L'ho bollito, l'ho morso storto, l'ho buttato.»",
    prova: "recensioni negative delle alternative, con la fonte",
    consapevolezza: ["soluzione"],
  },
  {
    id: "meccanismo", nome: "Il meccanismo controintuitivo",
    domanda: "Cosa fa davvero il prodotto che il cliente non si aspetta, e che spiega perché le altre soluzioni deludono?",
    forma: "«Non ti fa smettere. Si mette in mezzo.»",
    prova: "descrizione tecnica del prodotto; niente claim terapeutici",
    consapevolezza: ["problema", "soluzione"],
  },
  {
    id: "costo-unitario", nome: "Il prezzo per uso",
    domanda: "Quanto costa a notte, a giorno, a uso — con la durata vera?",
    forma: "«Meno di un caffè a notte.»",
    prova: "durata reale del prodotto: senza, l'angolo non si usa",
    consapevolezza: ["prodotto", "pronto"],
  },
  {
    id: "stagione", nome: "Il momento dell'anno",
    domanda: "Quando il problema torna o peggiora (rientro, inverno, esami, feste)?",
    forma: "«Le ferie sono finite e la mascella lo sa.»",
    prova: "stagionalità delle ricerche o del problema",
    consapevolezza: ["problema", "prodotto"],
  },
  {
    id: "onesta", nome: "Dire cosa non fa",
    domanda: "Qual è il limite che nessun concorrente ammette, e che noi possiamo dire per primi?",
    forma: "«Nessun bite ti fa smettere. Nemmeno quello da 450 €.»",
    prova: "il limite deve essere vero anche per i concorrenti",
    consapevolezza: ["soluzione", "prodotto"],
  },
  {
    id: "nemico", nome: "Il nemico comune",
    domanda: "Chi o cosa ha interesse a lasciare il cliente dov'è (un mito, un'abitudine, un modo di vendere del settore)?",
    forma: "«Ti hanno detto che è lo stress e che passa.»",
    prova: "il mito deve essere diffuso e verificabile, mai un attacco a una persona",
    consapevolezza: ["problema", "soluzione"],
  },
  {
    id: "identita", nome: "Chi sei",
    domanda: "In che gruppo si riconosce chi compra (mestiere, fase di vita, abitudine)?",
    forma: "«Per chi lavora anche quando dorme.»",
    prova: "avatar e linguaggio della Bibbia; mai attributi personali di salute",
    consapevolezza: ["problema"],
  },
];

export const famiglia = (id: string): Famiglia | null => FAMIGLIE.find((f) => f.id === id) ?? null;

/** Le famiglie citate in un testo col tag «[famiglia: id]». */
export function famiglieCitate(testo: string): Set<string> {
  const trovate = new Set<string>();
  for (const m of (testo ?? "").matchAll(/\[famiglia:\s*([a-z-]+)\s*\]/gi)) {
    const id = m[1].toLowerCase();
    if (famiglia(id)) trovate.add(id);
  }
  return trovate;
}

/** Quali famiglie il banco copre già, e quali mancano (nell'ordine del catalogo). */
export function copertura(testo: string): { presenti: string[]; mancanti: string[] } {
  const c = famiglieCitate(testo);
  return {
    presenti: FAMIGLIE.filter((f) => c.has(f.id)).map((f) => f.id),
    mancanti: FAMIGLIE.filter((f) => !c.has(f.id)).map((f) => f.id),
  };
}

const NUMERI_IN_LETTERE: Record<string, number> = {
  due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
  undici: 11, dodici: 12, quindici: 15, venti: 20, trenta: 30, cento: 100,
};

/** «1.300», «44,90», «450» → numero. */
function euro(s: string): number {
  return Number(s.replace(/\./g, "").replace(",", "."));
}

/** Gli importi in euro di una riga («450 €», «€ 44,90», «44,90€», «450 euro»). */
export function importi(riga: string): number[] {
  const out: number[] = [];
  const re = /(?:€\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?))|(?:(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*(?:€|euro\b))/gi;
  for (const m of riga.matchAll(re)) {
    const v = euro(m[1] ?? m[2]);
    if (Number.isFinite(v) && v > 0) out.push(v);
  }
  return out;
}

/** Tolleranza sul rapporto: «dieci volte» regge da 8,5 a 11,5. */
export const TOLLERANZA_RAPPORTO = 0.15;

export type Rilievo = { riga: string; dichiarato: number; calcolato: number | null; motivo: string };

/**
 * Le righe che dichiarano «N volte meno/più» e il cui conto non torna con gli
 * importi scritti accanto. Una riga senza due importi non si giudica qui: si
 * segnala, perché un rapporto senza i numeri che lo reggono non va in onda.
 */
export function controllaRapporti(testo: string): Rilievo[] {
  const rilievi: Rilievo[] = [];
  for (const riga of (testo ?? "").split("\n")) {
    const m = riga.match(/\b(\d+(?:,\d+)?|[a-zà]+)\s+volte\s+(?:meno|più|di più|tanto|in meno)\b/i);
    if (!m) continue;
    const grezzo = m[1].toLowerCase();
    const dichiarato = /^\d/.test(grezzo) ? euro(grezzo) : NUMERI_IN_LETTERE[grezzo];
    if (!dichiarato) continue;
    const valori = importi(riga);
    if (valori.length < 2) {
      rilievi.push({ riga: riga.trim(), dichiarato, calcolato: null, motivo: "rapporto senza i due importi accanto: scrivili, o il rapporto non si può verificare" });
      continue;
    }
    const calcolato = Math.max(...valori) / Math.min(...valori);
    if (Math.abs(calcolato - dichiarato) / dichiarato > TOLLERANZA_RAPPORTO) {
      rilievi.push({
        riga: riga.trim(), dichiarato, calcolato: Math.round(calcolato * 10) / 10,
        motivo: `dichiara ${dichiarato} volte ma gli importi danno ${(Math.round(calcolato * 10) / 10).toString().replace(".", ",")}`,
      });
    }
  }
  return rilievi;
}
