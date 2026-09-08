// Quanto è controllato il risultato di questo brand, e cosa manca perché lo sia.
//
// ── Perché non è l'onboarding ─────────────────────────────────────────────
//
// `lib/onboarding.ts` risponde a **«come faccio la prima ad»**: sette tappe
// lineari, e a percorso finito sparisce. Giusto così — un sentiero che resta
// in pagina dopo che l'hai percorso è rumore.
//
// Questo risponde a un'altra domanda, che arriva dopo e non se ne va mai:
// **«perché l'ad non viene come voglio»**. La risposta quasi sempre non è nel
// prompt e non è nel modello: è nel contesto che il brand non ha ancora dato.
// Fonderli avrebbe fatto sparire questo nel momento esatto in cui comincia a
// servire, cioè dalla seconda ad in poi.
//
// ── Cosa ha trovato il debug, sui dati veri ───────────────────────────────
//
// Sette brand in produzione, e `studio_preset` **vuoto per tutti e sette**. La
// tabella esiste (migration 0120), la pagina esiste (`/studio/preset`), il
// codice la applica alla creazione di ogni ad — e nessuno l'ha mai compilata.
// Ogni ad riparte da zero, che è esattamente la cosa che il preset esiste per
// impedire. Non era un bug di codice: era un pezzo di setup che nessun momento
// del prodotto chiedeva.
//
// Tre brand su sette hanno **zero** sezioni della Bibbia compilate. Le loro ads
// le scrive il modello con le proprie parole al posto di quelle del cliente, e
// dall'interfaccia non si vede: escono lo stesso.
//
// ── Le due regole ─────────────────────────────────────────────────────────
//
// 1. **Un passo è fatto quando lo dicono i DATI**, mai perché qualcuno ha
//    spuntato una casella. Una spunta mente alla seconda settimana.
// 2. **Ogni passo dichiara cosa si rompe senza.** «Manca il preset» non fa
//    muovere nessuno; «senza, ogni ad riparte da zero e la continuità si rompe
//    in montaggio» sì. L'ordine è per **quanto costa mancare**, non per quanto
//    è facile da fare.
//
// Tutto puro: nessuna query. Prove in `scripts/prova-controllo.ts`.

import { INDISPENSABILI, vocePerPath } from "@/lib/studio/contesto-bibbia";

export type Gravita =
  /** non si genera finché non lo sistemi */
  | "ferma"
  /** si genera, ma il risultato lo decide il modello al posto tuo */
  | "limita"
  /** alza il tetto di quello che puoi ottenere */
  | "migliora";

export type Passo = {
  id: string;
  titolo: string;
  /** cosa fare, in una riga */
  cosa: string;
  /** cosa si rompe senza: è la riga che fa muovere */
  senza: string;
  dove: string;
  cta: string;
  gravita: Gravita;
  fatto: boolean;
  /** «3 di 8», quando il passo si misura invece di essere sì/no */
  quanto: string | null;
};

export type Fatto = {
  /** un provider di generazione collegato e col catalogo modelli pieno */
  motore: boolean;
  modelli: number;
  /** avatar con almeno una foto di riferimento: è l'unica cosa che tiene il volto */
  avatarConFoto: number;
  /** avatar con una voce dichiarata */
  avatarConVoce: number;
  luoghi: number;
  fotoProdotto: number;
  /** le sezioni della Bibbia, con il loro stato reale */
  bibbia: { path: string; pieno: boolean }[];
  presetCompilati: number;
  presetTotali: number;
  presetMancanti: string[];
  lingua: string | null;
  /** ads di riferimento tracciate nel Brandtracker */
  refAds: number;
};

const pieno = (f: Fatto, path: string): boolean =>
  f.bibbia.some((s) => s.path === path && s.pieno);

/**
 * I passi, in ordine di quanto costa mancare.
 *
 * L'ordine non è quello di difficoltà e non è quello cronologico: in cima sta
 * ciò che oggi sta rendendo il risultato meno controllato.
 */
