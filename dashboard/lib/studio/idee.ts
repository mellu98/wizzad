// «Idee per la prossima ad»: cosa la home propone di fare, e in che ordine.
//
// File PURO — prove in `scripts/prova-idee.ts`.
//
// Due fonti, due domande diverse:
//
//  1. il BANCO ANGOLI della Bibbia (04-strategia/angle): «cosa dico?». Gli
//     angoli con la stella sono i più forti; ognuno porta la sua frase, già
//     scritta da ad, e il formato consigliato. La home ne mostra pochi — un
//     banco da quindici sulla prima pagina è un documento, non un'idea;
//  2. le ADS DEI CONCORRENTI nel Brandtracker: «cosa funziona già?». Si
//     ordinano per quanto sono PROVATE, non per quanto sono recenti: una che
//     gira da sei settimane paga l'account di chi la fa. Le nuove vengono
//     dopo, dichiarate come tali — sono un test in corso, non una prova.
//
// Il confine è quello di tutto il Brandtracker: dei diretti si ricrea il
// FORMATO, mai l'argomento; di un indiretto l'argomento è proprio il varco;
// di un riferimento si ruba il mestiere. La relazione viaggia con l'idea e
// arriva a Riadatta, dove decide cosa si può portare via.

import { famiglieCitate } from "@/lib/bibbia/angoli-conti";

export type IdeaAngolo = {
  nome: string;
  famiglia: string | null;
  frase: string | null;
  formato: string | null;
  forte: boolean;
};

const pulisci = (s: string) =>
  s.replace(/\[famiglia:[^\]]*\]/gi, "").replace(/\s+—\s+l'angolo principale/i, "").replace(/\s+/g, " ").trim();

/**
 * Gli angoli dal banco. Un angolo è un blocco che comincia con una riga
 * «★ 1. NOME [famiglia: …]» o «- [famiglia: …] NOME»: quello che segue fino al
 * blocco dopo è il suo corpo, da cui si prendono «La frase:» e «Formato:».
 * Le sezioni «SCARTATI» e «REGOLE» chiudono il banco: quello che sta sotto
 * non è un angolo da proporre.
 */
export function angoliDalBanco(testo: string): IdeaAngolo[] {
  const righe = (testo ?? "").split("\n");
  const out: IdeaAngolo[] = [];
  let cur: IdeaAngolo | null = null;
  let fermo = false;
  for (const grezza of righe) {
    const r = grezza.trim();
    if (/^(ANGOLI SCARTATI|SCARTATI E PERCHÉ|REGOLE CHE VALGONO|⚠ DA VERIFICARE)/i.test(r)) { fermo = true; continue; }
    if (/^(AGGIUNTE DEL|NUOVI ANGOLI)/i.test(r)) { fermo = false; continue; }
    if (fermo) continue;
    const testa = r.match(/^(★\s*)?\d+\.\s+(.+)$/) ?? r.match(/^-\s*(\[famiglia:[^\]]+\])\s*(.+)$/i);
    const haFamiglia = /\[famiglia:/i.test(r);
    if (testa && (haFamiglia || /^★/.test(r))) {
      if (cur) out.push(cur);
      const fam = [...famiglieCitate(r)][0] ?? null;
      cur = { nome: pulisci(r.replace(/^(★\s*)?\d+\.\s+/, "").replace(/^-\s*/, "")), famiglia: fam, frase: null, formato: null, forte: r.startsWith("★") };
      continue;
    }
    if (!cur) continue;
    const frase = r.match(/^-?\s*La frase(?:\s*\([^)]*\))?:\s*(.+)$/i);
    if (frase && !cur.frase) {
      const prima = frase[1].match(/«([^»]+)»/);
      cur.frase = (prima ? prima[1] : frase[1]).trim();
      continue;
    }
    const formato = r.match(/Formato(?: consigliato)?:\s*(.+)$/i);
    if (formato && !cur.formato) cur.formato = formato[1].replace(/\.$/, "").trim();
  }
  if (cur) out.push(cur);
  return out.filter((a) => a.nome.length > 2);
}

/** Quelli da mostrare: prima i più forti, poi l'ordine del banco. Mai due della stessa famiglia di fila. */
export function angoliDaProporre(angoli: IdeaAngolo[], quanti = 6): IdeaAngolo[] {
  const conFrase = angoli.filter((a) => a.frase);
  const ordinati = [...conFrase.filter((a) => a.forte), ...conFrase.filter((a) => !a.forte)];
  const scelti: IdeaAngolo[] = [];
  const famiglieViste = new Set<string>();
  for (const a of ordinati) {
    if (scelti.length >= quanti) break;
    if (a.famiglia && famiglieViste.has(a.famiglia)) continue;
    scelti.push(a);
    if (a.famiglia) famiglieViste.add(a.famiglia);
  }
  // Se le famiglie distinte non bastano, si completa con quelle già viste.
  for (const a of ordinati) {
    if (scelti.length >= quanti) break;
    if (!scelti.includes(a)) scelti.push(a);
  }
  return scelti;
}

export type AdRif = {
  id: number;
  relazione: string | null;
  giorni: number;
  certa: boolean;
  attiva: boolean;
  corpo: string | null;
  url: string | null;
};

