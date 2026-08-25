// Il formato «voce fuori campo»: una voce racconta, e sotto scorre qualcosa.
//
// È il formato più economico che esista in questo Studio, e la ragione è una
// sola: **nessuna clip deve parlare**. Il lip-sync è la parte cara e fragile
// della generazione — la bocca va cronometrata sulle parole, e se sbaglia si
// vede subito. Qui la voce è UNA, incisa una volta sul copione intero, e le
// clip sotto sono mute: costano meno, si rifanno senza toccare l'audio, e non
// possono andare fuori sincrono perché non c'è niente da sincronizzare.
//
// Due versioni, e la differenza NON è estetica: cambia cosa si vede quando la
// voce parla.
//
//   - `broll`    — non si vede nessuno. Prodotto, mani, oggetti, luoghi,
//                  numeri. È il formato giusto quando la prova sta nella cosa
//                  e non in chi la racconta;
//   - `racconto` — si vede il protagonista mentre la storia gli succede: lui
//                  compare, ma NON parla in camera. Le sue clip restano mute
//                  e la voce ci va sopra, esattamente come nel b-roll.
//
// La regola ferma che tiene in piedi tutte e due: **una bocca che si muove su
// una voce fuori campo butta l'ad**. Se il protagonista deve parlare, quello
// è un altro formato — «autority» o «podcast» — non questo.
//
// Puro: nessuna query, nessun I/O. Prove in `scripts/prova-voiceover.ts`.

import { contaParole, durataPerSpeech, parolePerDurata } from "./prompting";

export type ModoVoce = "broll" | "racconto";

/** Le durate che i motori video accettano: una clip si chiede così o niente. */
export const DURATE = [5, 8, 10] as const;

export type ScenaVoce = {
  idx: number;
  /** Il pezzo di racconto che questa clip copre. NON è una battuta recitata:
   *  serve a scrivere la regia e a cronometrare la voce. */
  testo: string;
  durata: number;
  parole: number;
  /** Cosa si vede: nel racconto il protagonista, nel b-roll mai. */
  conVolto: boolean;
  /** L'avviso su questa scena, quando c'è qualcosa da sapere prima di pagarla. */
  avviso?: string;
};

export type PianoVoce = {
  scene: ScenaVoce[];
  /** Quanto dura l'ad montata: la somma delle clip. */
  secondi: number;
  /** Gli avvisi che valgono per l'ad intera. */
  avvisi: string[];
};

/**
 * Il copione diventa scene.
 *
 * Il criterio è la VOCE, non il visivo: si taglia dove la voce fa una pausa —
 * fine frase — e ogni clip dura quanto il pezzo che copre. Una clip più corta
 * del suo pezzo di voce lascia un buco nero in mezzo all'ad, e una più lunga
 * lascia silenzio: sono i due modi in cui un montaggio a voce unica si rompe,
 * e nessuno dei due si vede finché non guardi il render.
 *
 * `maxScene` esiste perché il conto va fatto prima di premere: venti frasi
 * sono venti clip, e venti clip sono un preventivo, non un dettaglio.
 */
export function pianoVoiceover(copione: string, opts: {
  modo: ModoVoce;
  lingua?: string;
  /** Ogni quante scene torna il protagonista, nel modo racconto. */
  ogniQuante?: number;
  maxScene?: number;
}): PianoVoce {
  const lingua = opts.lingua ?? "it";
  const max = Math.max(1, opts.maxScene ?? 24);
  const ogni = Math.max(1, opts.ogniQuante ?? 2);

  const pezzi = spezza(copione, lingua);
  const avvisi: string[] = [];
  if (pezzi.length > max) {
    avvisi.push(`Il copione fa ${pezzi.length} clip: oltre ${max} il conto cresce più di quanto renda. Accorcia, o spezzalo in due ads.`);
  }

  const scene: ScenaVoce[] = pezzi.slice(0, max).map((testo, i) => {
    const parole = contaParole(testo);
    const durata = arrotondaAiMotori(durataPerSpeech(testo, lingua));
    const tetto = parolePerDurata(durata, lingua).max;
    // Nel racconto il volto NON sta in tutte le scene: un protagonista in ogni
    // inquadratura è un'ad che si guarda una volta. Alternare lui e ciò di cui
    // parla è quello che tiene sveglio chi guarda — ed è anche più economico,
    // perché le clip senza volto non hanno bisogno dei suoi riferimenti.
    const conVolto = opts.modo === "racconto" && i % ogni === 0;
    return {
      idx: i + 1, testo, parole, durata, conVolto,
      avviso: parole > tetto
        ? `${parole} parole per ${durata}s: la voce corre. Spezza la frase, o accetta un parlato veloce.`
        : undefined,
    };
  });

  if (opts.modo === "racconto" && scene.every((s) => s.conVolto)) {
    avvisi.push("Il protagonista è in ogni scena: senza stacchi su ciò di cui parla, l'ad è un ritratto lungo.");
  }
  if (scene.length === 0) {
    avvisi.push("Il copione è vuoto: senza parole non c'è niente da cronometrare.");
  }

  return { scene, secondi: scene.reduce((a, s) => a + s.durata, 0), avvisi };
}

