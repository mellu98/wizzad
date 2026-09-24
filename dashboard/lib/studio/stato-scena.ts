// Lo stato di UNA scena dopo che le è successo qualcosa. File **puro**:
// nessuna query, nessun I/O — prove in `scripts/prova-stato-scena.ts`.
//
// Lo stato della scena lo scrivevano sei posti diversi (l'avvio, il rifiuto
// del fornitore, il fallimento a lavoro in corso, la scadenza, la coda, la
// consegna), ognuno con la sua idea di cosa volesse dire. Misurato sui dati
// veri il 24/09/2026, le conseguenze erano tre, tutte silenziose:
//
//  1. **un ridoppio fallito cancellava il «da ridoppiare».** Il fallimento
//     scriveva `error` su una scena in `ritocco`: la clip c'era, quindi il
//     piano di «Genera tutto» non la riaccodava più (né come ridoppio, né come
//     clip), e `statoAd` la contava fra le pronte — l'ad risultava «completa»
//     con una clip che dice ancora le parole di prima;
//  2. **una rigenerazione fallita spegneva una scena buona.** Rifare il frame
//     di una scena con la clip, e vederlo fallire, la marcava `error`: la clip
//     di prima era intatta e la card diventava rossa;
//  3. **un errore restava scritto dopo il successo.** Nessuna consegna puliva
//     `error`: quindici scene «clip pronta» mostravano ancora «recordInfo is
//     null» di tre tentativi prima, e una scena col frame arrivato restava
//     `error` per sempre.
//
// La regola è una sola, e sta qui: **lo stato dice cosa c'è sulla scena,
// l'errore dice cosa è andato storto l'ultima volta.** Un fallimento non
// toglie materiale, quindi non cambia lo stato di una scena che ha ancora
// quello che aveva; `error` come stato resta solo a chi non ha niente del
// tipo che è fallito.

import { stessaBattuta } from "./variante";

export type StatoScena = "draft" | "generating" | "done" | "error" | "ritocco";

export type Materiale = {
  status: string | null;
  start_image_url?: string | null;
  video_url?: string | null;
};

/** Cosa è stato chiesto al fornitore. `op` è quello scritto sul job. */
export type Lavoro = {
  kind: "image" | "video";
  op?: string | null;
  /** solo immagini: il frame di partenza o quello finale */
  slot?: string | null;
};

export type Patch = { status?: StatoScena; error: string | null };

/** Il ridoppio: rifà le labbra di una clip esistente, non ne fa una nuova. */
export function eRidoppio(l: Lavoro): boolean {
  return l.kind === "video" && l.op === "lipsync";
}

/** Lo stato che il materiale da solo giustifica: con la clip è pronta, senza è una bozza. */
export function statoMateriale(s: Materiale): "done" | "draft" {
  return s.video_url ? "done" : "draft";
}

/**
 * Il lavoro è stato consegnato al fornitore.
 *
 * - una clip nuova mette la scena in generazione;
 * - un **ridoppio** su una scena in `ritocco` la lascia in `ritocco` finché
 *   il lip-sync non torna: «in generazione» la farebbe contare fra le pronte
 *   (ha già una clip), e l'ad sembrerebbe consegnabile a metà ridoppio;
 * - un **frame** non tocca lo stato (la scena non perde niente mentre lo si
 *   rifà), salvo toglierla da `error`: si sta rimediando.
 *
 * L'errore vecchio si pulisce sempre: è il racconto del tentativo prima.
 */
export function dopoAvvio(s: Materiale, l: Lavoro): Patch {
  if (l.kind === "image") {
    return s.status === "error" ? { status: statoMateriale(s), error: null } : { error: null };
  }
  if (eRidoppio(l) && s.status === "ritocco") return { error: null };
  return { status: "generating", error: null };
}

/**
 * Il lavoro è fallito — rifiutato all'avvio, fallito dal fornitore, scaduto,
 * o arreso dalla coda.
 *
 * `prima` è lo stato della scena quando il lavoro è partito (scritto sul job):
 * serve perché nel frattempo una clip ha messo la scena «in generazione», e
 * senza quel ricordo un `ritocco` non si distinguerebbe da una scena pronta.
 */
