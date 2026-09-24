// Togliere i buchi di voce: il primo gesto di chiunque monti un parlato.
//
// Una clip parlata — girata col telefono, generata, o incisa da HeyGen — non
// è fatta di parlato: è fatta di parlato e di attese. Chi parla prende
// fiato, cerca la frase, si ferma prima della battuta. Sul feed ognuna di
// quelle attese è un mezzo secondo in cui il pollice scorre, e venti mezzi
// secondi sono dieci secondi di ad che nessuno ha guardato.
//
// File PURO — nessuna query, nessun I/O — per la stessa ragione di
// `montaggio.ts`: da qui esce dove il video viene tagliato, e una decisione
// così si verifica riproducendola. Le prove stanno in
// `scripts/prova-silenzi.ts`.
//
// Le soglie non sono un'opinione: sono misurate sul materiale vero del
// brand, con `silencedetect` a −35 dB.
//
//  - le tracce di voce ElevenLabs hanno pause di **0,40–0,54 s** fra una
//    frase e l'altra. Sono la punteggiatura di chi parla, non buchi: sotto
//    la soglia, e infatti non si toccano. Un tagliatore che le togliesse
//    produrrebbe un blocco unico senza respiro;
//  - le clip generate con l'audio nativo aprono con **0,48 e 0,97 s** di
//    niente prima della prima parola. Quello è il buco che conta: sul feed
//    i primi due secondi decidono tutto, e su una clip da 13 secondi quasi
//    un secondo di silenzio iniziale è un terzo del gancio buttato.
//
// La regola che tiene tutto: **i confini si agganciano alle parole vere**.
// È la stessa del Clipping, e vale qui per una ragione in più — una durata
// stimata dal numero di parole non sa DOVE sta il silenzio, sa solo quanto
// parlato ci sarebbe. Tagliare su una stima significa tagliare a metà di una
// sillaba, e mezza sillaba si sente. Senza trascrizione non si taglia: si
// dichiara che manca.

import type { Montaggio, Segmento } from "./montaggio";

/** La stessa forma che restituisce Scribe (`elevenlabs.trascrivi`). */
export type Parola = { testo: string; da: number; a: number };

/** Un pezzo che RESTA, in secondi dall'inizio della clip. */
export type Pezzo = {
  da: number;
  a: number;
  /** le parole che si sentono in questo pezzo: sono il suo sottotitolo */
  parlato: string;
};

export type Stretta = {
  pezzi: Pezzo[];
  /** secondi di silenzio tolti */
  tolti: number;
  /** quanti stacchi produce: ogni taglio è un salto che si vede */
  tagli: number;
  /** buchi trovati e NON tolti perché troppo corti per valere uno stacco */
  lasciati: number;
  durata_prima: number;
  durata_dopo: number;
};

/**
 * Sotto questa pausa non c'è nessun buco: c'è il ritmo del parlato.
 *
 * Mezzo secondo fra due frasi è la punteggiatura di chi parla, e toglierlo
 * produce un blocco unico senza respiro — il difetto tipico dei tagliatori
 * automatici, che si sente subito e non si sa dire perché.
 */
export const SOGLIA = 0.6;

/**
 * Quanto silenzio resta ai due lati di un taglio.
 *
 * Tagliare esattamente sull'ultima e sulla prima sillaba fa collidere le due
 * parole: si sente una parola mangiata, non un montaggio stretto.
 */
export const RESPIRO = 0.18;

/**
 * Un taglio che risparmia meno di così non si fa.
 *
 * In un parlato a camera ogni taglio è uno stacco VISIBILE — la testa salta
 * di posizione. Due decimi di secondo guadagnati non valgono uno stacco: si
 * paga in credibilità quello che si risparmia in durata.
 */
export const MINIMO = 0.25;

