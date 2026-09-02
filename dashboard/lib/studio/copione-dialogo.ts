// L'interprete del copione a due voci: chi dice cosa, in un podcast.
//
// Un'intervista non è un copione qualunque: ogni battuta appartiene a UNA
// delle due persone, e sbagliare l'attribuzione significa girare la clip col
// volto sbagliato — te ne accorgi in montaggio, cioè dopo aver pagato.
//
// Regole ferme:
//
// 1. **Si legge quello che c'è scritto.** Quando il copione dichiara chi
//    parla («Marco:», «HOST:», «D:»), l'attribuzione è una lettura, non
//    un'inferenza — e una lettura non cambia risposta a ogni chiamata. Il
//    modello si scomoda solo quando i marcatori non ci sono.
// 2. **Chi conduce non si indovina dal nome** ma da cosa fa: le domande le
//    fa il conduttore. Se un solo parlante fa domande, quello conduce; se il
//    conto è pari, conduce chi apre — è la convenzione di ogni podcast.
// 3. **Una battuta lunga non diventa una clip lunga.** Il motore regge 15
//    secondi: sopra il taglio si fa sul confine di frase, mai a metà parola,
//    e le parti restano dello stesso parlante. Una clip che accelera il
//    parlato per starci dentro è una clip da rifare.
// 4. **Quello che non si capisce si dichiara.** Righe senza attribuzione,
//    un terzo parlante, battute vuote: avvisi in chiaro, mai una scelta
//    silenziosa.
//
// Puro: nessuna query, nessun I/O. Le prove stanno in scripts/prova-dialogo.ts.

import { parolePerDurata } from "@/lib/studio/prompting";

export type Ruolo = "conduce" | "ospite";

export type BattutaDialogo = {
  idx: number;
  ruolo: Ruolo;
  /** il nome come compare nel copione, quando c'era */
  nome: string | null;
  speech: string;
  /** secondi: quelli dichiarati dal copione, o stimati dalle parole */
  durata: number;
  stimata: boolean;
  /** l'indicazione visiva fra quadre ([ON SCREEN: …]), se c'era */
  indicazione: string | null;
  /** true quando la battuta è un pezzo di una più lunga, spezzata */
  spezzata: boolean;
};

export type EsitoDialogo = {
  battute: BattutaDialogo[];
  /** false quando il copione non dichiarava chi parla: decide il modello */
  riconosciuto: boolean;
  /** i nomi trovati, mappati sui due ruoli */
  nomi: { conduce: string | null; ospite: string | null };
  avvisi: string[];
  durataTotale: number;
};

/** Il massimo che il motore video regge per clip. */
const DURATA_MAX = 15;
/** Il taglio punta qui: sotto il massimo, per lasciare respiro al parlato. */
const DURATA_TAGLIO = 11;
const PAROLE_SEC = 2.6;

const RE_TEMPO = /\[\s*(\d{1,2})[:.](\d{2})\s*[–—\-−]\s*(\d{1,2})[:.](\d{2})\s*\]/;
const RE_DIREZIONE = /\[\s*(?:ON[\s-]?SCREEN|VISUALS?|B[\s-]?ROLL|A\s+SCHERMO|SCHERMO|VIDEO|SCENA|INQUADRATURA)\s*:\s*([^\]]*?)\s*\]/gi;

// Il marcatore del parlante: sta a inizio riga, è corto, e finisce con i due
// punti. Il limite di parole è quello che tiene fuori una frase che per caso
// contiene i due punti («Il punto è questo: nessuno dorme»).
const RE_PARLANTE = /^\s*(?:\*\*)?([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.\- ]{0,28}?)(?:\*\*)?\s*[:：]\s*(.*)$/;

/** I marcatori generici che dichiarano il ruolo senza dire il nome. */
const RUOLI_NOTI: Record<string, Ruolo> = {
  d: "conduce", q: "conduce", host: "conduce", conduttore: "conduce",
  intervistatore: "conduce", interviewer: "conduce", domanda: "conduce",
  r: "ospite", a: "ospite", ospite: "ospite", guest: "ospite",
  intervistato: "ospite", risposta: "ospite", esperto: "ospite",
};

/**
 * Un'etichetta con i due punti NON e' un parlante per il solo fatto di stare
 * a inizio riga. «Reason number one:», «Punto 2:», «Step three:» sono titoli
 * di paragrafo — e letti come nomi producono «cinque parlanti» in un'ad a
 * una voce. Un nome: niente cifre, niente numeri a lettere, niente «numero»,
 * e al massimo due parole — salvo che sia uno dei nomi dati o un marcatore.
 */
