import { type Rilievo, type Gravita, righe, frasi, parole, numeriALettere } from "./nativa";

// L'advertorial — la pagina lunga in 10 beat.
//
// ── Perché è un modulo separato da `nativa.ts`, e non un suo parente ──────
//
// Sono due artefatti con regole OPPOSTE, e confonderli è il modo più rapido
// di rovinarli tutti e due:
//
//   * l'ad NATIVA vive nel feed e deve sembrare un post: `nativa.ts` VIETA
//     prezzo, urgenza, garanzia e CTA dura. Se chiude come un'ad, l'ad muore;
//   * l'ADVERTORIAL è la pagina dove si atterra, e deve chiudere: prezzo,
//     ancoraggio, garanzia, scarsità e commenti sono OBBLIGATORI. Senza,
//     è un bel racconto che non vende.
//
// Per questo i due controllori non condividono niente tranne le regole di
// VOCE — quelle sì, sono le stesse persona che scrive.
//
// ── Le due leve psicologiche, e perché non diventano funzioni ─────────────
//
// Il metodo poggia su due cose che una funzione pura non può misurare, e
// fingere di misurarle sarebbe peggio che dichiararle:
//
//   * IL DIVARIO — quanto è largo lo spazio fra dove sta oggi (punto A) e la
//     versione che vuole (punto B). Più è largo e vivido, più il prodotto
//     tira;
//   * LA SOGLIA DEL DOLORE — il dolore fermo non muove nessuno. Diventa
//     movimento solo quando restare fa più male che cambiare. Il lettore è
//     seduto appena sotto quella riga.
//
// Vivono nelle regole dei beat 2 e 3, dove si applicano — non in una
// `calcolaDivario()` che restituirebbe un numero inventato.

export type BeatId =
  | "hook" | "situazione" | "fallimenti" | "radice" | "meccanismo"
  | "prova" | "obiezioni" | "scarsita" | "cta" | "commenti";

export type Beat = {
  id: BeatId;
  n: number;
  nome: string;
  /** Cosa deve OTTENERE, non cosa deve contenere. */
  obiettivo: string;
  /** Come si scrive. È la riga che va nel prompt. */
  regola: string;
  /** Il modo tipico di sbagliarlo. */
  errore: string;
  /** Quota di parole sul totale, minima e massima. */
  peso: [number, number];
};

