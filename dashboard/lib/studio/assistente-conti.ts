// L'assistente dello Studio: le domande con le opzioni e i bottoni che portano
// dove si agisce.
//
// File PURO — prove in `scripts/prova-assistente.ts`.
//
// Una chat che risponde solo con del testo lascia a chi legge il lavoro di
// capire dove andare e cosa scrivere dopo. Qui ci sono due strumenti, e
// nessuno dei due si fida del modello:
//
//  1. **la domanda** (`chiedi`): quando manca un'informazione che decide il
//     risultato (quale angolo, quale volto, quanto spendere), il modello non
//     indovina. Chiede UNA cosa, con due-quattro opzioni che diventano
//     bottoni. Qui la domanda si valida: opzioni vuote, duplicate o troppe
//     non arrivano allo schermo;
//  2. **i bottoni** (`mostra_bottoni` e le azioni fatte): un bottone porta a
//     una pagina dello Studio, e la pagina la sceglie un CATALOGO, non il
//     modello. Un indirizzo inventato non fallisce: porta a una 404, o peggio
//     a un'ad di un altro progetto. Il modello dice «il progetto 12», il
//     catalogo sa che è `/studio/12`.
//
// I bottoni che nascono dalle azioni fatte (un progetto creato, una scena in
// generazione) si calcolano dall'esito vero, non dalla risposta del modello:
// è la stessa regola della proof of execution — il bottone esiste perché il
// record esiste.

export type Bottone = { etichetta: string; href: string };
export type Domanda = { domanda: string; opzioni: string[]; libera: boolean };
export type Azione = { tool: string; input: Record<string, unknown>; esito: string; ok: boolean };

type Dest = { etichetta: string; href: (p: { id?: number; testo?: string }) => string | null };

const conId = (base: (id: number) => string) => (p: { id?: number }) =>
  p.id && Number.isInteger(p.id) && p.id > 0 ? base(p.id) : null;

/** Le pagine dove un bottone può portare. Tutto il resto non esiste. */
export const DESTINAZIONI: Record<string, Dest> = {
  progetto: { etichetta: "Apri l'ad", href: conId((id) => `/studio/${id}`) },
  editor: { etichetta: "Apri il montaggio", href: conId((id) => `/studio/${id}/editor`) },
  nuova: { etichetta: "Nuova ad", href: () => "/studio/nuovo" },
  crea: { etichetta: "Cosa vuoi fare", href: () => "/studio/crea" },
  framework: {
    etichetta: "Scrivi l'ad da un angolo",
    href: (p) => p.testo ? `/studio/framework?angolo=${encodeURIComponent(p.testo.slice(0, 400))}` : "/studio/framework",
  },
  riadatta: { etichetta: "Riadatta un testo", href: () => "/studio/strumenti/riadatta" },
  trascrivi: { etichetta: "Trascrivi un video", href: () => "/studio/strumenti/trascrivi" },
  voce: { etichetta: "Voce da testo", href: () => "/studio/strumenti/voce" },
  statiche: { etichetta: "Statiche", href: () => "/studio/statiche" },
  native: { etichetta: "Native", href: () => "/studio/native" },
  genera: { etichetta: "Genera un'immagine", href: () => "/studio/genera" },
  libreria: { etichetta: "Libreria", href: () => "/studio/libreria" },
  avatar: { etichetta: "Avatar", href: () => "/studio/avatar" },
  brandtracker: { etichetta: "Brandtracker", href: () => "/studio/brandtracker" },
  bibbia: { etichetta: "Bibbia", href: () => "/bibbia" },
  angoli: { etichetta: "Il banco angoli", href: () => "/bibbia/04-strategia" },
  approvazioni: { etichetta: "Approvazioni", href: () => "/hermes/approvazioni" },
  motori: { etichetta: "Motori e budget", href: () => "/studio/motori" },
  preset: { etichetta: "Come si gira qui", href: () => "/studio/preset" },
  controllo: { etichetta: "Controllo", href: () => "/studio/controllo" },
};

export const MAX_BOTTONI = 4;
const taglia = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);

