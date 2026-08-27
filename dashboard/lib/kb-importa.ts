// Importare un documento dentro le procedure.
//
// File **puro**: HTML o Markdown entrano, un albero di pagine esce. Nessuna
// query, nessun I/O — e non è una preferenza: un import che spezza male un
// manuale da centottanta pagine lo scopri riga per riga, a mano, dopo.
//
// Prove in `scripts/prova-kb-importa.ts`.

export type PaginaImport = { titolo: string; corpo: string; figli: PaginaImport[] };

// ── Da HTML a testo ───────────────────────────────────────────────────────
//
// Gli export di Notion sono HTML. Non si tiene il markup — le procedure si
// leggono, non si stilizzano — ma si tiene la STRUTTURA: i titoli diventano
// cancelletti, le liste trattini, le celle di tabella righe separate da una
// barra. È quello che permette di ritrovare i confini fra una pagina e
// l'altra dopo la conversione.

const ENTITA: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  laquo: "«", raquo: "»", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’",
  ndash: "–", mdash: "—", hellip: "…", middot: "·", bull: "•", euro: "€",
  agrave: "à", egrave: "è", eacute: "é", igrave: "ì", ograve: "ò", ugrave: "ù",
};

function entita(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (tutto, n: string) => ENTITA[n.toLowerCase()] ?? tutto);
}

