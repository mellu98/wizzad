// Da un export Markdown di Notion a una procedura leggibile.
//
// File **puro** — nessuna query, nessun I/O — e le prove stanno in
// `scripts/prova-kb-markdown.ts`. Il motivo è lo stesso dell'importatore
// HTML: qui si decide cosa di un documento **sparisce**, e una cosa che
// sparisce in silenzio non la scopre più nessuno.
//
// Notion esporta in Markdown, ma ci mette dentro tre cose che non sono
// contenuto e che rovinano la pagina se restano:
//
// 1. le **proprietà del database** in testa (Area, Owner, Versione…): sono
//    la scheda del documento, non la procedura;
// 2. i tag **`<aside>`**: sono i riquadri di Notion. Il tag va via, il testo
//    dentro resta — è quasi sempre la parte più importante;
// 3. i **link alle immagini**, che puntano a una cartella che non abbiamo.
//    Non si tengono come immagini rotte e non si tolgono zitti: si contano e
//    si dichiarano, così chi importa sa quanti screenshot mancano.
//
// E una quarta, che non è pulizia ma traduzione: le schede prompt sono
// scritte in grassetto e corsivo (`**P1.1 · nome**`, `*Quando:* …`). Le
// riportiamo alla forma piatta che `staccaTemplate` sa leggere, così i
// prompt escono dal corpo e diventano strumenti da copiare.

/** Le proprietà del database di Notion: sono la scheda, non la procedura. */
const PROPRIETA = [
  "Area", "Criticità", "Frequenza di utilizzo", "Livello di accesso", "Owner",
  "Priorità", "Prossima revisione", "Ruolo coinvolto", "Stato", "Tool utilizzati",
  "Trigger", "Ultima revisione", "Versione",
];

export type Pulizia = {
  corpo: string;
  /** il titolo vero, dal primo heading che non è lo slug del file */
  titolo: string | null;
  /** quante immagini sono state tolte: si dichiara, non si nasconde */
  immagini: number;
  /** quante righe di proprietà Notion sono state tolte */
  proprieta: number;
};

const SLUG = /^#\s+[a-z0-9]+(?:[-_][a-z0-9]+)+\s*$/;

/**
 * Ripulisce un Markdown esportato da Notion.
 *
 * Non riscrive il testo: toglie l'involucro. Tutto quello che una persona ha
 * scritto resta, comprese le tabelle — che il lettore ora sa disegnare.
 */