export const BEATS: Beat[] = [
  {
    id: "hook", n: 1, nome: "Hook",
    obiettivo: "Comprare il minuto di lettura successivo. Nient'altro.",
    regola: "Non deve sembrare pubblicità: deve sembrare qualcosa che serve a chi legge. Il lettore si chiede sempre «cosa ci guadagno», e la prima riga risponde a quello.",
    errore: "Aprire col prodotto o con la promessa: si legge come un annuncio e la pagina si chiude in due secondi.",
    peso: [0.01, 0.05],
  },
  {
    id: "situazione", n: 2, nome: "Situazione attuale",
    obiettivo: "Fargli pensare «questo sono io» prima di aver chiesto niente.",
    regola: "Una scena, non un elenco di sintomi: un'ora precisa, un posto, una frase detta ad alta voce. Descrivi la sua situazione meglio di come saprebbe farlo lui. Deve essere così preciso da risultare quasi scomodo. È qui che si allarga il divario fra dove sta e dove vorrebbe essere.",
    errore: "Generalizzare. «Se soffri di mal di schiena» non è una scena: è una categoria, e nessuno si riconosce in una categoria.",
    peso: [0.08, 0.18],
  },
  {
    id: "fallimenti", n: 3, nome: "Meccanismi falliti",
    obiettivo: "Chiudere ogni altra porta, e alzare il dolore sopra la soglia.",
    regola: "Elenca tutto quello che ha già provato e spiega perché ognuna ha fallito, con un costo o un effetto preciso. Il narratore le ha provate DI PERSONA: è quello che gli dà autorità quando poi propone altro. Poi mostra dove finisce fra 3-5 anni se non cambia niente.",
    errore: "Elencare senza il costo: senza un numero o una conseguenza, sembra che le alternative funzionino e la nostra sia solo un'altra opzione.",
    peso: [0.10, 0.20],
  },
  {
    id: "radice", n: 4, nome: "Causa profonda",
    obiettivo: "Fargli dire «ah, ecco perché non ha mai funzionato».",
    regola: "Una causa sola, spiegata con un'immagine che può ripetere a qualcun altro. E soprattutto: la colpa si toglie di dosso a lui. Non era pigro, non ha sbagliato: nessuno gliel'aveva mai detto.",
    errore: "Colpevolizzare, anche solo di sfumatura. Un lettore che si sente accusato smette di leggere e non compra da chi lo accusa.",
    peso: [0.08, 0.18],
  },
  {
    id: "meccanismo", n: 5, nome: "Meccanismo unico",
    obiettivo: "Rendere la soluzione l'unica forma possibile di quella causa.",
    regola: "Il meccanismo deve avere la stessa forma della causa, pezzo per pezzo. E deve essere specifico da scheda tecnica: numeri, misure, tempi, date. Così specifico che nessun concorrente potrebbe rivendicarlo.",
    errore: "Restare generico. Un meccanismo che potrebbero dire anche gli altri non è un meccanismo: è una promessa travestita.",
    peso: [0.10, 0.22],
  },
  {
    id: "prova", n: 6, nome: "Storia di trasformazione",
    obiettivo: "Fargli passare da «funziona?» a «quello sarò io».",
    regola: "Prima persona, graduale, con una linea del tempo: cosa migliora la prima settimana, cosa la seconda, un dolore alla volta. I numeri d'insieme vengono dopo la scena, non al posto suo.",
    errore: "Risolvere tutto dal primo giorno. È l'errore che uccide la credibilità dell'intera pagina: nessuno crede a una guarigione immediata, e chi non crede a questo non crede più a niente di quello che ha letto prima.",
    peso: [0.10, 0.20],
  },
  {
    id: "obiezioni", n: 7, nome: "Obiezioni",
    obiettivo: "Togliere i cinque motivi per cui chi è arrivato fin qui ancora non compra.",
    regola: "Cinque testimonianze, ognuna che abbatte UNA obiezione, ognuna da una persona visibilmente diversa dalle altre — età, mestiere, città. Poi il ritorno sul nemico comune («perché il mio medico non me l'ha detto»), una FAQ breve, e la chiusura del cerchio «se è così buono, perché costa così poco».",
    errore: "Cinque testimonianze della stessa persona con nomi diversi: chi legge cerca qualcuno come sé, e se non lo trova le testimonianze non lavorano.",
    peso: [0.10, 0.22],
  },
  {
    id: "scarsita", n: 8, nome: "Scarsità e ancoraggio",
    obiettivo: "Far sembrare il prezzo un sollievo.",
    regola: "PRIMA si impila quanto costano tutte le alternative fallite, si costruisce la torre. POI si mette il nostro prezzo accanto. La scarsità dev'essere vera e verificabile: era finito, se ne producono tot a settimana, la finestra si chiude.",
    errore: "Dire il prezzo prima dell'ancoraggio. Un prezzo senza un metro accanto non significa niente, e una volta letto non si può più ancorare.",
    peso: [0.06, 0.15],
  },
  {
    id: "cta", n: 9, nome: "CTA e ribaltamento del rischio",
    obiettivo: "Togliere l'ultima ragione per rimandare.",
    regola: "Una garanzia in cui perdere è impossibile, detta senza clausole. Poi due futuri affiancati: uno in cui non cambia niente, uno in cui prova oggi.",
    errore: "Una garanzia con condizioni: ogni condizione è un motivo in più per aspettare, ed è esattamente il momento in cui non serve.",
    peso: [0.04, 0.12],
  },
  {
    id: "commenti", n: 10, nome: "Sezione commenti",
    obiettivo: "Chiudere i dubbi rimasti con voci che non sono la nostra.",
    regola: "Da 5 a 8 commenti che sembrano veri. I migliori sono lamentele che in realtà provano che funziona («è arrivato in ritardo ma»), e almeno uno deve sciogliere l'ultimo dubbio pratico: quanto ci mette ad arrivare, dove si compra.",
    errore: "Commenti tutti entusiasti: un muro di lodi si legge come finto, e brucia la credibilità di tutto quello che c'è sopra.",
    peso: [0.03, 0.10],
  },
];

export const beatById = (id: string): Beat | null => BEATS.find((b) => b.id === id) ?? null;
export const ORDINE: BeatId[] = BEATS.map((b) => b.id);