/**
 * Un pezzo più corto di così non si lascia da solo fra due tagli.
 *
 * Misurato dal vivo sul podcast di anti-bruxismo: in fondo a una clip la
 * parola «Onyx» restava isolata in un pezzo da mezzo secondo — un lampo, con
 * lo stacco (e lo zoom) prima e dopo. A schermo non si legge come ritmo: si
 * legge come un errore. Il taglio che lo isolerebbe non si fa, e quella
 * pausa resta: si perdono pochi decimi, si evita un salto che si vede.
 */
export const PEZZO_MIN = 0.8;

const arrotonda = (x: number) => Math.round(x * 100) / 100;

/**
 * I pezzi che restano di una clip, tolti i buchi di voce.
 *
 * Testa e coda si trattano diversamente dal mezzo, e non è una sfumatura: il
 * silenzio prima della prima parola e dopo l'ultima non separa niente — non
 * c'è nessun ritmo da proteggere, si butta fino al respiro. Nel mezzo invece
 * il silenzio SEPARA due frasi, e quel che si toglie è solo l'eccesso.
 */
export function togliIBuchi(
  parole: Parola[],
  opts: { durata: number; soglia?: number; respiro?: number; minimo?: number; pezzoMin?: number },
): Stretta {
  const durata = Math.max(0.1, opts.durata);
  const soglia = Math.max(0.1, opts.soglia ?? SOGLIA);
  const respiro = Math.max(0, opts.respiro ?? RESPIRO);
  const minimo = Math.max(0.05, opts.minimo ?? MINIMO);

  const buone = parole
    .filter((p) => p.testo.trim() !== "" && p.a > p.da && p.da >= 0)
    .map((p) => ({ testo: p.testo.trim(), da: p.da, a: Math.min(p.a, durata) }))
    .filter((p) => p.a > p.da)
    .sort((a, b) => a.da - b.da);

  const vuoto: Stretta = {
    pezzi: [], tolti: 0, tagli: 0, lasciati: 0, durata_prima: arrotonda(durata), durata_dopo: arrotonda(durata),
  };
  // Nessuna parola riconosciuta: non è una clip da stringere a zero, è una
  // clip di cui non sappiamo niente. Chi chiama lo dice, non lo indovina.
  if (buone.length === 0) return vuoto;

  // I buchi candidati, in ordine: testa, mezzi, coda. Di ognuno si calcola
  // quanto se ne può togliere DAVVERO, che non è la sua lunghezza.
  type Taglio = { da: number; a: number };
  const tagli: Taglio[] = [];
  let lasciati = 0;

  // Quale lato del buco confina con del parlato, e va quindi protetto: solo
  // lì serve il respiro. In testa e in coda un lato confina col nulla, e
  // lasciare aria contro il nulla è esattamente il buco che si sta togliendo.
  const proponi = (da: number, a: number, proteggi: "prima" | "dopo" | "entrambi") => {
    const buco = a - da;
    if (buco <= soglia) return;                  // è ritmo, non buco
    const lati = proteggi === "entrambi" ? 2 : 1;
    const togliibile = buco - respiro * lati;    // quanto resta dopo il respiro
    if (togliibile < minimo) { lasciati += 1; return; }
    const inizio = proteggi === "dopo" ? da : da + respiro;
    tagli.push({ da: inizio, a: inizio + togliibile });
  };

  // Testa: da proteggere è solo il lato della PRIMA parola, cioè la fine del
  // buco — si taglia dal frame zero fino a poco prima che parli.
  proponi(0, buone[0].da, "dopo");
  for (let i = 1; i < buone.length; i += 1) {
    const prima = buone[i - 1];
    const dopo = buone[i];
    if (dopo.da > prima.a) proponi(prima.a, dopo.da, "entrambi");
  }
  // Coda: il lato da proteggere è quello dell'ULTIMA parola, cioè l'inizio
  // del buco — si taglia da poco dopo l'ultima sillaba fino in fondo.
  const fine = buone[buone.length - 1].a;
  if (durata > fine) proponi(fine, durata, "prima");

  // I pezzi sono il complemento dei tagli.
  const complemento = (tt: Taglio[]) => {
    const out: Pezzo[] = [];
    let cursore = 0;
    for (const tg of [...tt].sort((a, b) => a.da - b.da)) {
      if (tg.da > cursore) out.push({ da: cursore, a: tg.da, parlato: "" });
      cursore = Math.max(cursore, tg.a);
    }
    if (cursore < durata) out.push({ da: cursore, a: durata, parlato: "" });
    // Sotto un decimo non è un pezzo: è il resto di un arrotondamento (una
    // coda tagliata «fino a 7,2» che finisce a 7,1999…).
    return out.filter((p) => p.a - p.da >= 0.1);
  };
  // Nessun pezzo sotto PEZZO_MIN isolato fra due tagli: fra i tagli che lo
  // staccano da un vicino si rinuncia a quello che fa risparmiare meno.
  const pezzoMin = Math.max(0, opts.pezzoMin ?? PEZZO_MIN);
  for (let giro = 0; giro < 50; giro += 1) {
    const pz = complemento(tagli);
    if (pz.length <= 1) break;
    const k = pz.findIndex((p) => p.a - p.da < pezzoMin);
    if (k < 0) break;
    const candidati: number[] = [];
    if (k > 0) candidati.push(tagli.findIndex((t) => Math.abs(t.a - pz[k].da) < 1e-9));
    if (k < pz.length - 1) candidati.push(tagli.findIndex((t) => Math.abs(t.da - pz[k].a) < 1e-9));
    const validi = candidati.filter((i) => i >= 0);
    if (!validi.length) break;
    const via = validi.sort((x, y) => (tagli[x].a - tagli[x].da) - (tagli[y].a - tagli[y].da))[0];
    tagli.splice(via, 1);
    lasciati += 1;
  }
  const pezzi = complemento(tagli);

  // A ogni pezzo le parole che ci cadono dentro: è il suo sottotitolo, e
  // senza questo passo ogni frammento porterebbe la battuta INTERA — venti
  // frammenti che sottotitolano tutti la stessa frase.
  const conTesto = pezzi.map((p) => ({
    da: arrotonda(p.da),
    a: arrotonda(p.a),
    parlato: buone
      .filter((w) => (w.da + w.a) / 2 >= p.da && (w.da + w.a) / 2 < p.a)
      .map((w) => w.testo).join(" "),
  })).filter((p) => p.a - p.da >= 0.1);

  const dopo = conTesto.reduce((t, p) => t + (p.a - p.da), 0);
  return {
    pezzi: conTesto,
    tolti: arrotonda(durata - dopo),
    // Gli stacchi sono i punti di giunzione fra un pezzo e il successivo: con
    // un pezzo solo non c'è nessuno stacco, anche se si è tolta la coda.
    tagli: Math.max(0, conTesto.length - 1),
    lasciati,
    durata_prima: arrotonda(durata),
    durata_dopo: arrotonda(dopo),
  };
}

