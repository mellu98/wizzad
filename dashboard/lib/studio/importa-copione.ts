// Capire un copione incollato da fuori.
//
// Il formato è quello in cui i copywriter scrivono le VSL:
//
//   **[00:00 – 00:02]** *[ON SCREEN: mostra uno store anonimo]*
//   Questo è un cimitero di soldi.
//   ---
//   **[00:07 – 00:14]**
//   Ho costruito un brand da zero…
//
// Tre variabili da capire, e nessuna richiede un modello — è testo
// strutturato, e «questa riga è un timestamp?» non ammette una risposta che
// cambia a ogni chiamata:
//
//   1. i TIMESTAMP [MM:SS – MM:SS] delimitano le scene e ne fissano la durata
//      VERA — il ritmo l'ha già deciso chi ha scritto l'ad;
//   2. le PARENTESI [ON SCREEN: …] (o qualunque direzione fra quadre che non
//      sia un tempo) sono l'indicazione visiva: non è la battuta — nessuno la
//      deve pronunciare — è ciò che la regia deve realizzare;
//   3. il resto è la BATTUTA, ripulita dal markdown.
//
// I separatori `---` raggruppano in blocchi narrativi; un paragrafo senza
// timestamp diventa una scena con durata STIMATA dalle parole, dichiarata
// come stima. Gli sforamenti (durata oltre il motore, parole oltre il budget
// della clip) non si correggono in silenzio: si dichiarano, e decide il CEO.
//
// Puro: nessuna query, nessun I/O. Le prove stanno in scripts/prova-importa.ts.

import { parolePerDurata } from "@/lib/studio/prompting";

export type ScenaImportata = {
  idx: number;
  /** secondi dall'inizio, quando il copione li dichiara */
  da: number | null;
  a: number | null;
  durata: number;
  /** true quando la durata non era scritta ed è stimata dalle parole */
  stimata: boolean;
  speech: string;
  /** l'indicazione visiva fra quadre ([ON SCREEN: …]), se c'era */
  indicazione: string | null;
  /** il blocco narrativo (i separatori ---), utile a leggere la struttura */
  blocco: number;
};

export type EsitoImport = {
  scene: ScenaImportata[];
  avvisi: string[];
  durataTotale: number;
};

/** Il massimo che il motore video regge per clip: oltre, va diviso o accorciato. */
const DURATA_MAX_MOTORE = 15;
/** Parole al secondo della stima, la stessa del resto dello Studio. */
const PAROLE_SEC = 2.6;

const RE_TEMPO = /\[\s*(\d{1,2})[:.](\d{2})\s*[–—\-−]\s*(\d{1,2})[:.](\d{2})\s*\]/;
// Una direzione fra quadre col SUO nome: [ON SCREEN: …], [VISUAL: …],
// [B-ROLL: …], [A SCHERMO: …]. L'etichetta è obbligatoria: una quadra
// qualunque nel parlato («[Gymshark]») non è una direzione e non si tocca.
const RE_DIREZIONE = /\[\s*(?:ON[\s-]?SCREEN|VISUALS?|B[\s-]?ROLL|A\s+SCHERMO|SCHERMO|VIDEO|SCENA|INQUADRATURA)\s*:\s*([^\]]*?)\s*\]/gi;

function pulisci(riga: string): string {
  return riga
    .replace(/\*\*|__|(?<!\S)\*|\*(?!\S)/g, "") // markdown: grassetti e corsivi
    .replace(/\s+/g, " ")
    .trim();
}

function secondi(m: RegExpMatchArray): { da: number; a: number } {
  return {
    da: Number(m[1]) * 60 + Number(m[2]),
    a: Number(m[3]) * 60 + Number(m[4]),
  };
}

function conteggioParole(testo: string): number {
  return testo.split(/\s+/).filter(Boolean).length;
}