export function passi(f: Fatto): Passo[] {
  const p: Passo[] = [];

  // ── Quello che ferma ────────────────────────────────────────────────────
  p.push({
    id: "motore", titolo: "Il motore che genera",
    cosa: "Collega KIE (o Higgsfield) e lascia che il catalogo modelli si semini da solo.",
    senza: "Non parte niente: nessun frame, nessuna clip.",
    dove: "/integrazioni", cta: "Collega il motore",
    gravita: "ferma", fatto: f.motore && f.modelli > 0,
    quanto: f.modelli > 0 ? `${f.modelli} modelli in catalogo` : "catalogo vuoto",
  });

  p.push({
    id: "volto", titolo: "Chi recita",
    cosa: "Un avatar con le sue foto di riferimento bloccate.",
    senza: "Il volto cambia a ogni clip. Un avatar non è una descrizione nel prompt: è un record con foto allegate a ogni generazione, ed è l'unico modo di avere la stessa persona in tutta l'ad.",
    dove: "/studio/avatar", cta: "Crea un avatar",
    gravita: "ferma", fatto: f.avatarConFoto > 0,
    quanto: `${f.avatarConFoto} con foto`,
  });

  // ── Quello che limita: il contesto che il modello non ha ────────────────
  const mancantiBibbia = INDISPENSABILI.filter((path) => !pieno(f, path));
  p.push({
    id: "parole", titolo: "Le parole del cliente",
    cosa: "Compila le sezioni indispensabili della Bibbia: chi compra, cosa gli fa male, con che parole lo dice.",
    senza: "Il copy lo scrive il modello con le proprie parole al posto di quelle del cliente. Le ads escono lo stesso, e dall'interfaccia non si vede.",
    dove: "/bibbia/02-avatar", cta: "Apri la Bibbia",
    gravita: "limita", fatto: mancantiBibbia.length === 0,
    quanto: `${INDISPENSABILI.length - mancantiBibbia.length} di ${INDISPENSABILI.length}`,
  });

  p.push({
    id: "numeri", titolo: "I numeri veri",
    cosa: "Scrivi i dati canonici del brand: durate, quantità, prezzi, percentuali che puoi dimostrare.",
    senza: "Ogni prompt del sistema dice «non inventare numeri: se non stanno nel contesto, non esistono». Senza questa sezione, quell'istruzione si traduce in un'ad che non dice nessun numero — e un'ad senza un numero non prova niente.",
    dove: "/bibbia/06-base-dati", cta: "Scrivi i dati canonici",
    gravita: "limita", fatto: pieno(f, "06-base-dati/dati-canonici"), quanto: null,
  });

  const divieti = ["05-art-direction/cosa-non-fare", "05-art-direction/compliance"];
  p.push({
    id: "divieti", titolo: "Cosa non si può dire",
    cosa: "I divieti del brand e i limiti di compliance della tua categoria.",
    senza: "Il modello scrive la versione più forte che gli riesce, e il rilievo arriva da Meta invece che da te. In salute, soldi e relazioni è quello che fa chiudere gli account.",
    dove: "/bibbia/05-art-direction", cta: "Scrivi i divieti",
    gravita: "limita", fatto: divieti.every((d) => pieno(f, d)),
    quanto: `${divieti.filter((d) => pieno(f, d)).length} di ${divieti.length}`,
  });

  p.push({
    id: "preset", titolo: "Come si gira qui",
    cosa: "Il preset del brand: stile, formato, chi conduce, dove, con che motori.",
    senza: "Ogni ad riparte da zero e le impostazioni si scelgono a mano ogni volta — oppure non si scelgono, e le decide il default. È il modo in cui la continuità si rompe in silenzio e si scopre in montaggio.",
    dove: "/studio/preset", cta: "Compila il preset",
    gravita: "limita", fatto: f.presetCompilati >= Math.ceil(f.presetTotali * 0.6),
    quanto: `${f.presetCompilati} di ${f.presetTotali}`,
  });

  p.push({
    id: "angolo", titolo: "L'angolo",
    cosa: "Da che parte il brand attacca il mercato.",
    senza: "Ogni ad si inventa il proprio angolo, e venti ads con venti angoli diversi non sono un test: sono venti prime volte.",
    dove: "/bibbia/04-strategia", cta: "Scrivi l'angolo",
    gravita: "limita", fatto: pieno(f, "04-strategia/angle"), quanto: null,
  });

  // ── Quello che alza il tetto ────────────────────────────────────────────
  p.push({
    id: "voce", titolo: "La voce di chi parla",
    cosa: "Assegna una voce a ogni avatar che recita.",
    senza: "Ogni generazione rifà la voce da capo: lo stesso personaggio cambia timbro fra una clip e l'altra, e in montaggio diventano due persone.",
    dove: "/studio/avatar", cta: "Assegna le voci",
    gravita: "migliora", fatto: f.avatarConFoto > 0 && f.avatarConVoce >= f.avatarConFoto,
    quanto: `${f.avatarConVoce} di ${f.avatarConFoto}`,
  });

  p.push({
    id: "luogo", titolo: "Dove si gira",
    cosa: "Almeno un luogo con il suo set.",
    senza: "L'ambiente cambia a ogni scena. È la seconda cosa che si vede in montaggio, dopo il volto.",
    // I luoghi si creano in /studio/avatar (sezione "I luoghi ricorrenti"):
    // /studio/preset SCEGLIE un luogo già fatto, non ne crea uno nuovo — un
    // link lì non risolveva mai questo bloccante.
    dove: "/studio/avatar", cta: "Crea un luogo",
    gravita: "migliora", fatto: f.luoghi > 0, quanto: `${f.luoghi}`,
  });

  p.push({
    id: "prodotto", titolo: "Le foto del prodotto",
    cosa: "Le immagini reali di quello che vendi.",
    senza: "Quando una scena dice «lo tiene in mano», il modello ci mette un oggetto a caso — quasi sempre un prodotto che non è il tuo.",
    dove: "/studio/avatar", cta: "Carica il prodotto",
    gravita: "migliora", fatto: f.fotoProdotto > 0, quanto: `${f.fotoProdotto}`,
  });

  p.push({
    id: "riferimento", titolo: "Un'ad che gira già",
    cosa: "Incolla nel Brandtracker una schermata dell'ad più longeva di un concorrente.",
    senza: "Si parte da zero invece che da una struttura che l'asta ha già promosso. È anche l'unico modo di sapere da quanto tempo una cosa funziona: nessuno tiene in aria per sei settimane un'ad che non paga.",
    dove: "/studio/brandtracker", cta: "Traccia un riferimento",
    gravita: "migliora", fatto: f.refAds > 0, quanto: `${f.refAds}`,
  });

  return p;
}