/**
 * I pezzi di una clip applicati a un montaggio: un segmento diventa N.
 *
 * Tre regole, e la seconda è quella che rende la funzione usabile senza
 * paura:
 *
 *  - **il taglio di una persona vince.** Se il segmento porta già un `da`/`a`
 *    deciso a mano, i pezzi si ritagliano DENTRO quella finestra e quelli
 *    fuori si buttano. Una stretta automatica non ha l'autorità di riaprire
 *    un taglio scelto;
 *  - **le scritte restano attaccate al loro momento.** I tempi di un overlay
 *    vivono sul tempo del montaggio: accorciando le clip, ogni istante dopo
 *    il primo taglio si sposta indietro. Senza rimapparli, tutte le scritte
 *    di un'ad si sfaserebbero in silenzio — il difetto peggiore, perché il
 *    render funziona lo stesso. La rimappatura è LINEARE dentro ogni
 *    segmento: è la migliore disponibile, e sta dichiarata;
 *  - **le clip mute non si toccano**: dove non c'è voce non c'è un buco di
 *    voce.
 */
export function applicaStrette(
  mont: Montaggio,
  pezziPerScena: Record<number, Pezzo[]>,
  scene: { id: number; duration_s: number }[],
): { montaggio: Montaggio; segmenti_prima: number; segmenti_dopo: number; scene_strette: number } {
  const base = new Map(scene.map((s) => [s.id, Math.max(0.2, s.duration_s || 8)]));

  // Le coppie (vecchio, nuovo) di ogni segmento, per rimappare le scritte.
  const tratti: { vecchioDa: number; vecchioA: number; nuovoDa: number; nuovoA: number }[] = [];
  const fuori: Segmento[] = [];
  let tV = 0, tN = 0, strette = 0;

  for (const seg of mont.segmenti) {
    if (seg.tipo !== "scena") {
      const d = seg.durata;
      tratti.push({ vecchioDa: tV, vecchioA: tV + d, nuovoDa: tN, nuovoA: tN + d });
      tV += d; tN += d; fuori.push(seg);
      continue;
    }
    const clip = base.get(seg.scena_id) ?? 8;
    const da = Math.max(0, seg.da ?? 0);
    const a = seg.a == null ? clip : Math.min(clip, seg.a);
    const dVecchia = Math.max(0.2, a - da);

    const pezzi = (pezziPerScena[seg.scena_id] ?? [])
      // Dentro la finestra già scelta, e solo quello che ci resta davvero.
      .map((p) => ({ ...p, da: Math.max(p.da, da), a: Math.min(p.a, a) }))
      .filter((p) => p.a - p.da >= 0.1);

    if (seg.muta || pezzi.length === 0) {
      tratti.push({ vecchioDa: tV, vecchioA: tV + dVecchia, nuovoDa: tN, nuovoA: tN + dVecchia });
      tV += dVecchia; tN += dVecchia; fuori.push(seg);
      continue;
    }

    const dNuova = pezzi.reduce((t, p) => t + (p.a - p.da), 0);
    if (dNuova >= dVecchia - 0.05) {
      // Niente da togliere: si lascia il segmento com'era invece di
      // spezzarlo in pezzi identici alla somma. Uno stacco in più senza un
      // secondo in meno è solo uno stacco in più.
      tratti.push({ vecchioDa: tV, vecchioA: tV + dVecchia, nuovoDa: tN, nuovoA: tN + dVecchia });
      tV += dVecchia; tN += dVecchia; fuori.push(seg);
      continue;
    }

    strette += 1;
    for (const p of pezzi) {
      fuori.push({
        ...seg, tipo: "scena", scena_id: seg.scena_id,
        da: p.da, a: p.a,
        ...(p.parlato ? { parlato: p.parlato } : {}),
      });
    }
    tratti.push({ vecchioDa: tV, vecchioA: tV + dVecchia, nuovoDa: tN, nuovoA: tN + dNuova });
    tV += dVecchia; tN += dNuova;
  }

  const rimappa = (t: number): number => {
    for (const tr of tratti) {
      if (t < tr.vecchioA || tr === tratti[tratti.length - 1]) {
        const dV = Math.max(0.001, tr.vecchioA - tr.vecchioDa);
        const frazione = Math.min(1, Math.max(0, (t - tr.vecchioDa) / dV));
        return arrotonda(tr.nuovoDa + frazione * (tr.nuovoA - tr.nuovoDa));
      }
    }
    return arrotonda(t);
  };

  const overlay = mont.overlay.map((o) => {
    const da = rimappa(o.da);
    // Una scritta non può diventare più corta di mezzo secondo per colpa di
    // una stretta: resterebbe a schermo un fotogramma e mezzo.
    const a = Math.max(rimappa(o.a), da + 0.5);
    return { ...o, da, a };
  });

  return {
    montaggio: { ...mont, segmenti: fuori, overlay },
    segmenti_prima: mont.segmenti.length,
    segmenti_dopo: fuori.length,
    scene_strette: strette,
  };
}