export function importaCopione(testo: string, lingua: string = "it"): EsitoImport {
  const righe = String(testo ?? "").replace(/\r\n?/g, "\n").split("\n");
  const avvisi: string[] = [];

  type Grezzo = { da: number | null; a: number | null; speechRighe: string[]; direzioni: string[]; blocco: number };
  const blocchi: Grezzo[] = [];
  let corrente: Grezzo | null = null;
  let blocco = 1;

  const chiudi = () => { if (corrente) { blocchi.push(corrente); corrente = null; } };

  for (const grezza of righe) {
    const riga = grezza.trim();
    if (!riga) continue;

    // Il separatore narrativo: chiude la scena e apre un blocco nuovo.
    if (/^-{3,}$/.test(riga)) { chiudi(); blocco += 1; continue; }

    const tempo = riga.match(RE_TEMPO);
    if (tempo) {
      // Un timestamp apre SEMPRE una scena nuova, anche incollato ad altro
      // sulla stessa riga («**[00:00 – 00:02]***[ON SCREEN: …]*»).
      chiudi();
      const { da, a } = secondi(tempo);
      corrente = { da, a, speechRighe: [], direzioni: [], blocco };
      // Quello che resta sulla riga dopo il tempo può essere una direzione
      // o l'inizio della battuta: si processa come una riga qualunque.
      const resto = riga.replace(RE_TEMPO, " ");
      assorbi(resto, corrente);
      continue;
    }

    if (!corrente) corrente = { da: null, a: null, speechRighe: [], direzioni: [], blocco };
    assorbi(riga, corrente);
  }
  chiudi();

  function assorbi(riga: string, sc: Grezzo) {
    // Prima le direzioni fra quadre: si estraggono e si tolgono dal parlato.
    let resto = riga;
    for (const m of riga.matchAll(RE_DIREZIONE)) {
      const dentro = pulisci(m[1] ?? "");
      // Una quadra che contiene un tempo non è una direzione (già gestita).
      if (dentro && !RE_TEMPO.test(m[0])) sc.direzioni.push(dentro);
      resto = resto.replace(m[0], " ");
    }
    const parlato = pulisci(resto);
    if (parlato) sc.speechRighe.push(parlato);
  }

  // ── Dai blocchi grezzi alle scene, con le durate e gli avvisi ───────────
  const scene: ScenaImportata[] = [];
  let idx = 0;
  for (const b of blocchi) {
    const speech = b.speechRighe.join(" ").trim();
    const indicazione = b.direzioni.join(" · ").trim() || null;
    // Una quadra da sola (solo direzione, nessuna battuta) non è una scena:
    // si aggancia alla scena successiva? No — resta una scena muta dichiarata
    // solo se ha una direzione; una riga vuota si scarta.
    if (!speech && !indicazione) continue;
    idx += 1;

    let durata: number;
    let stimata = false;
    if (b.da != null && b.a != null && b.a > b.da) {
      durata = b.a - b.da;
    } else {
      durata = Math.max(3, Math.round(conteggioParole(speech) / PAROLE_SEC));
      stimata = true;
      avvisi.push(`Scena ${idx}: senza timestamp — durata stimata ${durata}s dalle parole.`);
    }
    if (durata > DURATA_MAX_MOTORE) {
      avvisi.push(`Scena ${idx}: ${durata}s superano il massimo del motore (${DURATA_MAX_MOTORE}s) — va divisa in due o accorciata prima di girare.`);
    }
    if (speech) {
      const budget = parolePerDurata(Math.min(durata, DURATA_MAX_MOTORE), lingua);
      const parole = conteggioParole(speech);
      if (parole > budget.max) {
        avvisi.push(`Scena ${idx}: ${parole} parole in ${durata}s — il budget è ~${budget.max}: il modello accelererebbe il parlato o taglierebbe la frase. Da alleggerire in Lavagna.`);
      }
    }
    if (!speech && indicazione) {
      avvisi.push(`Scena ${idx}: solo indicazione visiva, nessuna battuta — nascerà muta.`);
    }
    if (speech && indicazione) {
      avvisi.push(`Scena ${idx}: B-ROLL (${indicazione.slice(0, 60)}…) — clip muta, la battuta va in voce fuori campo.`);
    }

    scene.push({ idx, da: b.da, a: b.a, durata, stimata, speech, indicazione, blocco: b.blocco });
  }

  if (scene.length === 0) avvisi.push("Nessuna scena riconosciuta: il testo non contiene battute né direzioni.");

  return {
    scene,
    avvisi,
    durataTotale: scene.reduce((s, x) => s + x.durata, 0),
  };
}