/** La banda di lunghezza del formato: sotto non sta in piedi, sopra non si finisce. */
export const PAROLE_MIN = 2000;
export const PAROLE_MAX = 3500;

/** Cinque obiezioni, cinque testimoni: sotto restano obiezioni scoperte. */
export const TESTIMONI = 5;

const ril = (regola: string, gravita: Gravita, cosa: string): Rilievo =>
  ({ regola, gravita, cosa, riga: null });

// ── Le sonde ───────────────────────────────────────────────────────────────

/** Una scena ha un'ora, un giorno o un luogo. Una categoria no. */
const RE_SCENA = /\b\d{1,2}[:.]\d{2}\b|\b(luned|marted|mercoled|gioved|venerd|sabato|domenica)\w*\b|\bin (cucina|bagno|macchina|ufficio|camera|salotto|garage)\b|\bdi (notte|mattina|sera)\b/i;

/** Il narratore ha provato di persona: senza, non ha autorità per proporre altro. */
const RE_PROVATO = /\b(ho provato|ho speso|ho comprato|ci ho messo|sono andat|mi hanno detto|ho fatto)/i;

/**
 * La colpa addosso al lettore: è il modo di perdere chi stava per crederci.
 *
 * Nessuna di queste sonde chiude con `\b`: dopo uno stem troncato come
 * «impegnat» c'è una lettera, quindi lì il confine di parola non esiste e la
 * sonda non matcherebbe mai. È il tipo di errore che non fallisce — tace, e
 * un controllo che tace sembra un controllo che passa.
 */
const RE_COLPA = /\b(colpa tua|è colpa (tua|vostra)|non ti sei impegnat|non hai voglia|se solo ti fossi|sei stat[oa] pigr|non ci hai provato abbastanza)/i;

/** La causa dichiarata: senza una frase causale, il beat 4 non fa il suo lavoro. */
const RE_CAUSA = /\b(il vero motivo|la vera ragione|il motivo per cui|perch[ée] in realt|quello che nessuno|la causa)/i;

/** La guarigione immediata: è la riga che fa crollare la credibilità della pagina. */
const RE_SUBITO = /\b(dal primo giorno|il primo giorno|gi[àa] dalla prima (volta|notte|sera)|in 24 ore|dopo (una|1) sola|subito dopo la prima|immediatamente risolt)/i;

/** La linea del tempo: la prova deve essere graduale, e la gradualità si vede. */
const RE_TEMPO = /\b(settimana|settimane|giorni|mese|mesi|il \d+° giorno|dopo \d+)\b/i;

/** Una garanzia c'è o non c'è. */
const RE_GARANZIA = /\b(garanzia|rimborso|soddisfatt|restitu|riprendi(amo)? indietro|30 giorni|60 giorni|90 giorni)\b/i;

/** Il prezzo, in qualunque ordine lo si scriva. */
const RE_PREZZO = /[€$£]\s?\d|\d+\s?[€$£]|\d+[.,]\d{2}\s?(euro|eur\b)|\b\d+\s?(euro|eur)\b/i;

/** Una lamentela travestita da prova: è il commento che lavora di più. */
const RE_LAMENTELA = /\b(in ritardo|tardi|scettic|dubbios|non ci credevo|pensavo fosse|all'inizio non|unico difetto|l'unica cosa)\b/i;

export type Pezzo = Partial<Record<BeatId, string>>;

/**
 * Il controllo dell'advertorial, beat per beat.
 *
 * Ogni rilievo che FERMA corrisponde a un difetto che si vede leggendo la
 * pagina finita, e che a quel punto costa una riscrittura: la colpa addosso al
 * lettore, la guarigione immediata, il prezzo senza ancoraggio.
 */
