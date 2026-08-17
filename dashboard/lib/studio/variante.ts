// La variante di un'ad: cosa cambia, cosa resta, cosa è già stato pagato.
//
// File **puro**: nessuna query, nessun I/O, nessuna chiamata a modelli. È la
// stessa scelta di `lib/ruota.ts` e `lib/utilizzo-conti.ts`, e qui il motivo è
// il più concreto di tutti: da questa funzione dipende quali clip vengono
// riusate e quali rigenerate, cioè quanto costa la variante. Una decisione così
// si verifica riproducendola.
//
// Perché non lo fa un modello. Allineare due copioni è confronto di testo, non
// creatività: un modello darebbe una risposta diversa a ogni chiamata, e la
// domanda «questa scena è la stessa di prima?» non ammette una risposta che
// cambia. Il modello serve dopo, per riscrivere la regia delle scene che sono
// davvero cambiate.
//
// Il valore vero della variante è il RIUSO. Se cambi solo l'apertura, le altre
// otto clip esistono già e sono già state pagate: rigenerarle è pagare due
// volte lo stesso lavoro.

/** Come si normalizza una battuta prima di confrontarla. */
function parole(testo: string): string[] {
  return (testo ?? "")
    .toLowerCase()
    .normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((p) => p.length > 1);
}

/**
 * Quanto due battute si somigliano, da 0 a 1 (coefficiente di Dice sui token).
 *
 * Sui testi corti Dice regge meglio di Jaccard: due frasi che condividono metà
 * delle parole danno 0,66 invece di 0,5, ed è più vicino a come una persona
 * legge «è la stessa frase con una parola cambiata».
 */
export function somiglianza(a: string, b: string): number {
  const A = new Set(parole(a));
  const B = new Set(parole(b));
  if (A.size === 0 && B.size === 0) return 1;
  if (A.size === 0 || B.size === 0) return 0;
  let comuni = 0;
  for (const p of A) if (B.has(p)) comuni++;
  return (2 * comuni) / (A.size + B.size);
}

/**
 * Due battute sono LA STESSA solo se, normalizzate, sono identiche parola per
 * parola. Non «molto simili»: identiche.
 *
 * Sembra pignolo e non lo è. Riusare una clip significa riusare il suo AUDIO:
 * quella clip pronuncia le parole di prima. Se la battuta è cambiata di una
 * sola parola, la clip riusata dice una cosa e il copione ne dice un'altra — e
 * te ne accorgi guardando l'ad montata, cioè dopo. Una somiglianza dell'88%
 * basta a dire «è lo stesso punto dell'ad», non basta a dire «è la stessa
 * frase».
 *
 * La normalizzazione toglie solo ciò che non si sente: maiuscole, accenti,
 * punteggiatura, numerazione incollata. Quelle non cambiano il parlato.
 */
export function stessaBattuta(a: string, b: string): boolean {
  return parole(a).join(" ") === parole(b).join(" ");
}
/**
 * Sotto questa soglia due battute non sono nemmeno lo stesso posto nell'ad:
 * non vanno accoppiate, perché accoppiarle butterebbe via una scena buona per
 * sostituirla con una che non c'entra.
 */
export const SOGLIA_SLOT = 0.28;

/**
 * Sopra questa somiglianza la battuta è stata RITOCCATA, non riscritta: il
 * visivo è lo stesso e cambiano le parole.
 *
 * Serve la terza banda perché con due sole — identica o cambiata — il caso d'uso
 * vero non veniva servito. Sul copione reale di un'ad da 28 scene riscritta per
 * un altro pubblico l'allineamento è perfetto (1→1 fino a 28→28) e il verdetto è
 * 5 uguali e 23 cambiate: corretto, e inutile. Perché fra quelle 23 ce ne sono
 * sei in cui è cambiato solo il nome —
 *
 *   «Luca guarda il telefono due secondi, lo gira a faccia in giù, riprende il caffè»
 *   «Guarda il telefono due secondi, lo gira a faccia in giù, riprende il caffè»
 *
 * — e rigenerare quel frame è pagare due volte lo stesso fotogramma.
 *
 * **La soglia è alta di proposito.** Il ridoppio rifà la bocca, non il gesto: se
 * la nuova battuta descrive un'azione diversa, il labiale torna e il gesto no.
 * Meglio mandare una scena dubbia nella banda che rifà tutto — costa 65
 * centesimi — che consegnare un'ad in cui il visivo non c'entra con l'audio.
 *
 * 0,72 sui dati veri prende sei scene su ventitré: 0.96, 0.90, 0.81, 0.76, 0.75,
 * 0.75. Lascia fuori 0.69 e 0.63, dove il soggetto della frase cambia davvero.
 */