/** Un bottone da una destinazione del catalogo, o niente. */
export function bottone(dest: string, p: { id?: number; testo?: string; etichetta?: string } = {}): Bottone | null {
  const d = DESTINAZIONI[dest];
  if (!d) return null;
  const href = d.href({ id: p.id, testo: p.testo });
  if (!href) return null;
  const etichetta = taglia(p.etichetta ?? "", 48) || d.etichetta;
  return { etichetta, href };
}

/** I bottoni che il modello propone, filtrati dal catalogo. */
export function validaBottoni(grezzi: unknown): Bottone[] {
  if (!Array.isArray(grezzi)) return [];
  const out: Bottone[] = [];
  for (const g of grezzi) {
    if (!g || typeof g !== "object") continue;
    const r = g as Record<string, unknown>;
    const b = bottone(String(r.dest ?? ""), {
      id: r.id == null ? undefined : Number(r.id),
      testo: typeof r.testo === "string" ? r.testo : undefined,
      etichetta: typeof r.etichetta === "string" ? r.etichetta : undefined,
    });
    if (b) out.push(b);
  }
  return unisci(out);
}

/** Toglie i doppioni (stesso indirizzo) e tiene i primi `max`. */
export function unisci(...liste: Bottone[][]): Bottone[] {
  const visti = new Set<string>();
  const out: Bottone[] = [];
  for (const b of liste.flat()) {
    if (visti.has(b.href)) continue;
    visti.add(b.href);
    out.push(b);
    if (out.length >= MAX_BOTTONI) break;
  }
  return out;
}

/**
 * La domanda del modello, validata. Due-quattro opzioni distinte e corte: una
 * sola opzione non è una domanda, cinque sono un menu. Senza opzioni valide la
 * domanda passa lo stesso ma come risposta libera — chiedere è meglio che
 * indovinare, anche quando le opzioni non tornano.
 */
export function validaDomanda(input: unknown): Domanda | null {
  if (!input || typeof input !== "object") return null;
  const r = input as Record<string, unknown>;
  const domanda = taglia(String(r.domanda ?? ""), 300);
  if (domanda.length < 4) return null;
  const viste = new Set<string>();
  const opzioni: string[] = [];
  for (const o of Array.isArray(r.opzioni) ? r.opzioni : []) {
    const t = taglia(String(o ?? ""), 90);
    const k = t.toLowerCase();
    if (!t || viste.has(k)) continue;
    viste.add(k);
    opzioni.push(t);
    if (opzioni.length >= 4) break;
  }
  const valide = opzioni.length >= 2 ? opzioni : [];
  return { domanda, opzioni: valide, libera: valide.length === 0 || r.libera === true };
}

/** Il numero dopo «#» nell'esito di un tool («Progetto #12 "…" creato»). */
function idDa(esito: string, parola: string): number | undefined {
  const m = esito.match(new RegExp(`${parola}\\s*#(\\d+)`, "i"));
  return m ? Number(m[1]) : undefined;
}

/**
 * I bottoni che nascono dalle azioni FATTE: un progetto creato si apre, una
 * scena in generazione si guarda nel suo storyboard. Solo dalle azioni
 * riuscite — un bottone su un'azione fallita porta a una cosa che non c'è.
 * `progettoDiScena` risolve una scena nel suo progetto (lo legge il server).
 */
export function bottoniDaAzioni(azioni: Azione[], progettoDiScena: Map<number, number> = new Map()): Bottone[] {
  const out: (Bottone | null)[] = [];
  for (const a of azioni) {
    if (!a.ok) continue;
    switch (a.tool) {
      case "studio_progetto_crea":
        out.push(bottone("progetto", { id: idDa(a.esito, "Progetto"), etichetta: "Apri l'ad creata" }));
        break;
      case "studio_storyboard_scrivi":
        out.push(bottone("progetto", { id: Number(a.input.progetto_id), etichetta: "Apri lo storyboard" }));
        break;
      case "studio_genera_immagine":
      case "studio_genera_video":
      case "studio_genera_voce": {
        const pid = progettoDiScena.get(Number(a.input.scena_id));
        out.push(bottone("progetto", { id: pid, etichetta: "Guarda la scena" }));
        break;
      }
      case "studio_avatar_crea":
        out.push(bottone("avatar", { etichetta: "Apri gli avatar" }));
        break;
      case "bibbia_scrivi":
        out.push(/proposta/i.test(a.esito)
          ? bottone("approvazioni", { etichetta: "Approva la proposta" })
          : bottone("bibbia", { etichetta: "Apri la Bibbia" }));
        break;
      case "budget_ai":
        out.push(bottone("motori", { etichetta: "Motori e budget" }));
        break;
      case "studio_genera_libera":
        out.push(bottone("genera", { etichetta: "Vedi le immagini" }));
        break;
      case "libreria_cerca":
      case "studio_libreria":
        out.push(bottone("libreria"));
        break;
    }
  }
  return unisci(out.filter((b): b is Bottone => b !== null));
}