export function controlla(p: Pezzo): Rilievo[] {
  const out: Rilievo[] = [];
  const testo = ORDINE.map((id) => p[id] ?? "").join("\n\n");
  const totale = parole(testo);

  // ── Completezza ─────────────────────────────────────────────────────────
  const mancanti = BEATS.filter((b) => !(p[b.id] ?? "").trim());
  if (mancanti.length > 0) {
    out.push(ril("beat mancanti", "ferma",
      `Mancano ${mancanti.length} beat su 10: ${mancanti.map((b) => `${b.n}. ${b.nome}`).join(", ")}. `
      + "La struttura è una catena: un anello vuoto non si nota leggendo, si nota nel tasso di conversione."));
  }

  // ── Lunghezza e bilanciamento ───────────────────────────────────────────
  if (totale > 0 && totale < PAROLE_MIN) {
    out.push(ril("lunghezza", "avvisa",
      `${totale} parole: sotto ${PAROLE_MIN} i 10 beat non hanno lo spazio per lavorare, e il primo che si schiaccia è sempre la prova.`));
  }
  if (totale > PAROLE_MAX) {
    out.push(ril("lunghezza", "avvisa",
      `${totale} parole: sopra ${PAROLE_MAX} si perde chi era arrivato fino alla fine.`));
  }
  if (totale >= PAROLE_MIN) {
    for (const b of BEATS) {
      const q = parole(p[b.id] ?? "") / totale;
      if (q > b.peso[1] * 1.5) {
        out.push(ril(`peso · ${b.nome}`, "avvisa",
          `${b.nome} occupa il ${Math.round(q * 100)}% del pezzo (atteso fino al ${Math.round(b.peso[1] * 100)}%): quello che cresce qui lo toglie a un altro beat.`));
      }
    }
  }

  // ── Beat 2: una scena, non una categoria ────────────────────────────────
  const sit = p.situazione ?? "";
  if (sit && !RE_SCENA.test(sit)) {
    out.push(ril("beat 2 · scena", "avvisa",
      "La situazione non contiene un'ora, un giorno o un luogo: senza un ancoraggio concreto è una categoria, e in una categoria non si riconosce nessuno."));
  }

  // ── Beat 3: provate di persona, e col loro costo ────────────────────────
  const fal = p.fallimenti ?? "";
  if (fal) {
    if (!RE_PROVATO.test(fal)) {
      out.push(ril("beat 3 · autorità", "avvisa",
        "Il narratore non dice di averle provate di persona. È quello che gli dà il diritto di proporre altro: senza, è uno che vende."));
    }
    if (!/\d/.test(fal)) {
      out.push(ril("beat 3 · costo", "avvisa",
        "Nessun numero fra i tentativi falliti: senza un costo o una durata, le alternative sembrano ancora funzionanti."));
    }
  }

  // ── Beat 4: la causa, e la colpa che si toglie ──────────────────────────
  const rad = p.radice ?? "";
  if (rad) {
    if (RE_COLPA.test(rad)) {
      out.push(ril("beat 4 · colpa", "ferma",
        "Il beat della causa dà la colpa al lettore. È il contrario del suo lavoro: la colpa va tolta di dosso, o si perde chi stava per crederci."));
    }
    if (!RE_CAUSA.test(rad)) {
      out.push(ril("beat 4 · causa", "avvisa",
        "Nessuna frase che dichiari la causa («il vero motivo è…»). Senza, il lettore non arriva all'«ah, ecco perché»."));
    }
  }

  // ── Beat 5: la specificità da scheda tecnica ────────────────────────────
  const mec = p.meccanismo ?? "";
  if (mec && (mec.match(/\d/g) ?? []).length < 2) {
    out.push(ril("beat 5 · specificità", "ferma",
      "Il meccanismo non porta numeri. Un meccanismo generico potrebbero rivendicarlo anche i concorrenti: è una promessa travestita, e non regge lo stadio in cui serve."));
  }

  // ── Beat 6: gradualità ──────────────────────────────────────────────────
  const pro = p.prova ?? "";
  if (pro) {
    if (RE_SUBITO.test(pro)) {
      out.push(ril("beat 6 · troppo veloce", "ferma",
        "La trasformazione si risolve subito. È la riga che fa crollare tutta la pagina: chi non crede a questo non crede più nemmeno a quello che ha letto prima."));
    }
    if (!RE_TEMPO.test(pro)) {
      out.push(ril("beat 6 · linea del tempo", "avvisa",
        "Nessun riferimento temporale: senza settimane o giorni la trasformazione non si vede accadere, si dichiara."));
    }
  }

  // ── Beat 7: cinque persone diverse ──────────────────────────────────────
  const obi = p.obiezioni ?? "";
  if (obi) {
    // Un testimone si riconosce da un nome proprio a inizio riga o dopo un
    // trattino: e' come vengono scritte le testimonianze in questo formato.
    const nomi = new Set(
      (obi.match(/(?:^|\n)\s*["“]?([A-ZÀ-Þ][a-zà-ÿ]{2,})[ ,.]/gm) ?? [])
        .map((m) => m.replace(/[^A-Za-zÀ-ÿ]/g, "").toLowerCase()),
    );
    if (nomi.size < TESTIMONI) {
      out.push(ril("beat 7 · testimoni", "avvisa",
        `Si contano ${nomi.size} testimoni distinti su ${TESTIMONI}: chi legge cerca qualcuno come sé, e se non lo trova le testimonianze non lavorano.`));
    }
  }

  // ── Beat 8: l'ancora PRIMA del prezzo ───────────────────────────────────
  const sca = p.scarsita ?? "";
  if (sca) {
    const prezzi = [...sca.matchAll(new RegExp(RE_PREZZO.source, "gi"))].map((m) => m.index ?? 0);
    if (prezzi.length === 0) {
      out.push(ril("beat 8 · prezzo", "avvisa",
        "Nessun prezzo nel beat che deve farlo sembrare un sollievo."));
    } else if (prezzi.length === 1) {
      out.push(ril("beat 8 · ancoraggio", "ferma",
        "C'è un prezzo solo: il nostro. Un prezzo senza un metro accanto non significa niente — prima si impila quanto costano le alternative fallite, poi si mette il nostro. E una volta letto, non si può più ancorare."));
    }
  }

  // ── Beat 9: garanzia e due futuri ───────────────────────────────────────
  const cta = p.cta ?? "";
  if (cta && !RE_GARANZIA.test(cta)) {
    out.push(ril("beat 9 · garanzia", "avvisa",
      "Nessuna garanzia: chi è arrivato fin qui e non ha comprato è fermo su «e se non funziona». È l'unica cosa che quel beat deve togliere."));
  }

  // ── Beat 10: non un muro di lodi ────────────────────────────────────────
  const com = p.commenti ?? "";
  if (com) {
    const n = righe(com).filter((r) => r.length > 15).length;
    if (n < 5) {
      out.push(ril("beat 10 · commenti", "avvisa", `Solo ${n} commenti: sotto 5 non sembra una sezione, sembra due amici.`));
    }
    if (!RE_LAMENTELA.test(com)) {
      out.push(ril("beat 10 · troppo entusiasti", "avvisa",
        "Nessun commento con una riserva. Un muro di lodi si legge come finto e brucia la credibilità di tutto quello che c'è sopra: il commento che lavora di più è la lamentela che in realtà prova che funziona."));
    }
  }

  // ── La voce: le stesse regole della nativa, perché è la stessa persona ──
  out.push(...voce(testo));
  return out;
}

/**
 * Le regole di voce, comuni a tutti i formati lunghi.
 *
 * Sono le stesse di `nativa.ts` perché è la stessa persona a parlare: cambia
 * cosa può fare l'ad, non chi la scrive.
 */
export function voce(testo: string): Rilievo[] {
  const out: Rilievo[] = [];

  const lettere = numeriALettere(testo);
  if (lettere.length > 0) {
    const q = [...new Set(lettere.map((x) => x.parola.toLowerCase()))].slice(0, 5);
    out.push(ril("numeri a lettere", "avvisa",
      `I numeri vanno in cifre: ${q.join(", ")}. Una cifra si vede scorrendo, una parola va letta.`));
  }

  const em = (testo.match(/—/g) ?? []).length;
  if (em > 0) {
    out.push(ril("trattini lunghi", "avvisa",
      `${em} trattini lunghi: nessuno li scrive parlando, e in un pezzo che deve sembrare scritto da una persona si notano.`));
  }

  // Frasi di una o due parole: nel parlato non esistono, e in un pezzo lungo
  // fanno «da copy», che è esattamente l'effetto da evitare.
  const corte = righe(testo).flatMap(frasi).filter((f) => parole(f) > 0 && parole(f) <= 2);
  if (corte.length >= 3) {
    out.push(ril("frasi mozze", "avvisa",
      `${corte.length} frasi di una o due parole (${corte.slice(0, 3).map((c) => `«${c}»`).join(", ")}): il ritmo spezzato suona da pubblicità, non da persona che racconta.`));
  }
  return out;
}

/** Un rilievo che ferma basta a non mandarlo in pagina. */
export function pubblicabile(r: Rilievo[]): boolean {
  return !r.some((x) => x.gravita === "ferma");
}
