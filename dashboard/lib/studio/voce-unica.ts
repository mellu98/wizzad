// La voce unica: una presa sola per tutta l'ad, e da lì i tempi di tutto.
//
// È la lezione che i tutorial ripetono tre volte, ed è l'opposto di come
// lavorava Jarvis. Generando la voce scena per scena succedono due cose, e
// nessuna si vede finché non monti:
//
//   1. non è esattamente la stessa voce. Il modello non è deterministico:
//      due chiamate con la stessa voce e lo stesso testo danno due timbri
//      leggermente diversi;
//   2. il ritmo salta. Ogni pezzo ha il suo attacco e la sua coda, e in
//      montaggio si sentono i tagli.
//
// Con una presa sola il ritmo è un FATTO, non una stima: si trascrive con i
// tempi parola per parola e ogni scena riceve la sua durata vera. È anche
// l'unico modo di avere sottotitoli precisi al fotogramma — finora erano
// un'approssimazione dichiarata.
//
// L'allineamento è puro e testabile: qui non si chiama niente.

export type ParolaTempo = { testo: string; da: number; a: number };

export type ScenaDaAllineare = { id: number; idx: number; speech: string | null };

export type ScenaAllineata = {
  id: number;
  idx: number;
  /** secondi dall'inizio della voce */
  da: number;
  a: number;
  durata: number;
  parole: ParolaTempo[];
  /** true se l'allineamento ha dovuto ricucire: la scena è da controllare */
  incerta: boolean;
};

export type Silenzio = { da: number; a: number; durata: number };

/** Normalizza per il confronto: la punteggiatura non si pronuncia. */
const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Assegna a ogni scena il suo pezzo di voce, camminando sulla trascrizione.
 *
 * Se il modello ha detto una parola in più o in meno (succede: legge «trenta»
 * dove c'era «30»), non si sfasa tutto: si cerca in avanti l'attacco della
 * scena successiva e si ricuce, marcando la scena come incerta invece di
 * fingere che sia andata.
 */
export function allineaScene(scene: ScenaDaAllineare[], parole: ParolaTempo[]): {
  scene: ScenaAllineata[];
  parolePerse: number;
  copertura: number;
} {
  const out: ScenaAllineata[] = [];
  let cursore = 0;

  const conParlato = scene.filter((s) => (s.speech ?? "").trim());

  for (let i = 0; i < conParlato.length; i++) {
    const s = conParlato[i];
    const attese = (s.speech ?? "").trim().split(/\s+/).map(norm).filter(Boolean);
    if (attese.length === 0) continue;

    let incerta = false;
    let inizio = cursore;

    // La scena dovrebbe iniziare qui. Se la prima parola non combacia, la si
    // cerca nelle dodici successive: è quasi sempre uno sfasamento di una o
    // due parole, non un disastro.
    if (cursore < parole.length && norm(parole[cursore].testo) !== attese[0]) {
      const finestra = parole.slice(cursore, cursore + 12).map((p) => norm(p.testo));
      const trovato = finestra.indexOf(attese[0]);
      if (trovato > 0) { inizio = cursore + trovato; incerta = true; }
      else incerta = true;
    }

    // Consuma tante parole quante ne ha la scena, senza uscire dalla lista.
    const fine = Math.min(inizio + attese.length, parole.length);
    const mie = parole.slice(inizio, fine);
    if (mie.length === 0) {
      // La voce è finita prima delle scene: lo si dichiara invece di inventare.
      out.push({ id: s.id, idx: s.idx, da: 0, a: 0, durata: 0, parole: [], incerta: true });
      continue;
    }

    // Fin dove arriva questa scena: fino all'attacco della prossima, così i
    // silenzi in mezzo restano dentro la scena che li precede e il montaggio
    // non lascia buchi.
    const prossimaAttesa = conParlato[i + 1]
      ? (conParlato[i + 1].speech ?? "").trim().split(/\s+/).map(norm).filter(Boolean)[0]
      : null;
    let a = mie[mie.length - 1].a;
    if (prossimaAttesa) {
      const dopo = parole.slice(fine, fine + 12).map((p) => norm(p.testo));
      const j = dopo.indexOf(prossimaAttesa);
      if (j >= 0) a = parole[fine + j].da;
    } else {
      // ultima scena: arriva fino alla fine della voce
      a = parole[parole.length - 1].a;
    }

    const da = mie[0].da;
    out.push({
      id: s.id, idx: s.idx, da, a: Math.max(a, da + 0.2),
      durata: Math.max(Math.max(a, da + 0.2) - da, 0.2),
      parole: mie, incerta,
    });
    cursore = fine;
  }

  const usate = out.reduce((t, s) => t + s.parole.length, 0);
  return {
    scene: out,
    parolePerse: Math.max(parole.length - usate, 0),
    copertura: parole.length ? usate / parole.length : 0,
  };
}

/**
 * I buchi nella voce: le pause lunghe che in montaggio si tagliano a mano.
 * Trovarle è il primo passo per non dover riascoltare tutto col cursore.
 */
export function silenzi(parole: ParolaTempo[], soglia = 0.6): Silenzio[] {
  const out: Silenzio[] = [];
  for (let i = 1; i < parole.length; i++) {
    const buco = parole[i].da - parole[i - 1].a;
    if (buco >= soglia) out.push({ da: parole[i - 1].a, a: parole[i].da, durata: buco });
  }
  return out;
}

/** Il testo della presa unica: le battute in ordine, separate da una pausa. */
export function copioneUnico(scene: ScenaDaAllineare[]): string {
  return scene
    .filter((s) => (s.speech ?? "").trim())
    .sort((a, b) => a.idx - b.idx)
    .map((s) => (s.speech ?? "").trim())
    .join("\n\n");
}

export type Allineamento = {
  characters?: string[];
  character_start_times_seconds?: number[];
  character_end_times_seconds?: number[];
};

/**
 * Da caratteri a parole: si accumula finché non arriva uno spazio.
 *
 * L'inizio della parola è l'inizio del suo primo carattere, la fine è la fine
 * dell'ultimo. Nient'altro: non c'è niente da indovinare, i tempi sono quelli
 * con cui la voce è stata sintetizzata.
 */
export function paroleDaCaratteri(a: Allineamento | undefined): ParolaTempo[] {
  const ch = a?.characters ?? [];
  const da = a?.character_start_times_seconds ?? [];
  const al = a?.character_end_times_seconds ?? [];
  if (ch.length === 0 || ch.length !== da.length || ch.length !== al.length) return [];

  const out: ParolaTempo[] = [];
  let testo = "", inizio = 0, fine = 0;

  const chiudi = () => {
    if (testo.trim()) out.push({ testo: testo.trim(), da: inizio, a: fine });
    testo = "";
  };

  for (let i = 0; i < ch.length; i++) {
    if (/\s/.test(ch[i])) { chiudi(); continue; }
    if (!testo) inizio = da[i];
    testo += ch[i];
    fine = al[i];
  }
  chiudi();
  return out;
}