export function daMarkdown(md: string): Pulizia {
  const righe = md.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let immagini = 0;
  let proprieta = 0;
  let titolo: string | null = null;

  // Le proprietà valgono solo in testa: più giù, «Deadline: [DATA]» è
  // contenuto vero e non va toccato. Il confine è il primo `##`.
  const primaSezione = righe.findIndex((r) => /^##\s/.test(r));
  const finePropr = primaSezione < 0 ? righe.length : primaSezione;

  // Notion mette come primo titolo lo slug del file, e subito dopo il titolo
  // vero. Due H1 in una pagina sono un errore di export, non una scelta.
  const h1 = righe.map((r, i) => ({ r, i })).filter((x) => /^#\s/.test(x.r));
  const buttaSlug = h1.length > 1 && SLUG.test(h1[0].r);

  for (let i = 0; i < righe.length; i += 1) {
    const r = righe[i];

    if (buttaSlug && i === h1[0].i) continue;

    if (/^\s*<\/?aside>\s*$/.test(r)) continue;

    // Un'immagine di Notion punta a una cartella che non abbiamo: si conta.
    //
    // Il percorso è greedy fino all'ultima parentesi, e non è pigrizia: le
    // cartelle di Notion si chiamano come la pagina, e una pagina che si
    // chiama «(0) ONBOARDING» mette una parentesi chiusa DENTRO l'URL. Con
    // `[^)]*` la riga non veniva riconosciuta e l'immagine rotta finiva in
    // pagina — proprio sulle procedure con il codice tappa nel titolo, che
    // sono tutte.
    if (/^\s*!\[[^\]]*\]\(.*\)\s*$/.test(r)) { immagini += 1; continue; }

    if (i < finePropr && PROPRIETA.some((k) => new RegExp(`^${k}: `).test(r))) {
      proprieta += 1;
      continue;
    }

    let riga = r;

    // `**P1.1 · nome**` → `P1.1 · nome`, e `*Quando:* x` → `Quando: x`.
    // È l'unica riscrittura del file, e serve a far uscire i prompt dal
    // corpo: in grassetto restano testo, piatti diventano strumenti.
    riga = riga.replace(/^\s*\*\*(P\d+\.\d+ · .+?)\*\*\s*$/, "$1");
    riga = riga.replace(/^\s*\*(Quando|Modello|Allega):\*\s*/, "$1: ");
    riga = riga.replace(/^\s*\*\*(Output atteso):\*\*\s*/, "$1: ");

    if (titolo == null) {
      const h = riga.match(/^#\s+(.+?)\s*$/);
      if (h) titolo = h[1].trim();
    }

    out.push(riga);
  }

  // Le righe vuote lasciate dai tag tolti diventano buchi: si stringono a due.
  const corpo = sezioni(scheda(out)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { corpo, titolo, immagini, proprieta };
}

/**
 * La scheda del database di Notion, quando è una TABELLA.
 *
 * Le stesse proprietà — Area, Owner, Priorità, Tool utilizzati — l'export le
 * scrive in due modi: righe `Chiave: valore` in testa (già tolte sopra) e una
 * tabella a due colonne. La tabella passava, e la procedura si apriva con un
 * muro di undici righe di metadati prima di arrivare all'obiettivo: la prima
 * cosa che si legge di un documento operativo diventava chi è l'owner.
 *
 * Si toglie solo se è davvero quella: due colonne, prima del primo `##`, e la
 * maggioranza delle chiavi riconosciute. Una tabella di contenuto con due
 * colonne — e ce ne sono, il tabellone dei giri ne ha tre — non la tocca.
 */
function scheda(righe: string[]): string[] {
  const fine = righe.findIndex((r) => /^##\s/.test(r));
  const limite = fine < 0 ? righe.length : fine;

  for (let i = 0; i < limite; i += 1) {
    if (!righe[i].trim().startsWith("|")) continue;
    let j = i;
    while (j < righe.length && righe[j].trim().startsWith("|")) j += 1;
    const blocco = righe.slice(i, j);
    if (blocco.length < 4) { i = j; continue; }

    const chiavi = blocco
      .map((r) => r.trim().replace(/^\|/, "").split("|")[0].trim())
      .filter((c) => c && !/^-+$/.test(c));
    const riconosciute = chiavi.filter((c) => PROPRIETA.includes(c)).length;
    if (riconosciute >= 3 && riconosciute >= chiavi.length / 2) {
      return [...righe.slice(0, i), ...righe.slice(j)];
    }
    i = j;
  }
  return righe;
}

/**
 * I toggle di primo livello scritti in maiuscolo sono SEZIONI, non voci di
 * elenco.
 *
 * In un export di Notion un blocco richiudibile diventa `- TITOLO` con sotto
 * il contenuto rientrato. Un documento che li usa al posto dei titoli — ed è
 * il caso del manuale di delivery, che ne ha trentacinque — esce come una
 * pagina sola da duecentomila caratteri: leggibile in teoria, inconsultabile
 * in pratica, e impossibile da tagliare perché non c'è nessun titolo su cui
 * tagliare.
 *
 * Le tre condizioni insieme, e servono tutte e tre:
 *
 * 1. la riga comincia a colonna zero — un `- ` rientrato è un elenco dentro
 *    qualcos'altro;
 * 2. il testo non ha nessuna minuscola — è il modo in cui questi documenti
 *    scrivono i titoli, e una frase normale non lo è mai;
 * 3. sotto c'è del contenuto RIENTRATO — è questo che distingue un toggle da
 *    una voce di elenco tutta in maiuscolo, che resta una voce di elenco.
 */
function sezioni(righe: string[]): string[] {
  const out = [...righe];
  for (let i = 0; i < out.length; i += 1) {
    const m = out[i].match(/^- ([A-ZÀ-Ú0-9][^a-zà-ú]{4,})$/);
    if (!m) continue;
    // La prima riga non vuota dopo: se non è rientrata, non è un toggle.
    let j = i + 1;
    while (j < out.length && !out[j].trim()) j += 1;
    if (j >= out.length || !/^\s+\S/.test(out[j])) continue;
    out[i] = `## ${m[1].trim()}`;
  }
  return out;
}

/** Vero quando il testo caricato è Markdown e non HTML. */
export function sembraMarkdown(testo: string): boolean {
  return /^#{1,3}\s/m.test(testo) || /^\s*[-*]\s+/m.test(testo);
}