const RE_NUMERO = /\b(\d+|numero|number|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|primo|secondo|terzo)\b/i;
function eNome(etichetta: string, nomi: { conduce?: string | null; ospite?: string | null }): boolean {
  const k = etichetta.toLowerCase().replace(/[^a-zà-ÿ]/g, "");
  if (nomi.conduce && nomi.conduce.toLowerCase().replace(/[^a-zà-ÿ]/g, "") === k) return true;
  if (nomi.ospite && nomi.ospite.toLowerCase().replace(/[^a-zà-ÿ]/g, "") === k) return true;
  if (RUOLI_NOTI[k]) return true;
  if (RE_NUMERO.test(etichetta)) return false;
  return conta(etichetta) <= 2;
}

/** Il marcatore dice che parla chi conduce: il suo nome, o un ruolo noto. */
function eMarcatoreConduce(nome: string | null, nomi: { conduce?: string | null }): boolean {
  if (!nome) return false;
  const k = nome.toLowerCase().replace(/[^a-zà-ÿ]/g, "");
  if (nomi.conduce && nomi.conduce.toLowerCase().replace(/[^a-zà-ÿ]/g, "") === k) return true;
  return RUOLI_NOTI[k] === "conduce";
}

function pulisci(riga: string): string {
  return riga.replace(/\*\*|__|(?<!\S)\*|\*(?!\S)/g, "").replace(/\s+/g, " ").trim();
}

function conta(testo: string): number {
  return testo.split(/\s+/).filter(Boolean).length;
}

/** Le frasi di una battuta: il taglio non passa mai in mezzo a una. */
function frasi(testo: string): string[] {
  const pezzi = testo.match(/[^.!?…]+(?:[.!?…]+|$)/g) ?? [testo];
  return pezzi.map((p) => p.trim()).filter(Boolean);
}

/**
 * Spezza una battuta troppo lunga in più clip dello STESSO parlante,
 * tagliando sul confine di frase. Una frase che da sola sfora resta intera:
 * meglio una clip lunga dichiarata che una frase mozzata.
 */
function spezza(speech: string, durata: number): { speech: string; durata: number }[] {
  if (durata <= DURATA_MAX) return [{ speech, durata }];
  const pezzi: { speech: string; durata: number }[] = [];
  let buffer = "";
  const chiudi = () => {
    if (!buffer.trim()) return;
    pezzi.push({ speech: buffer.trim(), durata: Math.max(2, Math.round(conta(buffer) / PAROLE_SEC)) });
    buffer = "";
  };
  for (const f of frasi(speech)) {
    const prova = buffer ? `${buffer} ${f}` : f;
    if (buffer && conta(prova) / PAROLE_SEC > DURATA_TAGLIO) { chiudi(); buffer = f; }
    else buffer = prova;
  }
  chiudi();
  return pezzi.length ? pezzi : [{ speech, durata }];
}

/**
 * Legge un copione a due voci.
 *
 * `nomi` sono i nomi degli avatar già scelti nel progetto: quando il copione
 * usa quelli, l'attribuzione è certa. Senza, si ricava dai marcatori generici
 * o da chi fa le domande.
 */