export const SOGLIA_RITOCCO = 0.72;

/** Il costo di lasciare una battuta senza coppia: basso, ma non zero. */
const COSTO_BUCO = 0.05;

export type Riga = { idx: number; testo: string };

export type Passo =
  | { tipo: "uguale"; originale: Riga; nuovo: Riga; sim: number }
  /** parole ritoccate, stesso visivo: frame e regia restano, l'audio si ridoppia */
  | { tipo: "ritocco"; originale: Riga; nuovo: Riga; sim: number }
  | { tipo: "cambiata"; originale: Riga; nuovo: Riga; sim: number }
  | { tipo: "aggiunta"; nuovo: Riga }
  /** l'originale non compare nel copy nuovo: si tiene o si taglia, lo decidi tu */
  | { tipo: "fuori"; originale: Riga };

/**
 * La banda di una coppia accoppiata, in un posto solo.
 *
 * Tre livelli e non due, in ordine di quanto costano:
 *   - `uguale`   — battuta identica parola per parola: si riusa la clip, audio
 *                  compreso, e non si paga niente;
 *   - `ritocco`  — parole ritoccate, visivo intatto: frame e regia restano, la
 *                  clip esistente si ridoppia col lip-sync;
 *   - `cambiata` — battuta diversa: frame, clip e regia si rifanno.
 */
export function banda(a: string, b: string, sim: number): "uguale" | "ritocco" | "cambiata" {
  if (stessaBattuta(a, b)) return "uguale";
  return sim >= SOGLIA_RITOCCO ? "ritocco" : "cambiata";
}

export type Allineamento = {
  /** in ordine di lettura del copy NUOVO, con le scene fuori al loro posto d'origine */
  passi: Passo[];
  uguali: number;
  ritocchi: number;
  cambiate: number;
  aggiunte: number;
  fuori: number;
};

/**
 * Allinea il copione vecchio col copy nuovo.
 *
 * Allineamento globale in programmazione dinamica, non confronto riga per
 * riga: se aggiungi una scena in testa, un confronto posizionale direbbe che
 * TUTTE le scene sono cambiate — e ti farebbe rigenerare l'ad intera per una
 * riga in più. La DP invece riconosce l'inserimento e tiene il resto allineato.
 *
 * Due coppie sotto `SOGLIA_SLOT` non vengono mai accoppiate: restano una
 * `fuori` e una `aggiunta`, che è la lettura onesta di «queste due cose non
 * hanno niente a che vedere».
 */
