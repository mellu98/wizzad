// A che punto è un'ad. **Funzione pura**: nessuna query, nessun I/O.
//
// `studio_projects.status` passava a `producing` alla prima modifica e non si
// muoveva più: nessun punto del codice scriveva `done`. Un'ad completa da 28
// clip e una abbandonata alla scena 1 avevano lo stesso stato — in libreria,
// nella plancia creativa e in ogni elenco — e la colonna non diceva niente.
//
// Si calcola invece di scriverlo, per la stessa ragione dei verdetti sulle
// inserzioni e dello stato di un abbonamento: una colonna va aggiornata da
// qualcuno al momento giusto, e se quel qualcuno non gira resta a mentire. Qui
// non c'è nessun momento giusto — lo stato di un'ad cambia ogni volta che una
// clip arriva, e le clip arrivano da un webhook.
//
// L'ordine dei controlli conta: si guarda il primo cancello non superato, non
// l'ultimo superato. Un'ad con 28 battute, 3 regie e 1 clip è «da girare», non
// «da montare»: il collo di bottiglia è il primo buco, e dire l'ultimo passo
// raggiunto racconterebbe la parte più avanzata invece di quella che blocca.

export type Conteggi = {
  scene: number;
  conCopy: number;
  conRegia: number;
  conFrame: number;
  conClip: number;
  /** clip che pronunciano ancora la battuta di prima: variante da ridoppiare */
  daRidoppiare: number;
};

export type StatoAd =
  | "vuota"        // nessuna scena
  | "da_scrivere"  // scene senza battuta
  | "da_dirigere"  // battute senza regia
  | "da_girare"    // regie senza frame
  | "da_animare"   // frame senza clip
  | "da_ridoppiare"// tutte le clip, ma qualcuna dice le parole di prima
  | "completa";

export type Stato = {
  stato: StatoAd;
  /** l'etichetta da mostrare, in italiano */
  label: string;
  /** quante scene mancano al cancello che blocca; 0 quando è completa */
  mancano: number;
  /** da 0 a 100: quanto dell'ad esiste davvero */
  avanzamento: number;
  /** buono / in corso / fermo: per il colore, senza deciderlo qui */
  peso: "ok" | "corso" | "vuoto";
};

const ETICHETTE: Record<StatoAd, string> = {
  vuota: "vuota",
  da_scrivere: "da scrivere",
  da_dirigere: "da dirigere",
  da_girare: "da girare",
  da_animare: "da animare",
  da_ridoppiare: "da ridoppiare",
  completa: "completa",
};

export function statoAd(c: Conteggi): Stato {
  const n = c.scene;
  if (n === 0) {
    return { stato: "vuota", label: ETICHETTE.vuota, mancano: 0, avanzamento: 0, peso: "vuoto" };
  }

  // I quattro cancelli, ognuno pesato uguale: l'avanzamento è la media di
  // quanto è stato attraversato, non il numero di clip — altrimenti un'ad con
  // il copione intero e nessuna clip risulterebbe a zero, e non è vero.
  const avanzamento = Math.round(
    ((Math.min(c.conCopy, n) + Math.min(c.conRegia, n) + Math.min(c.conFrame, n) + Math.min(c.conClip, n)) / (4 * n)) * 100,
  );

  const passo = (stato: StatoAd, mancano: number, peso: Stato["peso"]): Stato =>
    ({ stato, label: ETICHETTE[stato], mancano, avanzamento, peso });

  if (c.conCopy < n) return passo("da_scrivere", n - c.conCopy, c.conCopy === 0 ? "vuoto" : "corso");
  if (c.conRegia < n) return passo("da_dirigere", n - c.conRegia, "corso");
  if (c.conFrame < n) return passo("da_girare", n - c.conFrame, "corso");
  if (c.conClip < n) return passo("da_animare", n - c.conClip, "corso");
  // Tutte le clip ci sono, ma qualcuna parla ancora al copione di prima: l'ad
  // NON è consegnabile, e sembrarlo è il modo di scoprirlo in montaggio.
  if (c.daRidoppiare > 0) return passo("da_ridoppiare", c.daRidoppiare, "corso");
  return { stato: "completa", label: ETICHETTE.completa, mancano: 0, avanzamento: 100, peso: "ok" };
}

/** I conteggi da un elenco di scene, come arrivano dal database. */
export function contaScene(scene: {
  speech?: string | null; prompt?: string | null;
  start_image_url?: string | null; video_url?: string | null; status?: string | null;
}[]): Conteggi {
  return {
    scene: scene.length,
    conCopy: scene.filter((s) => (s.speech ?? "").trim()).length,
    conRegia: scene.filter((s) => (s.prompt ?? "").trim()).length,
    // Una scena con la clip ha per definizione superato il cancello del frame:
    // contare solo `start_image_url` avrebbe segnato «da girare» un'ad completa
    // il cui frame è stato eliminato dalla libreria.
    conFrame: scene.filter((s) => s.start_image_url || s.video_url).length,
    conClip: scene.filter((s) => s.video_url).length,
    daRidoppiare: scene.filter((s) => s.status === "ritocco").length,
  };
}