export function dopoFallimento(s: Materiale, l: Lavoro, errore: string, prima?: string | null): { status: StatoScena; error: string } {
  const msg = (errore || "fallito").slice(0, 1000);
  const origine = prima && prima !== "generating" ? prima : s.status;
  // Una clip che dice ancora le parole di prima resta da ridoppiare: il
  // fallimento non ha cambiato cosa pronuncia.
  if ((origine === "ritocco" || s.status === "ritocco") && s.video_url) {
    return { status: "ritocco", error: msg };
  }
  // Cosa c'è ancora del tipo che è fallito: il frame per un'immagine, la clip
  // per una clip o un ridoppio. Se c'è, la scena resta quello che era.
  const ancora = l.kind === "image" ? !!s.start_image_url : !!s.video_url;
  if (!ancora) return { status: "error", error: msg };
  return { status: statoMateriale(s), error: msg };
}

/**
 * Il lavoro è arrivato. Cosa scrivere sulla scena oltre all'URL.
 *
 * Una clip nata per essere doppiata (`clip_doppiata`) non è finita: ha la voce
 * del modello video e resta `ritocco` finché il lip-sync non la sostituisce.
 * Un frame non cambia lo stato di una scena che sta girando la clip, ma la
 * toglie da `error`.
 */
export function dopoConsegna(s: Materiale, l: Lavoro): Patch {
  if (l.kind === "video") {
    return { status: l.op === "clip_doppiata" ? "ritocco" : "done", error: null };
  }
  if (s.status === "error") return { status: statoMateriale(s), error: null };
  return { error: null };
}

// ─────────────────────────────────────────────────────────────
// La battuta cambiata su una scena già girata
// ─────────────────────────────────────────────────────────────

export type ScenaBattuta = {
  speech: string | null;
  status: string | null;
  video_url: string | null;
  audio_url: string | null;
  audio_mode: string | null;
  parent_scene_id?: number | null;
};

export type EffettoBattuta = {
  /** la battuta è davvero cambiata (non solo maiuscole o punteggiatura) */
  cambiata: boolean;
  /** cosa aggiungere alla scrittura della scena */
  patch: { status?: "ritocco"; audio_url?: null };
  /** cosa dire a chi ha scritto, o null */
  avviso: string | null;
};

/**
 * Chi riscrive una battuta su una scena già girata cambia quello che la clip
 * DOVREBBE dire, non quello che dice.
 *
 * Prima il salvataggio scriveva il testo e basta: la scena restava «clip
 * pronta», l'ad «completa», e la traccia della voce generata sulla battuta
 * vecchia restava attaccata — il montaggio la suona al posto della clip, e il
 * ridoppio la riusava invece di rifarla. Si scopriva guardando l'ad montata.
 *
 * - la **voce** della scena si stacca: è la battuta di prima letta ad alta
 *   voce, e resta in libreria. Rifarla costa zero se il testo torna quello;
 * - una **clip che parla** va in `ritocco`: il ridoppio rifà le labbra sulla
 *   battuta nuova a un sesto del prezzo di una clip nuova;
 * - una clip **muta** o un **inserto** non pronunciano niente: la clip resta
 *   buona, cambia solo la voce fuori campo.
 *
 * «Cambiata» è `stessaBattuta` della variante: maiuscole, accenti e
 * punteggiatura non si sentono, quindi non riaprono niente.
 */
export function effettoBattuta(s: ScenaBattuta, nuova: string | null): EffettoBattuta {
  const cambiata = !stessaBattuta(s.speech ?? "", nuova ?? "");
  if (!cambiata) return { cambiata: false, patch: {}, avviso: null };
  const patch: EffettoBattuta["patch"] = {};
  if (s.audio_url) patch.audio_url = null;
  const parlata = !s.parent_scene_id && s.audio_mode !== "muta";
  if (parlata && s.video_url && s.status !== "generating") patch.status = "ritocco";
  const avviso = patch.status === "ritocco"
    ? "La clip dice ancora la battuta di prima: la scena passa a «da ridoppiare» (il lip-sync rifà le labbra sul testo nuovo)."
    : parlata && s.status === "generating"
      ? "C'è una clip in generazione sulla battuta di prima: quando arriva, controlla che dica quella giusta."
      : patch.audio_url === null
        ? "La voce generata sulla battuta di prima è stata staccata dalla scena (resta in libreria)."
        : null;
  return { cambiata, patch, avviso };
}