export function allinea(originali: string[], nuove: string[]): Allineamento {
  const m = originali.length, n = nuove.length;
  const S: number[][] = Array.from({ length: m }, (_, i) =>
    Array.from({ length: n }, (_, j) => somiglianza(originali[i], nuove[j])),
  );

  // best[i][j] = punteggio migliore usando le prime i vecchie e j nuove.
  const best: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) best[i][0] = -COSTO_BUCO * i;
  for (let j = 1; j <= n; j++) best[0][j] = -COSTO_BUCO * j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const s = S[i - 1][j - 1];
      const accoppia = s >= SOGLIA_SLOT ? best[i - 1][j - 1] + s : -Infinity;
      best[i][j] = Math.max(accoppia, best[i - 1][j] - COSTO_BUCO, best[i][j - 1] - COSTO_BUCO);
    }
  }

  // Si torna indietro e si legge la decisione presa in ogni cella.
  const rovescio: Passo[] = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    const s = i > 0 && j > 0 ? S[i - 1][j - 1] : -1;
    const accoppia = i > 0 && j > 0 && s >= SOGLIA_SLOT ? best[i - 1][j - 1] + s : -Infinity;
    if (i > 0 && j > 0 && best[i][j] === accoppia) {
      const originale = { idx: i, testo: originali[i - 1] };
      const nuovo = { idx: j, testo: nuove[j - 1] };
      rovescio.push({ tipo: banda(originale.testo, nuovo.testo, s), originale, nuovo, sim: s });
      i--; j--;
    } else if (i > 0 && best[i][j] === best[i - 1][j] - COSTO_BUCO) {
      rovescio.push({ tipo: "fuori", originale: { idx: i, testo: originali[i - 1] } });
      i--;
    } else {
      rovescio.push({ tipo: "aggiunta", nuovo: { idx: j, testo: nuove[j - 1] } });
      j--;
    }
  }

  const passi = accorpaSostituzioni(rovescio.reverse());
  return {
    passi,
    uguali: passi.filter((p) => p.tipo === "uguale").length,
    ritocchi: passi.filter((p) => p.tipo === "ritocco").length,
    cambiate: passi.filter((p) => p.tipo === "cambiata").length,
    aggiunte: passi.filter((p) => p.tipo === "aggiunta").length,
    fuori: passi.filter((p) => p.tipo === "fuori").length,
  };
}

/**
 * Le battute dentro un copy incollato.
 *
 * Una riga per battuta, e la numerazione va via: chi incolla da un documento
 * porta dietro «1.», «SCENA 3 —», «HOOK:» e le virgolette. Toglierli qui
 * significa che il confronto guarda le parole e non la formattazione — due
 * copie identiche con numerazione diversa non devono risultare diverse.
 */
export function battute(copy: string): string[] {
  return (copy ?? "")
    .split(/\r?\n+/)
    .map((r) => r
      .replace(/^\s*(?:\d+[.)]|[-*•—])\s*/, "")
      .replace(/^\s*(?:scena|clip|sezione|beat|shot)\s*\d*\s*[:\-—]\s*/i, "")
      .replace(/^\s*[\p{Lu}\s]{3,20}:\s*/u, "")
      .replace(/^["«“]|["»”]$/g, "")
      .trim())
    .filter((r) => r.length > 1);
}

/**
 * Una scena vecchia e una nuova, adiacenti e senza coppia, sono una
 * SOSTITUZIONE — non una cancellazione più un'aggiunta.
 *
 * È il caso per cui esiste questa funzione, e si è scoperto provandola sul
 * copione vero: cambiando l'apertura, il nuovo hook non somiglia al vecchio
 * abbastanza da essere accoppiato dalla DP, e senza questo passaggio la
 * variante nasceva con DUE aperture — quella vecchia tenuta e quella nuova
 * aggiunta sopra.
 *
 * L'adiacenza è il segnale: due righe senza coppia nello stesso punto dell'ad
 * occupano lo stesso posto nella vendita. Una scena tolta a metà ad e una
 * aggiunta in fondo non sono adiacenti, e restano quello che sono.
 *
 * Accorpare conserva anche lo SLOT della scena vecchia — sezione, inquadratura,
 * luogo, umore — che altrimenti andrebbe perso e riscritto a mano.
 */