/** Le scene citate dalle azioni: il server le risolve nel loro progetto. */
export function sceneDaAzioni(azioni: Azione[]): number[] {
  return [...new Set(azioni
    .filter((a) => a.ok && /^studio_genera_(immagine|video|voce)$/.test(a.tool))
    .map((a) => Number(a.input.scena_id))
    .filter((n) => Number.isInteger(n) && n > 0))];
}

/**
 * Le funzioni della barra: un bottone per ogni cosa che si fa qui. Il
 * messaggio apre un percorso a domande — l'assistente chiede quello che manca
 * invece di chiederlo tutto insieme, e chi non sa da dove partire non deve
 * scrivere niente.
 */
export type Funzione = { id: string; titolo: string; icona: string; descrizione: string; messaggio: string };
export const FUNZIONI: Funzione[] = [
  { id: "nuova-ad", titolo: "Fai un'ad nuova", icona: "＋", descrizione: "angolo, formato, volto: te li chiedo uno alla volta",
    messaggio: "Voglio fare un'ad nuova. Guidami tu: fammi le domande che servono, una alla volta, con le opzioni." },
  { id: "angolo", titolo: "Scegli l'angolo", icona: "✎", descrizione: "i più forti del banco angoli della Bibbia",
    messaggio: "Quali sono gli angoli più forti che ho nella Bibbia? Fammi scegliere quello da usare per la prossima ad." },
  { id: "concorrente", titolo: "Rifai l'ad di un concorrente", icona: "⇆", descrizione: "dal Brandtracker, con quello che si può portare via",
    messaggio: "Voglio rifare l'ad di un concorrente adattandola al mio prodotto. Fammi scegliere fra i concorrenti che seguo." },
  { id: "stato", titolo: "A che punto sono", icona: "◔", descrizione: "le ads a metà e cosa manca per finirle",
    messaggio: "A che punto sono con le mie ads? Cosa manca per finirne una?" },
  { id: "volto", titolo: "Crea un volto", icona: "◐", descrizione: "un avatar con il suo ritratto",
    messaggio: "Voglio creare un nuovo avatar per le mie ads. Chiedimi tu cosa serve." },
  { id: "budget", titolo: "Quanto posso spendere", icona: "€", descrizione: "budget della settimana e cosa ci sta dentro",
    messaggio: "Quanto budget AI mi resta questa settimana, e quante clip ci stanno?" },
  { id: "girato", titolo: "Cerca nel girato", icona: "▣", descrizione: "le clip che hai già pagato",
    messaggio: "Voglio cercare nella libreria delle clip che ho già. Chiedimi cosa cerco." },
  { id: "bibbia", titolo: "Cosa manca alla Bibbia", icona: "❖", descrizione: "i buchi che rendono il copy generico",
    messaggio: "Cosa manca alla mia Bibbia perché il copy delle ads sia specifico? Dimmi il buco più importante." },
];

/**
 * Il testo di un turno dell'assistente come torna al modello nella storia:
 * la risposta più la domanda con le sue opzioni. Senza, al turno dopo il
 * modello riceve «La seconda» e non sa a cosa si riferisce.
 */
export function testoPerStoria(risposta: string, domanda: Domanda | null): string {
  if (!domanda) return risposta;
  const opz = domanda.opzioni.length ? `\nOpzioni: ${domanda.opzioni.map((o) => `«${o}»`).join(" · ")}` : "";
  return `${risposta ? `${risposta}\n\n` : ""}DOMANDA: ${domanda.domanda}${opz}`;
}