export type Controllo = {
  passi: Passo[];
  fatti: number;
  totali: number;
  /** da 0 a 1 */
  quota: number;
  /** i passi che impediscono di generare */
  bloccanti: Passo[];
  /** il primo passo non fatto, in ordine di costo: è l'unica CTA che serve */
  prossimo: Passo | null;
  /** l'etichetta da mostrare, senza deciderla in pagina */
  livello: "al buio" | "parziale" | "buono" | "controllato";
};

/**
 * Il quadro, con il livello già deciso qui.
 *
 * Il livello si calcola pesando: un passo che FERMA vale come tre che
 * migliorano, perché senza quello non esiste nessun risultato da controllare.
 */
export function controllo(f: Fatto): Controllo {
  const ps = passi(f);
  const peso = (g: Gravita) => (g === "ferma" ? 3 : g === "limita" ? 2 : 1);
  const tot = ps.reduce((t, x) => t + peso(x.gravita), 0);
  const fattoPeso = ps.filter((x) => x.fatto).reduce((t, x) => t + peso(x.gravita), 0);
  const quota = tot === 0 ? 1 : fattoPeso / tot;
  const bloccanti = ps.filter((x) => x.gravita === "ferma" && !x.fatto);

  return {
    passi: ps,
    fatti: ps.filter((x) => x.fatto).length,
    totali: ps.length,
    quota,
    bloccanti,
    prossimo: ps.find((x) => !x.fatto) ?? null,
    // «Controllato» significa che non manca niente, non che manca poco: la
    // parola promette l'assenza di buchi, e usarla con un buco dentro insegna
    // a non fidarsi dell'etichetta.
    livello:
      bloccanti.length > 0 ? "al buio"
      : ps.every((x) => x.fatto) ? "controllato"
      : quota >= 0.7 ? "buono"
      : "parziale",
  };
}

/**
 * Cosa dire in una riga sopra il pannello.
 *
 * Non è decorazione: è la differenza fra un cruscotto che si guarda e uno che
 * si legge. La frase nomina il primo problema, non il punteggio.
 */
export function riassunto(c: Controllo): string {
  if (c.bloccanti.length > 0) {
    return `Non si genera: ${c.bloccanti.map((b) => b.titolo.toLowerCase()).join(", ")}.`;
  }
  if (c.prossimo == null) return "Il contesto è completo: quello che esce dipende solo dal copione.";
  return `${c.prossimo.titolo}: ${c.prossimo.senza}`;
}

/**
 * Le sezioni della Bibbia indispensabili che mancano, con il motivo di ognuna.
 *
 * Serve alla pagina guidata: un elenco di percorsi non fa compilare niente,
 * un elenco con scritto accanto a cosa serve sì.
 */
export function bibbiaMancante(f: Fatto): { path: string; perche: string }[] {
  return INDISPENSABILI
    .filter((path) => !pieno(f, path))
    .map((path) => ({ path, perche: vocePerPath(path)?.perche ?? "" }));
}