function accorpaSostituzioni(passi: Passo[]): Passo[] {
  const out: Passo[] = [];
  let i = 0;
  while (i < passi.length) {
    // Si guarda il gruppo di passi senza coppia che comincia qui.
    let j = i;
    while (j < passi.length && (passi[j].tipo === "fuori" || passi[j].tipo === "aggiunta")) j++;
    if (j - i >= 2) {
      const vecchie = passi.slice(i, j).filter((p): p is Extract<Passo, { tipo: "fuori" }> => p.tipo === "fuori");
      const nuove_ = passi.slice(i, j).filter((p): p is Extract<Passo, { tipo: "aggiunta" }> => p.tipo === "aggiunta");
      const coppie = Math.min(vecchie.length, nuove_.length);
      for (let k = 0; k < coppie; k++) {
        out.push({
          tipo: "cambiata",
          originale: vecchie[k].originale,
          nuovo: nuove_[k].nuovo,
          // La somiglianza vera, che qui è bassa: la si mostra così com'è.
          // Dichiarare «85% in comune» su una frase riscritta da zero sarebbe
          // una cortesia che nasconde quanto è cambiato.
          sim: somiglianza(vecchie[k].originale.testo, nuove_[k].nuovo.testo),
        });
      }
      for (let k = coppie; k < vecchie.length; k++) out.push(vecchie[k]);
      for (let k = coppie; k < nuove_.length; k++) out.push(nuove_[k]);
      i = j;
      continue;
    }
    out.push(passi[i]);
    i++;
  }
  return out;
}

export type Stima = {
  /** clip già esistenti che la variante riusa: soldi non rispesi */
  clipRiusate: number;
  frameRiusati: number;
  /** clip esistenti da ridoppiare: il frame resta, l'audio si rifà */
  ridoppi: number;
  /** clip e frame da rifare da zero */
  clipDaFare: number;
  frameDaFare: number;
  risparmio: number;
  costo: number;
};

/**
 * Quanto costa questa variante, e quanto NON costa.
 *
 * Il secondo numero è quello che conta: dice se vale la pena fare una variante
 * invece di un'ad nuova. Una variante che rigenera tutto non è una variante, è
 * un'altra ad col nome simile.
 */
export function stima(
  passi: Passo[],
  media: { idx: number; conFrame: boolean; conClip: boolean }[],
  stimaFrame: number,
  stimaClip: number,
  taglia: boolean,
  /** quanto costa ridoppiare una clip esistente col lip-sync */
  stimaRidoppio = 0,
): Stima {
  const mediaDi = new Map(media.map((x) => [x.idx, x]));
  let clipRiusate = 0, frameRiusati = 0, ridoppi = 0, clipDaFare = 0, frameDaFare = 0;
  for (const p of passi) {
    if (p.tipo === "fuori") {
      // Una scena tenuta così com'è porta dentro il suo materiale; una tagliata
      // non costa e non riusa niente.
      if (!taglia) {
        const m = mediaDi.get(p.originale.idx);
        if (m?.conClip) clipRiusate++;
        if (m?.conFrame) frameRiusati++;
      }
      continue;
    }
    if (p.tipo === "uguale") {
      const m = mediaDi.get(p.originale.idx);
      if (m?.conClip) clipRiusate++; else clipDaFare++;
      if (m?.conFrame) frameRiusati++; else frameDaFare++;
      continue;
    }
    if (p.tipo === "ritocco") {
      // Il visivo è lo stesso: il frame si riusa, la clip esistente si ridoppia.
      // Se la clip non c'era non si può ridoppiare niente e si torna al caso
      // normale — un ridoppio senza una clip da ridoppiare non esiste.
      const m = mediaDi.get(p.originale.idx);
      if (m?.conFrame) frameRiusati++; else frameDaFare++;
      if (m?.conClip) ridoppi++; else clipDaFare++;
      continue;
    }
    // Cambiata o aggiunta: la battuta è nuova, quindi frame e clip si rifanno.
    // Tenere il vecchio frame su una battuta nuova è il modo più rapido di
    // avere un'ad in cui il visivo non c'entra con quello che si sente.
    clipDaFare++; frameDaFare++;
  }
  return {
    clipRiusate, frameRiusati, ridoppi, clipDaFare, frameDaFare,
    // Il risparmio di un ridoppio è la differenza fra rifare la clip e ridoppiarla:
    // non è gratis, costa meno.
    risparmio: clipRiusate * stimaClip + frameRiusati * stimaFrame
      + ridoppi * Math.max(0, stimaClip - stimaRidoppio),
    costo: clipDaFare * stimaClip + frameDaFare * stimaFrame + ridoppi * stimaRidoppio,
  };
}