export function daHtml(html: string): string {
  let s = html;
  // Script e stile portano dentro parole che non sono testo: via per primi,
  // o i loro contenuti finiscono in mezzo alle procedure.
  s = s.replace(/<(script|style|head|nav|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ");
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<hr\s*\/?>/gi, "\n---\n");
  s = s.replace(/<h([1-6])[^>]*>/gi, (_, n: string) => `\n\n${"#".repeat(Number(n))} `);
  s = s.replace(/<\/h[1-6]>/gi, "\n");
  s = s.replace(/<li[^>]*>/gi, "\n- ");
  s = s.replace(/<\/li>/gi, "");
  s = s.replace(/<(td|th)[^>]*>/gi, " | ");
  s = s.replace(/<\/tr>/gi, "\n");
  s = s.replace(/<\/(p|div|section|article|ul|ol|table|blockquote|figure)>/gi, "\n");
  s = s.replace(/<[^>]+>/g, "");
  s = entita(s);
  // Tre righe vuote di fila sono un artefatto dell'export, non un respiro.
  s = s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ");
  return s.trim();
}

/** Vero quando quello che è stato incollato è markup, non testo. */
export function sembraHtml(testo: string): boolean {
  const t = testo.trimStart().slice(0, 4000);
  return /^<(!doctype|html|div|body|article|section|meta)/i.test(t) || /<\/(div|p|h[1-6]|table)>/i.test(t);
}

// ── Dallo scritto a un albero di pagine ───────────────────────────────────

type Riga = { livello: number; titolo: string };

/** I titoli, col loro livello. Uno solo per riga, e la riga deve avere testo. */
function titolo(riga: string): Riga | null {
  const m = riga.match(/^(#{1,6})\s+(.+?)\s*$/);
  if (!m) return null;
  const t = m[2].trim();
  return t ? { livello: m[1].length, titolo: t } : null;
}

/**
 * Spezza un documento in pagine.
 *
 * `taglio` è il livello di titolo che apre una PAGINA nuova; i titoli più
 * profondi restano dentro il corpo, come sezioni. È l'unica scelta che
 * conta davvero, e va vista prima di applicarla: tagliare un manuale a `h2`
 * dà dodici pagine lunghe, a `h3` ne dà novanta corte, e quale delle due sia
 * giusta lo sa solo chi quel manuale lo userà.
 *
 * Le pagine si annidano fino a `profondita` livelli: un taglio a 2 con
 * profondità 2 mette gli `h3` come sottopagine, e la pagina padre tiene
 * solo il testo che sta prima del primo figlio — che di solito è
 * l'introduzione, cioè esattamente quello che serve in cima a un capitolo.
 *
 * Quello che sta PRIMA del primo titolo non si butta: diventa una pagina
 * d'apertura. È quasi sempre l'introduzione del documento, ed è la parte che
 * spiega perché tutto il resto è scritto così.
 */
export function spezza(testo: string, opts: { taglio?: number; profondita?: number } = {}): PaginaImport[] {
  const taglio = Math.min(6, Math.max(1, opts.taglio ?? 2));
  const profondita = Math.max(1, opts.profondita ?? 1);
  const righe = testo.replace(/\r\n/g, "\n").split("\n");

  type Nodo = PaginaImport & { livello: number; righe: string[] };
  const piatte: Nodo[] = [];
  let corrente: Nodo | null = null;
  const apertura: string[] = [];

  for (const r of righe) {
    const t = titolo(r);
    // Un titolo entro la profondità apre una pagina; gli altri sono corpo.
    if (t && t.livello >= taglio && t.livello < taglio + profondita) {
      corrente = { titolo: t.titolo, corpo: "", figli: [], livello: t.livello, righe: [] };
      piatte.push(corrente);
      continue;
    }
    if (corrente) corrente.righe.push(r);
    else apertura.push(r);
  }

  for (const n of piatte) n.corpo = n.righe.join("\n").trim();

  // L'annidamento: ogni pagina va sotto l'ultima di livello inferiore.
  const radici: PaginaImport[] = [];
  const pila: Nodo[] = [];
  for (const n of piatte) {
    while (pila.length && pila[pila.length - 1].livello >= n.livello) pila.pop();
    if (pila.length) pila[pila.length - 1].figli.push(n);
    else radici.push(n);
    pila.push(n);
  }

  const testa = apertura.join("\n").trim();
  if (testa) {
    // Il titolo dell'apertura è il primo titolo del documento, se ce n'è uno
    // sopra il livello di taglio: è il nome del documento stesso.
    const primo = apertura.map(titolo).find((x): x is Riga => !!x && x.livello < taglio);
    radici.unshift({
      titolo: primo?.titolo ?? "Introduzione",
      corpo: primo ? testa.replace(new RegExp(`^#{1,6}\\s+${escape(primo.titolo)}\\s*$`, "m"), "").trim() : testa,
      figli: [],
    });
  }

  // Una pagina senza titolo e senza corpo non è una pagina.
  const viva = (p: PaginaImport): boolean => !!p.titolo.trim() && (!!p.corpo.trim() || p.figli.some(viva));
  const pota = (l: PaginaImport[]): PaginaImport[] =>
    l.filter(viva).map((p) => ({ ...p, figli: pota(p.figli) }));
  return pota(radici);
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Quante pagine produrrebbe questo taglio: si guarda PRIMA di importare. */
export function conta(pagine: PaginaImport[]): { pagine: number; caratteri: number } {
  let n = 0, c = 0;
  const giu = (l: PaginaImport[]) => l.forEach((p) => { n += 1; c += p.corpo.length; giu(p.figli); });
  giu(pagine);
  return { pagine: n, caratteri: c };
}

/**
 * L'anteprima dei tagli possibili.
 *
 * Serve a rispondere alla sola domanda che l'import pone davvero — «a che
 * livello lo taglio» — mostrando il conto invece di chiedere di indovinare.
 */
export function tagliPossibili(testo: string): { taglio: number; pagine: number; titoli: string[] }[] {
  const out: { taglio: number; pagine: number; titoli: string[] }[] = [];
  for (let l = 1; l <= 4; l += 1) {
    const p = spezza(testo, { taglio: l, profondita: 1 });
    if (!p.length) continue;
    out.push({ taglio: l, pagine: conta(p).pagine, titoli: p.slice(0, 6).map((x) => x.titolo) });
  }
  return out;
}