export function leggiDialogo(
  testo: string,
  nomi: { conduce?: string | null; ospite?: string | null } = {},
  opzioni: {
    /**
     * «Uno in campo»: il copione E' dell'ospite. Chi conduce esiste solo
     * dove e' marcato (il suo nome, «Intervistatore:», «D:»); tutto il resto
     * e' la persona in campo che parla. Qui non c'e' niente da inferire —
     * quindi il modello non si scomoda mai, e «riconosciuto» e' sempre vero.
     */
    singolo?: boolean;
  } = {},
): EsitoDialogo {
  const avvisi: string[] = [];
  const righe = testo.replace(/\r\n?/g, "\n").split("\n");

  // Primo giro: righe → blocchi con il nome dichiarato, se c'è.
  type Grezza = { nome: string | null; testo: string; durata: number | null; indicazione: string | null };
  const grezze: Grezza[] = [];
  let orfane = 0;
  // Una riga vuota e' uno stacco: nel modo singolo chiude il paragrafo, e il
  // paragrafo dopo e' un'altra battuta. I copioni a una voce sono scritti
  // cosi' — un blocco per idea — e fonderli in un unico muro perde i confini
  // che l'autore aveva messo.
  let stacco = false;

  for (const rigaRaw of righe) {
    let riga = rigaRaw.trim();
    if (!riga || /^[-–—_=*]{3,}$/.test(riga)) { stacco = true; continue; }

    // La durata dichiarata dal copione vince sempre sulla stima.
    let durata: number | null = null;
    const t = riga.match(RE_TEMPO);
    if (t) {
      const da = Number(t[1]) * 60 + Number(t[2]);
      const a = Number(t[3]) * 60 + Number(t[4]);
      if (a > da) durata = a - da;
      riga = riga.replace(RE_TEMPO, " ").trim();
    }

    // Le direzioni visive escono dal parlato: non si recitano.
    let indicazione: string | null = null;
    riga = riga.replace(RE_DIREZIONE, (_m, dentro: string) => {
      indicazione = indicazione ? `${indicazione}; ${dentro.trim()}` : dentro.trim();
      return " ";
    }).trim();

    const m = riga.match(RE_PARLANTE);
    const nome = m && conta(m[1]) <= 3 && eNome(pulisci(m[1]), nomi) ? pulisci(m[1]) : null;
    const parlato = pulisci(nome && m ? m[2] : riga);
    const dopoStacco = stacco;
    stacco = false;

    if (nome) {
      grezze.push({ nome, testo: parlato, durata, indicazione });
    } else if (grezze.length > 0 && !(opzioni.singolo && (dopoStacco || eMarcatoreConduce(grezze[grezze.length - 1].nome, nomi)))) {
      // Una riga senza marcatore continua l'ultima battuta: è così che i
      // copioni scrivono i paragrafi lunghi. Nel modo singolo NON continua
      // una domanda: la domanda fuori campo è una riga, e quello che segue è
      // di chi risponde — o la risposta finirebbe nella bocca di chi non è
      // in campo.
      const ultima = grezze[grezze.length - 1];
      ultima.testo = `${ultima.testo} ${parlato}`.trim();
      if (durata) ultima.durata = (ultima.durata ?? 0) + durata;
      if (indicazione) ultima.indicazione = ultima.indicazione ? `${ultima.indicazione}; ${indicazione}` : indicazione;
    } else if (parlato) {
      // Testo prima di qualunque marcatore: non si sa di chi è. Nel modo
      // singolo si sa: è di chi risponde, e non è un'orfana.
      if (!(opzioni.singolo && grezze.length > 0)) orfane++;
      grezze.push({ nome: null, testo: parlato, durata, indicazione });
    }
  }

  const conNome = grezze.filter((g) => g.nome);

  // ── Uno in campo: monologo dell'ospite, domande solo dove marcate ───────
  if (opzioni.singolo) {
    const norm0 = (x: string) => x.toLowerCase().replace(/[^a-zà-ÿ]/g, "");
    const eConduce = (n: string) =>
      (nomi.conduce && norm0(nomi.conduce) === norm0(n)) || RUOLI_NOTI[norm0(n)] === "conduce";
    const battute: BattutaDialogo[] = [];
    let lunghe = 0;
    for (const g of grezze) {
      if (!g.testo.trim() && !g.indicazione) continue;
      const ruolo: Ruolo = g.nome && eConduce(g.nome) ? "conduce" : "ospite";
      const durata = g.durata ?? Math.max(2, Math.round(conta(g.testo) / PAROLE_SEC));
      const pezzi = spezza(g.testo, durata);
      if (pezzi.length > 1) lunghe++;
      pezzi.forEach((p, i) => battute.push({
        idx: battute.length, ruolo, nome: g.nome, speech: p.speech,
        durata: Math.min(DURATA_MAX, Math.max(2, p.durata)), stimata: g.durata === null,
        indicazione: i === 0 ? g.indicazione : null, spezzata: pezzi.length > 1,
      }));
    }
    if (battute.length === 0) {
      return { battute: [], riconosciuto: false, nomi: { conduce: nomi.conduce ?? null, ospite: nomi.ospite ?? null }, avvisi: ["Il copione e' vuoto."], durataTotale: 0 };
    }
    const domande = battute.filter((b) => b.ruolo === "conduce").length;
    if (domande === 0) avvisi.push("Uno in campo: tutto il copione e' di chi risponde. Le domande fuori campo, se ci sono, vanno marcate «Intervistatore:».");
    else avvisi.push(`Uno in campo: ${domande} domande fuori campo (mute in clip), il resto e' di chi risponde.`);
    if (lunghe > 0) avvisi.push(`${lunghe} battute superavano i ${DURATA_MAX}s di una clip: spezzate sul confine di frase, stesso parlante.`);
    const sforate = battute.filter((b) => conta(b.speech) > parolePerDurata(b.durata).max).length;
    if (sforate > 0) avvisi.push(`${sforate} clip hanno più parole di quante ne regga la loro durata: accorcia il testo o allunga la clip.`);
    return {
      battute, riconosciuto: true,
      nomi: { conduce: nomi.conduce ?? null, ospite: nomi.ospite ?? null },
      avvisi, durataTotale: battute.reduce((t, b) => t + b.durata, 0),
    };
  }

  const riconosciuto = conNome.length >= 2;
  if (!riconosciuto) {
    return {
      battute: [], riconosciuto: false,
      nomi: { conduce: nomi.conduce ?? null, ospite: nomi.ospite ?? null },
      avvisi: ["Il copione non dichiara chi parla: l'attribuzione la fa il modello, poi si rivede."],
      durataTotale: 0,
    };
  }
  if (orfane > 0) avvisi.push(`${orfane} righe prima del primo parlante: attribuite a chi apre.`);

  // I nomi distinti, in ordine di apparizione.
  const distinti: string[] = [];
  for (const g of conNome) if (g.nome && !distinti.some((d) => d.toLowerCase() === g.nome!.toLowerCase())) distinti.push(g.nome);
  if (distinti.length > 2) {
    avvisi.push(`Parlanti trovati: ${distinti.join(", ")}. Un'intervista ne regge due — gli altri vanno al ruolo più vicino.`);
  }

  // Chi conduce: prima i nomi del progetto, poi i marcatori generici, poi
  // le domande — chi ne fa di più conduce; a pari merito conduce chi apre.
  const norm = (s: string) => s.toLowerCase().replace(/[^a-zà-ÿ]/g, "");
  const ruoloDi = new Map<string, Ruolo>();
  for (const n of distinti) {
    const k = norm(n);
    if (nomi.conduce && norm(nomi.conduce) === k) ruoloDi.set(n, "conduce");
    else if (nomi.ospite && norm(nomi.ospite) === k) ruoloDi.set(n, "ospite");
    else if (RUOLI_NOTI[k]) ruoloDi.set(n, RUOLI_NOTI[k]);
  }
  if (ruoloDi.size === 0 && distinti.length >= 2) {
    const domande = new Map<string, number>();
    for (const g of conNome) if (g.nome && g.testo.includes("?")) domande.set(g.nome, (domande.get(g.nome) ?? 0) + 1);
    const [primo, secondo] = distinti;
    const dPrimo = domande.get(primo) ?? 0, dSecondo = domande.get(secondo) ?? 0;
    const conduce = dSecondo > dPrimo ? secondo : primo;
    ruoloDi.set(conduce, "conduce");
    ruoloDi.set(conduce === primo ? secondo : primo, "ospite");
    avvisi.push(`Conduce ${conduce}${dPrimo === dSecondo ? " (apre l'intervista)" : " (fa le domande)"} — si cambia con un clic.`);
  }
  // Chi resta fuori (terzi parlanti, o il secondo quando il primo era noto).
  const usati = new Set(ruoloDi.values());
  for (const n of distinti) {
    if (ruoloDi.has(n)) continue;
    ruoloDi.set(n, usati.has("conduce") && !usati.has("ospite") ? "ospite" : usati.has("ospite") ? "conduce" : "ospite");
    usati.add(ruoloDi.get(n)!);
  }

  const nomeDi = (r: Ruolo) => distinti.find((n) => ruoloDi.get(n) === r) ?? null;
  const apre = ruoloDi.get(distinti[0]) ?? "conduce";

  // Secondo giro: le battute vere, spezzate quando non stanno in una clip.
  const battute: BattutaDialogo[] = [];
  let lunghe = 0;
  for (const g of grezze) {
    if (!g.testo.trim() && !g.indicazione) continue;
    const ruolo = g.nome ? (ruoloDi.get(g.nome) ?? "ospite") : apre;
    const stimaDurata = Math.max(2, Math.round(conta(g.testo) / PAROLE_SEC));
    const durata = g.durata ?? stimaDurata;
    const pezzi = spezza(g.testo, durata);
    if (pezzi.length > 1) lunghe++;
    pezzi.forEach((p, i) => {
      battute.push({
        idx: battute.length,
        ruolo,
        nome: g.nome,
        speech: p.speech,
        durata: Math.min(DURATA_MAX, Math.max(2, p.durata)),
        stimata: g.durata === null,
        // L'indicazione visiva resta sul primo pezzo: vale per l'inizio.
        indicazione: i === 0 ? g.indicazione : null,
        spezzata: pezzi.length > 1,
      });
    });
  }

  if (lunghe > 0) {
    avvisi.push(`${lunghe} battute superavano i ${DURATA_MAX}s di una clip: spezzate sul confine di frase, stesso parlante.`);
  }
  // Il budget di parole: una clip che ne ha troppe accelera il parlato.
  const sforate = battute.filter((b) => conta(b.speech) > parolePerDurata(b.durata).max).length;
  if (sforate > 0) {
    avvisi.push(`${sforate} clip hanno più parole di quante ne regga la loro durata: accorcia il testo o allunga la clip.`);
  }

  return {
    battute,
    riconosciuto: true,
    nomi: { conduce: nomeDi("conduce"), ospite: nomeDi("ospite") },
    avvisi,
    durataTotale: battute.reduce((t, b) => t + b.durata, 0),
  };
}