/**
 * Le ads dei concorrenti da ricreare, in ordine di quanto sono PROVATE.
 *
 * Prima quelle attive che reggono (≥ `regge` giorni), le più longeve in
 * testa; poi le attive giovani (test in corso); le spente solo se hanno
 * girato a lungo (hanno pagato finché sono state in aria). Un'ad senza né
 * copy né immagine non si propone: non c'è niente da ricreare.
 */
export function adsDaRicreare<T extends AdRif>(ads: T[], regge = 14, quanti = 6): T[] {
  const utili = ads.filter((a) => (a.corpo ?? "").trim().length > 0 || !!a.url);
  const provate = utili.filter((a) => a.attiva && a.giorni >= regge).sort((a, b) => b.giorni - a.giorni);
  const giovani = utili.filter((a) => a.attiva && a.giorni < regge).sort((a, b) => b.giorni - a.giorni);
  const spenteLunghe = utili.filter((a) => !a.attiva && a.giorni >= regge).sort((a, b) => b.giorni - a.giorni);
  return [...provate, ...giovani, ...spenteLunghe].slice(0, quanti);
}

/** Cosa si può portare via da un'ad, secondo la relazione (la regola di Riadatta). */
export function cosaPortareVia(relazione: string | null): string {
  if (relazione === "diretto") return "il formato e la struttura, mai l'argomento";
  if (relazione === "indiretto") return "l'argomento: nella tua categoria non lo dice nessuno";
  if (relazione === "riferimento") return "il mestiere: apertura, ritmo, montaggio";
  return "la struttura";
}

/** L'origine da passare a Riadatta per quella relazione. */
export function origineRiadatta(relazione: string | null): "diretto" | "indiretto" | "altro_settore" {
  if (relazione === "diretto") return "diretto";
  if (relazione === "indiretto") return "indiretto";
  return "altro_settore";
}

/**
 * Il banco angoli in forma da prompt: quello che serve a chi scrive, non il
 * documento intero.
 *
 * Il banco è lungo (perché regge, consapevolezza, formato, fonti…) e il
 * contesto di scrittura ne prendeva i primi 800 caratteri: il copy vedeva un
 * angolo solo e nessuna delle regole che lo rendono dicibile — «mai
 * risparmio annuo su un consumabile», «il barrato solo se è vero». Qui:
 * gli angoli (prima i forti) con la loro frase, cosa NON dire col motivo, e
 * le regole. `null` quando il banco non ha struttura: vale il testo grezzo.
 */
export function bancoCompatto(testo: string, max = 1500): string | null {
  const angoli = angoliDaProporre(angoliDalBanco(testo), 10);
  if (angoli.length === 0) return null;
  const righe = (testo ?? "").split("\n").map((r) => r.trim());
  const sotto = (testa: RegExp) => {
    const i = righe.findIndex((r) => testa.test(r));
    if (i < 0) return [] as string[];
    const out: string[] = [];
    for (const r of righe.slice(i + 1)) {
      if (!r) { if (out.length) break; continue; }
      if (!r.startsWith("-")) break;
      out.push(r);
    }
    return out;
  };
  const scartati = sotto(/^(ANGOLI SCARTATI|SCARTATI E PERCHÉ)/i)
    .map((r) => r.replace(/^-\s*/, "").slice(0, 170));
  const regole = sotto(/^REGOLE CHE VALGONO/i).map((r) => r.replace(/^-\s*/, "").slice(0, 150));

  const blocco = [
    "ANGOLI (★ = i più forti; la frase è già scritta da ad):",
    ...angoli.map((a) => `${a.forte ? "★ " : "- "}${a.nome}${a.famiglia ? ` [${a.famiglia}]` : ""} — «${(a.frase ?? "").slice(0, 170)}»`),
    ...(scartati.length ? ["NON DIRE (scartati, col motivo):", ...scartati.map((x) => `✗ ${x}`)] : []),
    ...(regole.length ? ["REGOLE:", ...regole.map((x) => `• ${x}`)] : []),
  ].join("\n");
  return blocco.length > max ? `${blocco.slice(0, max - 1)}…` : blocco;
}

/**
 * Gli angoli da offrire come «angolo» di un'ad: le frasi del banco (prima i
 * forti), oppure — se il banco è scritto a righe libere — le righe.
 *
 * Una lettura sola per tutti quelli che scelgono un angolo (la nuova ad, il
 * motore del copy): prima ognuno prendeva «la prima riga lunga», e col banco
 * strutturato la prima riga lunga è l'intestazione del documento — il copy
 * veniva scritto sull'angolo «BANCO ANGOLI — ordinato per forza».
 */
export function angoliScrivibili(testo: string, quanti = 12): string[] {
  const dalBanco = angoliDaProporre(angoliDalBanco(testo), quanti)
    .map((a) => (a.frase ?? a.nome).trim())
    .filter((x) => x.length > 12 && x.length < 400);
  if (dalBanco.length) return [...new Set(dalBanco)].slice(0, quanti);
  return [...new Set((testo ?? "").split("\n")
    .map((r) => r.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter((r) => r.length > 12 && r.length < 220 && !r.startsWith("#")))].slice(0, quanti);
}