/** La durata più vicina fra quelle che i motori accettano, mai per difetto:
 *  arrotondare in giù taglia l'ultima parola della frase. */
export function arrotondaAiMotori(secondi: number): number {
  for (const d of DURATE) if (d >= secondi) return d;
  return DURATE[DURATE.length - 1];
}

/**
 * Il copione in pezzi, uno per clip.
 *
 * Si taglia alla fine di una frase, e si accorpano le frasi troppo corte: una
 * clip da due parole costa come una da venti e non racconta niente. Se una
 * frase da sola sfora la clip più lunga, si spezza sulla virgola — mai a metà
 * di una parola, che nel parlato si sente.
 */
export function spezza(copione: string, lingua = "it"): string[] {
  const frasi = copione
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+/)
    .map((f) => f.trim())
    .filter(Boolean);

  const tettoMax = parolePerDurata(DURATE[DURATE.length - 1], lingua).max;
  const minUtile = parolePerDurata(DURATE[0], lingua).min;

  const out: string[] = [];
  for (const frase of frasi) {
    if (contaParole(frase) <= tettoMax) {
      // Accorpa quando il pezzo precedente è troppo corto per reggere una clip.
      const ultimo = out[out.length - 1];
      if (ultimo && contaParole(ultimo) < minUtile && contaParole(`${ultimo} ${frase}`) <= tettoMax) {
        out[out.length - 1] = `${ultimo} ${frase}`;
      } else {
        out.push(frase);
      }
      continue;
    }
    // Frase troppo lunga per una clip sola: si divide sulle virgole.
    let corrente = "";
    for (const pezzo of frase.split(/(?<=,)\s+/)) {
      const prova = corrente ? `${corrente} ${pezzo}` : pezzo;
      if (contaParole(prova) > tettoMax && corrente) {
        out.push(corrente.trim());
        corrente = pezzo;
      } else {
        corrente = prova;
      }
    }
    if (corrente.trim()) out.push(corrente.trim());
  }
  return out;
}

/**
 * Il prompt della scena, nel mondo giusto.
 *
 * Nel b-roll non compare nessuno, e va detto: senza, il modello mette una
 * persona in campo — è la sua idea di «scena» — e quella persona non è
 * nessuno. Nel racconto il protagonista c'è ma **non parla**: la bocca chiusa
 * è un'istruzione, non un dettaglio, perché una bocca che si muove su una
 * voce fuori campo è il difetto che butta l'ad.
 */
export function promptScenaVoce(opts: {
  modo: ModoVoce; conVolto: boolean; cosaSiVede: string; luogo?: string | null;
}): string {
  const righe = [opts.cosaSiVede.trim()];
  if (opts.luogo?.trim()) righe.push(`Setting: ${opts.luogo.trim()}.`);
  righe.push(
    opts.conVolto
      ? "The character is present and does NOT speak: mouth closed, natural expression — this clip is covered by a voice-over, and moving lips would fight the narration."
      : "No people in frame, no faces, no hands speaking to camera.",
  );
  righe.push("No text, no captions, no logos, no watermarks.");
  return righe.join(" ");
}
