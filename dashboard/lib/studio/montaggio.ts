// Il montaggio: cosa va in scena, in che ordine, tagliato dove.
//
// File PURO — nessuna query, nessun I/O — per la stessa ragione di
// `variante.ts`: da queste funzioni dipende cosa finisce nel video, e una
// decisione così si verifica riproducendola. Attraversa il confine
// client/server: l'anteprima nel browser e il pacchetto Remotion leggono lo
// STESSO documento con le STESSE regole, o l'anteprima mentirebbe sul render.

/** Un pezzo della scaletta: una scena (eventualmente tagliata) o una card di testo. */
export type Segmento =
  | {
      tipo: "scena";
      scena_id: number;
      /** taglio dentro la clip, in secondi dal suo inizio. 0 = dall'inizio */
      da?: number;
      /** fine del taglio in secondi; null/assente = fino in fondo */
      a?: number | null;
      /** true = la clip va muta (resta la voce unica o il silenzio) */
      muta?: boolean;
      /**
       * Le parole che si sentono in QUESTO pezzo, quando il segmento è un
       * frammento di una clip più lunga (una clip stretta sui silenzi
       * diventa N segmenti).
       *
       * Senza, ogni frammento sottotitolerebbe la battuta INTERA della scena:
       * venti pezzi che scrivono tutti la stessa frase. Non è una seconda
       * copia del copione — è quale parte di quel copione cade dentro questo
       * taglio, e cambia col taglio.
       */
      parlato?: string;
      /**
       * Un inserto che **copre** questo pezzo: si vede lui, si sente questo.
       *
       * È la differenza fra un long form e un'ad a scene, e non è una
       * sfumatura. In un'ad a scene un b-roll SOSTITUISCE un pezzo: porta la
       * sua immagine e il suo audio. In un long form l'audio è uno solo e
       * continuo — è la cosa che tiene insieme quattro minuti — quindi
       * l'inserto entra come un secondo livello: la voce sotto non si
       * interrompe mai, e chi guarda non sente nessuno stacco.
       *
       * La clip che copre va **muta** per costruzione: due audio sovrapposti
       * non sono un montaggio, sono un errore che si sente al primo ascolto.
       */
      copertura?: {
        scena_id: number;
        /** taglio dentro la clip che copre, in secondi dal suo inizio */
        da?: number;
        /** quanto resta a coprire, in secondi sul tempo di QUESTO segmento:
         *  assente = per tutta la durata del pezzo */
        dura?: number;
      };
      /** come si entra in questo segmento: netto (default) o morbido (dissolvenza da nero) */
      stacco?: "netto" | "morbido";
      /**
       * L'avvicinamento dentro il pezzo, 1 = inquadratura com'è.
       *
       * È il gesto con cui un montatore nasconde un taglio nel parlato: due
       * pezzi della stessa clip uno dopo l'altro fanno saltare la testa di
       * pochi centimetri, e il salto si vede come un errore. Con il secondo
       * pezzo un po' più stretto (1,12) lo stesso salto si legge come un
       * cambio di camera voluto. Oltre 1,6 si vedono i pixel.
       */
      zoom?: number;
      /**
       * Da dove parte la VOCE separata della scena, in secondi dal suo
       * inizio. Assente = dallo stesso punto del taglio (`da`), che è giusto
       * quando voce e clip sono la stessa linea del tempo (una doppiata
       * lip-sync, una presa stretta sui silenzi).
       *
       * Nel doppiaggio di un video che esiste già non lo è: ogni pezzo è un
       * taglio a 12, 20, 31 secondi dentro l'originale, e la sua voce nuova è
       * un file che comincia da zero. Far partire quella voce «dal punto di
       * taglio» la faceva cominciare dodici secondi dentro un file di quattro:
       * ogni blocco dopo il primo usciva muto, e se ne accorgeva solo il render.
       */
      voce_da?: number;
    }
  | {
      tipo: "testo";
      testo: string;
      durata: number;
    };

/**
 * La musica di sottofondo: la TUA traccia, caricata da te.
 *
 * Niente catalogo incluso: una traccia senza licenza in un'ad è un reclamo
 * Meta, quindi la musica entra solo come file che il cliente possiede. Due
 * volumi, non uno: sotto il parlato la musica si ABBASSA (ducking) invece di
 * competere con la voce — è la differenza fra un sottofondo e un disturbo.
 */
export type Musica = {
  url: string;
  /** volume dove nessuno parla (0–1) */
  volume: number;
  /** volume sotto il parlato (0–1, tipicamente più basso) */
  sotto_parlato: number;
};

export type Overlay = {
  testo: string;
  /** in secondi sul tempo del MONTAGGIO, non della clip */
  da: number;
  a: number;
  pos: "alto" | "centro" | "basso";
  /** posizione libera in % (centro dell'oggetto): quando c'è, vince su `pos` */
  x?: number;
  y?: number;
  /** moltiplicatore della dimensione, 0.5–2.5 */
  size?: number;

  // ── Lo sfondo dietro la scritta ────────────────────────────────────────
  //
  // Serve a due cose diverse, e la seconda è quella che l'ha fatto nascere:
  // dare leggibilità su un girato chiaro, e **coprire un testo già inciso
  // nel video** — sottotitoli o grafiche di un'ad da localizzare.
  //
  // Per il secondo uso la dimensione dello sfondo NON dipende dal testo
  // nuovo: dipende da quello vecchio, che è più largo. Per questo il
  // margine è una manopola e non un valore cucito sul testo — è l'unico
  // modo di coprire qualcosa che non si è scritto.
  /** `nessuno` (default), `riquadro` cucito sul testo, `banda` a tutta larghezza */
  sfondo?: "nessuno" | "riquadro" | "banda";
  /** colore dello sfondo, esadecimale */
  sfondoColore?: string;
  /** opacità dello sfondo, 0–1. Sotto 1 non copre: attenua */
  sfondoOpacita?: number;
  /** quanto lo sfondo deborda oltre il testo, in % della larghezza / altezza */
  padX?: number;
  padY?: number;
  /** raggio degli angoli, in px */
  raggio?: number;
  /** colore del testo, esadecimale */
  colore?: string;
};

/** I valori di default dello sfondo, in un posto solo: l'anteprima e il
 *  pacchetto di render devono leggerli dalla stessa riga o divergono. */
export const SFONDO_DEFAULT = {
  colore: "#000000", opacita: 1, padX: 3, padY: 2, raggio: 10, testo: "#ffffff",
} as const;

/**
 * Lo stack di fallback di un font: la stessa catena in anteprima e in render.
 * «Inter» da solo non esiste sulla macchina di quasi nessuno — il browser
 * ripiegava sul serif di default e l'anteprima mentiva sul font.
 */
/** Un colore esadecimale vero: quello che arriva dal browser è una stringa
 *  qualunque, e `background: "url(...)"` in un render non è un colore. */
export function coloreValido(x: unknown): boolean {
  return typeof x === "string" && /^#[0-9a-fA-F]{3,8}$/.test(x.trim());
}

/**
 * Lo stile dello sfondo di una scritta, calcolato una volta sola.
 *
 * Vive qui e non nel componente perché **l'anteprima e il pacchetto Remotion
 * devono disegnare la stessa cosa**: due implementazioni dello stesso
 * riquadro divergono, e la prima cosa che diverge è proprio il margine —
 * cioè l'unica ragione per cui questo sfondo esiste.
 */
export function stileSfondo(o: Overlay): {
  sfondo: string; padX: string; padY: string; raggio: number; colore: string; banda: boolean;
} | null {
  if (!o.sfondo || o.sfondo === "nessuno") return null;
  const d = SFONDO_DEFAULT;
  const c = o.sfondoColore ?? d.colore;
  const op = o.sfondoOpacita ?? d.opacita;
  const hex = c.replace("#", "");
  const n = hex.length >= 6
    ? [parseInt(hex.slice(0,2),16), parseInt(hex.slice(2,4),16), parseInt(hex.slice(4,6),16)]
    : [parseInt(hex[0]+hex[0],16), parseInt(hex[1]+hex[1],16), parseInt(hex[2]+hex[2],16)];
  return {
    sfondo: `rgba(${n[0]}, ${n[1]}, ${n[2]}, ${op})`,
    padX: o.sfondo === "banda" ? "0" : `${o.padX ?? d.padX}em`,
    padY: `${(o.padY ?? d.padY) * 0.25}em`,
    raggio: o.sfondo === "banda" ? 0 : (o.raggio ?? d.raggio),
    colore: o.colore ?? d.testo,
    banda: o.sfondo === "banda",
  };
}

/**
 * Riporta sulla proposta del montatore AI gli sfondi che c'erano prima.
 *
 * Il modello non sa che gli sfondi esistono — e non deve saperlo: uno sfondo
 * serve a coprire un testo inciso nel video, e il modello quel video non lo
 * vede. Ma senza questo passaggio **chiedere un montaggio all'AI cancellava
 * ogni copertura impostata a mano**, e la si riscopriva guardando il render:
 * il testo inglese sotto, tornato fuori.
 *
 * L'aggancio è sul testo della scritta, normalizzato. Non sull'indice: il
 * montatore riordina, e un indice riporterebbe lo sfondo sulla scritta
 * sbagliata — che è peggio di perderlo, perché non si vede finché non si
 * guarda proprio quel fotogramma.
 */
export function riportaSfondi(proposta: Overlay[], prima: Overlay[]): Overlay[] {
  const chiave = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");
  const vecchi = new Map<string, Overlay>();
  for (const o of prima) if (o.sfondo && o.sfondo !== "nessuno") vecchi.set(chiave(o.testo), o);
  if (vecchi.size === 0) return proposta;
  return proposta.map((o) => {
    // Quello che la proposta dichiara vince: se un giorno il modello
    // imparasse a metterli, non glieli si sovrascrive.
    if (o.sfondo && o.sfondo !== "nessuno") return o;
    const v = vecchi.get(chiave(o.testo));
    if (!v) return o;
    return {
      ...o, sfondo: v.sfondo,
      ...(v.sfondoColore != null ? { sfondoColore: v.sfondoColore } : {}),
      ...(v.sfondoOpacita != null ? { sfondoOpacita: v.sfondoOpacita } : {}),
      ...(v.padX != null ? { padX: v.padX } : {}),
      ...(v.padY != null ? { padY: v.padY } : {}),
      ...(v.raggio != null ? { raggio: v.raggio } : {}),
      ...(v.colore != null ? { colore: v.colore } : {}),
    };
  });
}

export function fontStack(font: string): string {
  return `${font}, Inter, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif`;
}

/**
 * Dove e come stanno i sottotitoli: posizione in % dello schermo, scala e
 * font. `null` = il classico (in basso, centrato, il font di casa) — che
 * resta il default giusto per il feed.
 */
export type StileSottotitoli = {
  /** centro orizzontale, 2–98 % */
  x: number;
  /** centro verticale, 2–98 % */
  y: number;
  /** moltiplicatore della dimensione, 0.5–2 */
  size: number;
  font: string;
};

/** I font ammessi: pochi e sicuri — un font che il render non ha è un render
    diverso dall'anteprima, che è la bugia che questo editor non dice. */
export const FONT_SOTTOTITOLI = ["Inter", "Georgia", "Courier New", "Arial Black", "Trebuchet MS"] as const;

export type Montaggio = {
  versione: 1;
  segmenti: Segmento[];
  overlay: Overlay[];
  sottotitoli: boolean;
  sottotitoli_stile?: StileSottotitoli | null;
  /** assente/null = nessuna musica */
  musica?: Musica | null;
};

/**
 * Gli intervalli (in secondi sul tempo del montaggio) in cui qualcuno PARLA:
 * i segmenti-scena non muti. È la mappa su cui la musica si abbassa — la
 * calcola una funzione sola perché anteprima e render devono abbassarla negli
 * stessi punti, o l'anteprima mentirebbe sul suono.
 */
export function intervalliParlato(
  segmenti: Segmento[],
  scene: ScenaPerMontaggio[],
): { da: number; a: number }[] {
  const perId = new Map(scene.map((s) => [s.id, s]));
  const out: { da: number; a: number }[] = [];
  let t = 0;
  for (const seg of segmenti) {
    const scena = seg.tipo === "scena" ? perId.get(seg.scena_id) ?? null : null;
    const durata = durataSegmento(seg, scena);
    if (seg.tipo === "scena" && !seg.muta && (scena?.speech ?? "").trim()) {
      out.push({ da: t, a: t + durata });
    }
    t += durata;
  }
  return out;
}

export type ScenaPerMontaggio = {
  id: number;
  idx: number;
  beat: string | null;
  speech: string | null;
  duration_s: number;
  video_url: string | null;
  start_image_url: string | null;
  audio_url: string | null;
  /** i tempi VERI della voce unica, quando c'è: inizio e fine del parlato in secondi */
  vo_start?: number | null;
  vo_end?: number | null;
  /** la battuta a cui un inserto b-roll appartiene: null/assente = scena madre */
  parent_scene_id?: number | null;
  /**
   * La ripresa unica (Gemini Omni): l'allungamento restituisce UN file solo,
   * la ripresa di prima più i secondi nuovi. Qui l'id della scena di cui
   * questo file contiene già la clip: montarle tutte e due in fila ripete i
   * primi secondi (15 s + 25 s invece di 25 s).
   */
  estende_scena_id?: number | null;
};

/** Le scene la cui clip è già contenuta nel file di un'altra (e quell'altra ha il video). */
export function scenePrecedute(scene: ScenaPerMontaggio[]): Map<number, ScenaPerMontaggio> {
  const perId = new Map(scene.map((s) => [s.id, s]));
  const out = new Map<number, ScenaPerMontaggio>();
  for (const s of scene) {
    if (s.estende_scena_id == null || !s.video_url) continue;
    const base = perId.get(s.estende_scena_id);
    if (base) out.set(base.id, s);
  }
  return out;
}

const haMateriale = (s: ScenaPerMontaggio) => !!((s.speech ?? "").trim() || s.video_url || s.start_image_url);

/**
 * Il montaggio di partenza: le scene madri in ordine, intere, e gli inserti
 * **sopra** la battuta a cui appartengono.
 *
 * Un inserto b-roll non è la scena dopo: è girato a parte e va sopra il
 * parlato («si vede lui, si sente questo»). Messo in fila come una scena sua
 * allungava l'ad della sua durata e ci metteva dentro un buco di voce — il
 * difetto che si sente al primo ascolto. Le regole:
 *
 *  - un inserto con materiale COPRE la madre, se la madre parla: la voce non
 *    si interrompe, e la copertura dura quanto l'inserto (poi torna il volto);
 *  - sulla stessa madre copre solo il primo: due coperture di fila sulla
 *    stessa battuta sono un montaggio che nasconde chi parla;
 *  - se la madre non parla (o non c'è), l'inserto va in fila al suo posto:
 *    senza voce sotto, coprire non ha niente da tenere insieme;
 *  - gli inserti senza materiale non entrano: non c'è niente da vedere.
 */
export function montaggioDaScene(scene: ScenaPerMontaggio[]): Montaggio {
  const ordine = (a: ScenaPerMontaggio, b: ScenaPerMontaggio) => a.idx - b.idx || a.id - b.id;
  const perId = new Map(scene.map((s) => [s.id, s]));
  const figliDi = new Map<number, ScenaPerMontaggio[]>();
  for (const s of scene) {
    if (s.parent_scene_id == null || !(s.video_url || s.start_image_url)) continue;
    const arr = figliDi.get(s.parent_scene_id) ?? [];
    arr.push(s);
    figliDi.set(s.parent_scene_id, arr);
  }
  // Una «figlia» la cui madre non esiste più si comporta da madre: sparire
  // dal montaggio sarebbe perdere una clip pagata senza dirlo.
  // La ripresa unica: il file dell'allungamento contiene già la prima parte,
  // che quindi non si monta una seconda volta. Parole di tutte e due.
  const contenute = scenePrecedute(scene);
  const madri = scene.filter((s) => (s.parent_scene_id == null || !perId.has(s.parent_scene_id)) && haMateriale(s) && !contenute.has(s.id)).sort(ordine);

  const segmenti: Segmento[] = [];
  for (const m of madri) {
    const figli = (figliDi.get(m.id) ?? []).sort(ordine);
    const parla = !!(m.speech ?? "").trim();
    if (figli.length && parla && m.parent_scene_id == null) {
      // Gli altri inserti della stessa battuta restano nella scena: si
      // mettono dall'editor, dove servono.
      const primo = figli[0];
      const durMadre = Math.max(1, m.duration_s || 8);
      const durFiglio = Math.max(1, primo.duration_s || 5);
      segmenti.push({
        tipo: "scena", scena_id: m.id,
        copertura: { scena_id: primo.id, ...(durFiglio < durMadre ? { dura: durFiglio } : {}) },
      });
      continue;
    }
    const unite = [...contenute.entries()].find(([, e]) => e.id === m.id)?.[0];
    const base = unite != null ? perId.get(unite) : null;
    const parlato = base ? [base.speech, m.speech].map((x) => (x ?? "").trim()).filter(Boolean).join(" ") : "";
    segmenti.push({ tipo: "scena", scena_id: m.id, ...(parlato ? { parlato } : {}) });
    if (m.parent_scene_id == null) for (const f of figli) segmenti.push({ tipo: "scena", scena_id: f.id, muta: true });
  }
  return { versione: 1, segmenti, overlay: [], sottotitoli: true };
}

/**
 * Riporta sulla proposta del montatore AI quello che il modello non sa di
 * dover tenere.
 *
 * Il modello riceve il montaggio attuale, ma restituisce solo i campi del suo
 * schema: una clip già stretta sui silenzi (N pezzi, ognuno col suo
 * `parlato`) tornava senza parlato, e ogni frammento sottotitolava la battuta
 * INTERA — la stessa frase scritta venti volte. Qui, per ogni pezzo proposto
 * della stessa scena:
 *
 *  - il `parlato` è quello dei pezzi di prima che cadono DENTRO il suo taglio
 *    (tolleranza 0,15 s), uniti nell'ordine — se prima la scena era intera,
 *    non c'è niente da riportare e vale la battuta;
 *  - la `copertura`, lo `stacco` e lo `zoom` tornano se il modello non ne ha
 *    messi e il pezzo è lo stesso di prima (stesso inizio).
 */
export function riportaSegmenti(proposta: Segmento[], prima: Segmento[]): Segmento[] {
  const TOLL = 0.15;
  const scenaPrima = prima.filter((s): s is Extract<Segmento, { tipo: "scena" }> => s.tipo === "scena");
  return proposta.map((seg) => {
    if (seg.tipo !== "scena") return seg;
    const stessi = scenaPrima.filter((p) => p.scena_id === seg.scena_id);
    if (stessi.length === 0) return seg;
    const da = seg.da ?? 0;
    const a = seg.a ?? Infinity;
    let out: Segmento = seg;
    if (!seg.parlato && stessi.some((p) => p.parlato)) {
      const dentro = stessi
        .filter((p) => (p.da ?? 0) >= da - TOLL && (p.a ?? Infinity) <= a + TOLL && p.parlato)
        .sort((x, y) => (x.da ?? 0) - (y.da ?? 0));
      const parlato = dentro.map((p) => p.parlato!.trim()).join(" ").trim();
      if (parlato) out = { ...out, parlato };
    }
    const gemello = stessi.find((p) => Math.abs((p.da ?? 0) - da) <= TOLL);
    if (gemello) {
      if (!seg.copertura && gemello.copertura) out = { ...out, copertura: gemello.copertura };
      if (!seg.stacco && gemello.stacco) out = { ...out, stacco: gemello.stacco };
      if (seg.zoom == null && gemello.zoom) out = { ...out, zoom: gemello.zoom };
      // Il modello non sa che la voce può avere un tempo suo: perderlo
      // rimetterebbe la voce doppiata a partire dal taglio, cioè muta.
      if (seg.voce_da == null && gemello.voce_da != null) out = { ...out, voce_da: gemello.voce_da + (da - (gemello.da ?? 0)) };
    }
    return out;
  });
}

/** Le scene che possono coprire un segmento: tutte le altre con materiale, prima gli inserti di quella battuta. */
export function coperturePossibili(scene: ScenaPerMontaggio[], scenaId: number): ScenaPerMontaggio[] {
  return scene
    .filter((s) => s.id !== scenaId && (s.video_url || s.start_image_url))
    .sort((a, b) => Number(b.parent_scene_id === scenaId) - Number(a.parent_scene_id === scenaId)
      || Number(b.parent_scene_id != null) - Number(a.parent_scene_id != null)
      || a.idx - b.idx || a.id - b.id);
}

/**
 * Il montaggio che il render usa: quello salvato (normalizzato contro le scene
 * di adesso), oppure — se nessuno ha mai aperto l'editor ma l'ad ha degli
 * inserti — quello di partenza, che li mette SOPRA la loro battuta. Senza,
 * il render li montava in fila come scene: un'ad più lunga, con dei buchi di
 * voce. `null` = tutte le scene in ordine (e con la voce unica i sottotitoli
 * restano quelli esatti della presa).
 */
export function montaggioPerRender(
  salvato: unknown,
  scene: ScenaPerMontaggio[],
  voceUnica: boolean,
): Montaggio | null {
  if (salvato) return normalizzaMontaggio(salvato, scene).montaggio;
  if (voceUnica) return null;
  const conInserti = scene.some((s) => s.parent_scene_id != null && (s.video_url || s.start_image_url));
  const conRipresa = scenePrecedute(scene).size > 0;
  return conInserti || conRipresa ? montaggioDaScene(scene) : null;
}

/**
 * Divide un pezzo di clip in due al secondo `punto` (sul tempo della CLIP).
 *
 * Copiare il pezzo in due metà uguali faceva due errori che il render non
 * segnala: la battuta INTERA sottotitolata su entrambe le metà, e la
 * copertura raddoppiata. Qui:
 *  - le parole si dividono in proporzione al tempo (è una stima, e lo è come
 *    la durata del parlato: il taglio sulle parole vere lo fa «Togli i buchi»);
 *  - la copertura resta sulla prima metà per quanto ci sta, e il resto passa
 *    alla seconda con la clip che copre fatta avanzare dello stesso tempo;
 *  - lo stacco morbido è un ingresso: resta sulla prima.
 */
export function dividiSegmento(
  seg: Extract<Segmento, { tipo: "scena" }>,
  punto: number,
  scena: ScenaPerMontaggio | null,
): [Extract<Segmento, { tipo: "scena" }>, Extract<Segmento, { tipo: "scena" }>] {
  const da = seg.da ?? 0;
  const durata = durataSegmento(seg, scena);
  const offset = Math.min(durata - 0.2, Math.max(0.2, punto - da));
  const testo = (seg.parlato ?? scena?.speech ?? "").trim();
  const parole = testo.split(/\s+/).filter(Boolean);
  const k = Math.round(parole.length * (offset / durata));
  const p1 = parole.slice(0, k).join(" ");
  const p2 = parole.slice(k).join(" ");

  const { copertura, stacco, parlato: _p, ...resto } = seg;
  void _p;
  const primo: Extract<Segmento, { tipo: "scena" }> = { ...resto, a: da + offset, ...(stacco ? { stacco } : {}) };
  const secondo: Extract<Segmento, { tipo: "scena" }> = { ...resto, da: da + offset };
  // La voce della seconda metà riprende dove la prima si ferma, anche quando
  // la voce ha una linea del tempo sua (il doppiaggio).
  if (seg.voce_da != null) secondo.voce_da = Math.round((seg.voce_da + offset) * 100) / 100;
  if (parole.length) { primo.parlato = p1 || undefined; secondo.parlato = p2 || undefined; }
  if (!primo.parlato) delete primo.parlato;
  if (!secondo.parlato) delete secondo.parlato;
  if (copertura) {
    const copDura = copertura.dura ?? durata;
    primo.copertura = { ...copertura, dura: Math.round(Math.min(copDura, offset) * 100) / 100 };
    const avanza = copDura - offset;
    if (avanza > 0.2) secondo.copertura = { scena_id: copertura.scena_id, da: Math.round(((copertura.da ?? 0) + offset) * 100) / 100, dura: Math.round(avanza * 100) / 100 };
  }
  return [primo, secondo];
}

// ── Cosa si sente, e le parole con i loro tempi ─────────────────────────────

/** Oltre questo l'avvicinamento mostra i pixel di una clip a 720p. */
export const ZOOM_MAX = 1.6;
/** Lo stretto che nasconde un taglio: si nota come camera, non come salto. */
export const ZOOM_STACCO = 1.12;

export type ParolaTempo = { testo: string; da: number; a: number };

/**
 * Il file che porta la VOCE di una scena: la traccia separata quando c'è,
 * altrimenti la clip. È lo stesso file che «Togli i buchi» trascrive, quindi
 * le parole salvate stanno su questo indirizzo.
 */
export function sorgenteVoce(s: Pick<ScenaPerMontaggio, "audio_url" | "video_url"> | null): string | null {
  return s?.audio_url || s?.video_url || null;
}

/**
 * L'audio NATIVO della clip va spento? Sì quando il segmento è muto, quando
 * c'è la voce unica (è lei sopra tutto), e quando la scena ha una voce
 * separata: quella voce SOSTITUISCE la clip. Suonarle insieme dava due
 * parlati sovrapposti — la clip nativa in un'altra lingua sotto la voce del
 * brand, o la stessa voce due volte, sfasata di un soffio.
 */
export function voceDa(seg: Extract<Segmento, { tipo: "scena" }>): number {
  return Math.max(0, seg.voce_da ?? seg.da ?? 0);
}

export function nativoMuto(
  seg: Segmento, scena: Pick<ScenaPerMontaggio, "audio_url"> | null, voceUnica: boolean,
): boolean {
  if (seg.tipo !== "scena") return true;
  return seg.muta === true || voceUnica || !!scena?.audio_url;
}

/**
 * I sottotitoli di un pezzo dai tempi VERI delle parole: gruppi fino a tre
 * parole, spezzati anche dove chi parla prende fiato (oltre 0,6 s), con i
 * tempi relativi all'inizio del pezzo. Una parola sta nel pezzo se il suo
 * centro cade fra `da` e `a`: a cavallo di un taglio va dalla parte dove si
 * sente di più.
 *
 * Senza parole si torna alla stima: questa funzione restituisce [] e chi
 * chiama lo sa.
 */
export function sottotitoliDaParole(
  parole: ParolaTempo[] | null | undefined, da: number, a: number,
): { testo: string; da: number; a: number }[] {
  if (!parole?.length || a <= da) return [];
  const dentro = parole.filter((p) => {
    const c = (p.da + p.a) / 2;
    return c >= da && c < a && (p.testo ?? "").trim();
  });
  const righe: { testo: string; da: number; a: number }[] = [];
  let gruppo: ParolaTempo[] = [];
  const chiudi = () => {
    if (!gruppo.length) return;
    righe.push({
      testo: gruppo.map((p) => p.testo.trim()).join(" "),
      da: Math.max(0, gruppo[0].da - da),
      a: Math.min(a - da, Math.max(gruppo[gruppo.length - 1].a - da, gruppo[0].da - da + 0.25)),
    });
    gruppo = [];
  };
  for (const p of dentro) {
    const ultima = gruppo[gruppo.length - 1];
    if (gruppo.length >= 3 || (ultima && p.da - ultima.a > 0.6)) chiudi();
    gruppo.push(p);
  }
  chiudi();
  return righe;
}

/** La riga da mostrare a un istante del pezzo: resta un soffio dopo la fine, mai nel buco lungo. */
export function rigaAl(righe: { testo: string; da: number; a: number }[], t: number): string | null {
  // Prima la riga che si sta dicendo; solo se nessuna, quella appena finita.
  for (const r of righe) if (t >= r.da && t < r.a) return r.testo;
  for (const r of righe) if (t >= r.a && t < r.a + 0.15) return r.testo;
  return null;
}

/**
 * Lo stretto alternato sui pezzi della stessa clip messi uno dopo l'altro:
 * 1, 1,12, 1, 1,12… È quello che fa un montatore dopo aver tolto i silenzi,
 * e il motivo per cui un parlato tagliato non sembra rotto. Uno zoom già
 * deciso a mano non si tocca; un pezzo coperto da un inserto non ne ha
 * bisogno (la faccia non si vede) ma conta nell'alternanza.
 */
export function alternaZoom(segmenti: Segmento[], zoom = ZOOM_STACCO): { segmenti: Segmento[]; cambiati: number } {
  let cambiati = 0;
  let serie = 0;
  const out = segmenti.map((seg, i) => {
    const prima = segmenti[i - 1];
    const stessa = seg.tipo === "scena" && prima?.tipo === "scena" && prima.scena_id === seg.scena_id;
    serie = stessa ? serie + 1 : 0;
    if (seg.tipo !== "scena" || seg.zoom != null || seg.copertura) return seg;
    if (serie % 2 === 1) { cambiati += 1; return { ...seg, zoom }; }
    return seg;
  });
  return { segmenti: out, cambiati };
}

/** Quanto dura un segmento, in secondi. La verità sui tagli sta qui, una volta. */
export function durataSegmento(seg: Segmento, scena: ScenaPerMontaggio | null): number {
  if (seg.tipo === "testo") return Math.max(1, Math.min(30, seg.durata || 3));
  const base = Math.max(1, scena?.duration_s || 8);
  const da = Math.max(0, seg.da ?? 0);
  const a = seg.a == null ? base : Math.min(base, seg.a);
  return Math.max(0.2, a - da);
}

/** Il ritmo medio del parlato italiano: 2,6 parole al secondo — è la stessa
    tabella durata→parole del prompting (5s→13). Dichiarato, non nascosto. */
const PAROLE_AL_SECONDO = 2.6;

/**
 * Stringe le clip sul PARLATO: via i buchi in coda, dove la battuta è finita
 * ma la clip continua a respirare a vuoto.
 *
 * La durata del parlato viene da due fonti, e la differenza si dichiara:
 *  - i tempi VERI della voce unica (`vo_start`/`vo_end`), quando ci sono;
 *  - altrimenti una STIMA dalle parole della battuta, a 2,6 parole/secondo.
 *
 * Tre regole ferme:
 *  - si ACCORCIA soltanto, mai allungare: se la clip è già più corta del
 *    parlato stimato, non si tocca — la stima non ha l'autorità di
 *    allungare un taglio deciso da una persona;
 *  - le clip MUTE e le card non si toccano: senza parlato non c'è un buco
 *    di parlato;
 *  - il margine di respiro è dichiarato (0,4s): un taglio esattamente
 *    sull'ultima sillaba si sente quanto un buco.
 */
export function stringiSulParlato(
  mont: Montaggio,
  scene: ScenaPerMontaggio[],
  opts: { margine?: number } = {},
): { montaggio: Montaggio; strette: number; su_stima: number } {
  const margine = Math.max(0.1, opts.margine ?? 0.4);
  const perId = new Map(scene.map((s) => [s.id, s]));
  let strette = 0;
  let suStima = 0;

  const segmenti = mont.segmenti.map((seg): Segmento => {
    if (seg.tipo !== "scena" || seg.muta) return seg;
    const scena = perId.get(seg.scena_id);
    const battuta = (scena?.speech ?? "").trim();
    if (!scena || !battuta) return seg;

    const veri = scena.vo_start != null && scena.vo_end != null && scena.vo_end > scena.vo_start;
    const parlato = veri
      ? (scena.vo_end! - scena.vo_start!)
      : battuta.split(/\s+/).filter(Boolean).length / PAROLE_AL_SECONDO;

    const base = Math.max(1, scena.duration_s || 8);
    const da = Math.max(0, seg.da ?? 0);
    const fineAttuale = seg.a == null ? base : Math.min(base, seg.a);
    // Il parlato vive sul tempo della CLIP: comincia al suo frame zero, non
    // al punto di taglio. La fine giusta è «dove la battuta finisce» più il
    // respiro — e mai prima dell'inizio del segmento.
    const fineParlato = Math.min(base, Math.max(da + 0.2, parlato + margine));

    if (fineParlato >= fineAttuale - 0.05) return seg; // niente da stringere
    strette += 1;
    if (!veri) suStima += 1;
    return { ...seg, a: fineParlato };
  });

  return { montaggio: { ...mont, segmenti }, strette, su_stima: suStima };
}

/**
 * Ripulisce un montaggio arrivato da fuori — dal browser o dal modello.
 *
 * Nessuno dei due si crede sulla parola: gli id devono esistere fra le scene,
 * i tagli stare dentro la clip, i tempi degli overlay essere ordinati. Un
 * montaggio che punta a una scena eliminata non deve rompere il render fra tre
 * giorni: si scarta il segmento e si dichiara.
 */
export function normalizzaMontaggio(
  grezzo: unknown,
  scene: ScenaPerMontaggio[],
): { montaggio: Montaggio; scartati: string[] } {
  const perId = new Map(scene.map((s) => [s.id, s]));
  const scartati: string[] = [];
  const g = (grezzo ?? {}) as Partial<Montaggio>;

  const segmenti: Segmento[] = [];
  for (const raw of Array.isArray(g.segmenti) ? g.segmenti : []) {
    const s = raw as Segmento;
    if (s?.tipo === "testo") {
      const testo = String((s as { testo?: unknown }).testo ?? "").trim().slice(0, 300);
      if (!testo) { scartati.push("card di testo vuota"); continue; }
      segmenti.push({ tipo: "testo", testo, durata: Math.max(1, Math.min(30, Number(s.durata) || 3)) });
      continue;
    }
    if (s?.tipo === "scena") {
      const scena = perId.get(Number(s.scena_id));
      if (!scena) { scartati.push(`segmento su scena inesistente (${String(s.scena_id)})`); continue; }
      const base = Math.max(1, scena.duration_s || 8);
      const da = Math.min(Math.max(0, Number(s.da) || 0), base - 0.2);
      const aRaw = s.a == null ? null : Number(s.a);
      const a = aRaw == null || !Number.isFinite(aRaw) ? null : Math.min(Math.max(aRaw, da + 0.2), base);
      // Il parlato del pezzo è testo che finisce nei sottotitoli: si taglia
      // alla lunghezza di una battuta, non si crede sulla parola.
      const parlato = String((s as { parlato?: unknown }).parlato ?? "").trim().slice(0, 400);

      // La copertura punta a un'altra scena di QUESTA ad: un id che non
      // esiste non fallisce, mette sopra la spina il video di nessuno. E una
      // scena non può coprire sé stessa — sarebbe la stessa immagine due
      // volte, con un taglio che non si vede.
      const cRaw = (s as { copertura?: { scena_id?: unknown; da?: unknown; dura?: unknown } }).copertura;
      let copertura: { scena_id: number; da?: number; dura?: number } | null = null;
      if (cRaw && cRaw.scena_id != null) {
        const cid = Number(cRaw.scena_id);
        const cScena = perId.get(cid);
        if (!cScena) scartati.push(`copertura su scena inesistente (${String(cRaw.scena_id)})`);
        else if (cid === scena.id) scartati.push(`copertura di una scena su sé stessa (${cid})`);
        else {
          const cBase = Math.max(1, cScena.duration_s || 8);
          const cDa = Math.min(Math.max(0, Number(cRaw.da) || 0), cBase - 0.2);
          const durataSeg = Math.max(0.2, (a == null ? base : a) - da);
          const duraRaw = Number(cRaw.dura);
          const dura = Number.isFinite(duraRaw) && duraRaw > 0
            // Non può coprire più di quanto il pezzo duri, né più di quanto la
            // clip che copre abbia da mostrare.
            ? Math.min(duraRaw, durataSeg, cBase - cDa)
            : undefined;
          copertura = { scena_id: cid, ...(cDa > 0 ? { da: cDa } : {}), ...(dura ? { dura: Math.round(dura * 100) / 100 } : {}) };
        }
      }

      segmenti.push({
        tipo: "scena", scena_id: scena.id,
        ...(da > 0 ? { da } : {}), ...(a != null && a < base ? { a } : {}),
        ...(s.muta ? { muta: true } : {}),
        ...(parlato ? { parlato } : {}),
        ...(copertura ? { copertura } : {}),
        ...(s.stacco === "morbido" ? { stacco: "morbido" as const } : {}),
        ...(() => {
          const z = Number((s as { zoom?: unknown }).zoom);
          return Number.isFinite(z) && z > 1.005 ? { zoom: Math.round(Math.min(ZOOM_MAX, z) * 100) / 100 } : {};
        })(),
        ...(() => {
          const v = Number((s as { voce_da?: unknown }).voce_da);
          return (s as { voce_da?: unknown }).voce_da != null && Number.isFinite(v) && v >= 0
            ? { voce_da: Math.round(Math.min(v, 3600) * 100) / 100 } : {};
        })(),
      });
      continue;
    }
    scartati.push("segmento di tipo ignoto");
  }

  const overlay: Overlay[] = [];
  for (const raw of Array.isArray(g.overlay) ? g.overlay : []) {
    const o = raw as Overlay;
    const testo = String(o?.testo ?? "").trim().slice(0, 200);
    const da = Math.max(0, Number(o?.da) || 0);
    const a = Math.max(da + 0.3, Number(o?.a) || da + 3);
    if (!testo) { scartati.push("scritta vuota"); continue; }
    // La posizione libera vale solo COMPLETA (x e y insieme): mezza posizione
    // sarebbe un oggetto che salta fra due sistemi di coordinate.
    const haXY = Number.isFinite(Number(o?.x)) && Number.isFinite(Number(o?.y));
    overlay.push({
      testo, da, a,
      pos: o?.pos === "alto" || o?.pos === "centro" ? o.pos : "basso",
      ...(haXY ? {
        x: Math.min(98, Math.max(2, Number(o.x))),
        y: Math.min(98, Math.max(2, Number(o.y))),
      } : {}),
      ...(Number.isFinite(Number(o?.size)) ? { size: Math.min(2.5, Math.max(0.5, Number(o.size))) } : {}),
      // Lo sfondo: ogni manopola è serrata nel suo intervallo. Un'opacità a
      // 1.4 o un margine a 200 arrivano dal browser come qualunque altra
      // cosa, e il render non deve fidarsi.
      ...(o?.sfondo === "riquadro" || o?.sfondo === "banda" ? { sfondo: o.sfondo } : {}),
      ...(coloreValido(o?.sfondoColore) ? { sfondoColore: String(o.sfondoColore) } : {}),
      ...(Number.isFinite(Number(o?.sfondoOpacita))
        ? { sfondoOpacita: Math.min(1, Math.max(0, Number(o.sfondoOpacita))) } : {}),
      ...(Number.isFinite(Number(o?.padX)) ? { padX: Math.min(50, Math.max(0, Number(o.padX))) } : {}),
      ...(Number.isFinite(Number(o?.padY)) ? { padY: Math.min(40, Math.max(0, Number(o.padY))) } : {}),
      ...(Number.isFinite(Number(o?.raggio)) ? { raggio: Math.min(60, Math.max(0, Number(o.raggio))) } : {}),
      ...(coloreValido(o?.colore) ? { colore: String(o.colore) } : {}),
    });
  }

  // La musica non si crede sulla parola: URL http vero, volumi fra 0 e 1, e
  // il «sotto parlato» non può stare SOPRA il volume normale — un ducking
  // che alza è un errore di battitura, non una scelta.
  let musica: Musica | null = null;
  const gm = (g as { musica?: unknown }).musica as Partial<Musica> | null | undefined;
  if (gm && typeof gm.url === "string" && /^https?:\/\//i.test(gm.url)) {
    const vol = Math.min(1, Math.max(0, Number(gm.volume) || 0.18));
    const sotto = Math.min(vol, Math.max(0, Number(gm.sotto_parlato) || 0.07));
    musica = { url: gm.url, volume: vol, sotto_parlato: sotto };
  } else if (gm) {
    scartati.push("musica senza un URL valido");
  }

  // Lo stile dei sottotitoli: posizioni riportate dentro lo schermo, scala
  // sensata, font solo dalla lista — un font sconosciuto torna al primo.
  let sottStile: StileSottotitoli | null = null;
  const gs = (g as { sottotitoli_stile?: unknown }).sottotitoli_stile as Partial<StileSottotitoli> | null | undefined;
  if (gs && typeof gs === "object") {
    const clampa = (v: unknown, min: number, max: number, def: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
    };
    sottStile = {
      x: clampa(gs.x, 2, 98, 50),
      y: clampa(gs.y, 2, 98, 82),
      size: clampa(gs.size, 0.5, 2, 1),
      font: FONT_SOTTOTITOLI.includes(String(gs.font) as typeof FONT_SOTTOTITOLI[number])
        ? String(gs.font) : FONT_SOTTOTITOLI[0],
    };
  }

  return {
    montaggio: {
      versione: 1,
      // Un montaggio senza segmenti non è un montaggio: si riparte da tutte le
      // scene invece di consegnare un video vuoto.
      segmenti: segmenti.length ? segmenti : montaggioDaScene(scene).segmenti,
      overlay,
      sottotitoli: g.sottotitoli !== false,
      sottotitoli_stile: sottStile,
      musica,
    },
    scartati,
  };
}

// ── La diagnosi del montaggio ───────────────────────────────────────────────
//
// Un montaggio può essere formalmente valido e sbagliato per un'ad: durare
// due minuti quando il feed ne regge trenta secondi, aprirsi su una clip muta,
// avere una scritta che comincia dopo la fine del video. Nessuna di queste
// cose rompe il render — si scoprono guardando l'MP4, cioè dopo aver pagato
// tutte le clip e aspettato il montaggio.
//
// Qui non si corregge niente: si DICHIARA. Il montaggio è una scelta del CEO,
// e un editor che sistema da solo il lavoro di chi monta è un editor che gli
// toglie il mestiere. Ma tacere su una scritta che non comparirà mai non è
// rispetto: è un'omissione.

/** Le durate che il feed regge davvero, in secondi. Oltre l'ultima, il pollice
 *  scorre: non è una regola nostra, è come sono fatti i posizionamenti. */
export const DURATE_TIPICHE = [15, 30, 60, 90] as const;

/** Oltre questi secondi una singola clip diventa una pausa nel ritmo. */
export const CLIP_LUNGA_S = 12;

export type RilievoMontaggio = {
  /** `blocca` = il video esce sbagliato. `verifica` = da guardare. */
  gravita: "blocca" | "verifica";
  cosa: string;
  /** l'indice del segmento o dell'overlay a cui si riferisce, quando ce n'è uno */
  dove?: number;
  /** su cosa punta `dove`: un rilievo che dice il problema e non porta dove si
   *  risolve è metà lavoro — è la stessa regola di /domande, dove ogni
   *  risposta porta dove si AGISCE e non dove si guarda. */
  su?: "segmento" | "scritta";
};

/**
 * Riporta una scritta dentro il video.
 *
 * È l'unico rimedio che l'editor offre con un clic, e ha una ragione precisa:
 * il tempo di un overlay vive sul montaggio, quindi «fuori tempo» non è una
 * scelta di chi monta — è un effetto collaterale di un taglio fatto altrove.
 * Riportarla dentro conserva la DURATA quando ci sta; se non ci sta, la
 * accorcia invece di spostarla oltre l'inizio.
 */
export function riportaDentro(o: Overlay, durata: number): Overlay {
  const lunga = Math.max(0.3, o.a - o.da);
  const da = Math.max(0, Math.min(o.da, durata - Math.min(lunga, durata)));
  const a = Math.min(durata, da + lunga);
  return { ...o, da: Math.round(da * 10) / 10, a: Math.round(a * 10) / 10 };
}

export function diagnosiMontaggio(
  mont: Montaggio,
  scene: ScenaPerMontaggio[],
): { rilievi: RilievoMontaggio[]; durata: number } {
  const perId = new Map(scene.map((s) => [s.id, s]));
  const out: RilievoMontaggio[] = [];

  let durata = 0;
  for (const seg of mont.segmenti) {
    const scena = seg.tipo === "scena" ? perId.get(seg.scena_id) ?? null : null;
    durata += durataSegmento(seg, scena);
  }
  durata = Math.round(durata * 10) / 10;

  if (mont.segmenti.length === 0) {
    out.push({ gravita: "blocca", cosa: "Il montaggio è vuoto: non c'è niente da renderizzare." });
    return { rilievi: out, durata };
  }

  // Le scritte che non compariranno MAI. È il difetto più silenzioso di tutti:
  // il tempo di un overlay vive sul montaggio, e basta togliere un segmento o
  // stringere una clip perché la scritta finisca oltre la fine del video —
  // senza che niente cambi aspetto nell'editor.
  mont.overlay.forEach((o, i) => {
    if (o.da >= durata) {
      out.push({
        gravita: "blocca", dove: i, su: "scritta",
        cosa: `La scritta «${o.testo.slice(0, 30)}» comincia al secondo ${o.da.toFixed(1)}, ma il video finisce a ${durata}: non si vedrà mai.`,
      });
    } else if (o.a > durata + 0.05) {
      out.push({
        gravita: "verifica", dove: i, su: "scritta",
        cosa: `La scritta «${o.testo.slice(0, 30)}» dovrebbe restare fino al secondo ${o.a.toFixed(1)}, ma il video finisce prima: verrà tagliata.`,
      });
    }
  });

  // Un segmento che punta a una scena senza materiale: nel render diventa una
  // card di testo, che è una scelta legittima — ma deve essere una scelta.
  mont.segmenti.forEach((seg, i) => {
    if (seg.tipo !== "scena") return;
    const s = perId.get(seg.scena_id);
    if (!s) return; // già scartato dalla normalizzazione
    if (!s.video_url && !s.start_image_url) {
      out.push({
        gravita: "verifica", dove: i, su: "segmento",
        cosa: `La scena ${s.idx} non ha né clip né immagine: nel video diventerà una card di testo.`,
      });
    }
    if (durataSegmento(seg, s) > CLIP_LUNGA_S) {
      out.push({
        gravita: "verifica", dove: i, su: "segmento",
        cosa: `La scena ${s.idx} dura ${durataSegmento(seg, s).toFixed(0)}s di fila: sopra i ${CLIP_LUNGA_S} il ritmo si siede. Tagliala o spezzala.`,
      });
    }
  });

  // Le clip già generate e lasciate fuori dalla scaletta. Sono soldi già
  // spesi che non finiscono nell'ad: a volte è una scelta — una scena
  // scartata resta scartata — ma quasi sempre è una scena tolta per provare
  // e mai rimessa, e si scopre guardando l'MP4 e chiedendosi dove sia finita.
  const dentro = new Set(mont.segmenti.filter((x) => x.tipo === "scena").map((x) => (x as { scena_id: number }).scena_id));
  const fuoriConClip = scene.filter((s) => !dentro.has(s.id) && !!s.video_url);
  if (fuoriConClip.length > 0) {
    out.push({
      gravita: "verifica",
      cosa: fuoriConClip.length === 1
        ? `La scena ${fuoriConClip[0].idx} ha la clip generata e non è in scaletta: è già pagata e non entra nell'ad.`
        : `${fuoriConClip.length} scene hanno la clip generata e non sono in scaletta (${fuoriConClip.map((s) => s.idx).join(", ")}): sono già pagate e non entrano nell'ad.`,
    });
  }

  // L'apertura muta. I primi due secondi decidono se qualcuno resta, e
  // aprire su una clip senza parlato li spende senza dire niente.
  const primo = mont.segmenti[0];
  if (primo?.tipo === "scena") {
    const s = perId.get(primo.scena_id);
    if (s && (primo.muta || !(s.speech ?? "").trim())) {
      out.push({
        gravita: "verifica", dove: 0, su: "segmento",
        cosa: "L'ad si apre su una clip senza parlato: i primi due secondi decidono se qualcuno resta.",
      });
    }
  }

  // La durata rispetto ai formati che il feed regge.
  const tetto = DURATE_TIPICHE.find((d) => durata <= d + 0.5);
  if (!tetto) {
    out.push({
      gravita: "verifica",
      cosa: `Il montaggio dura ${durata}s: oltre i ${DURATE_TIPICHE[DURATE_TIPICHE.length - 1]}s non è più un'ad da feed. Stringi, o spezzala in due.`,
    });
  }

  // I sottotitoli spenti su un'ad parlata: il feed gira senza audio, e senza
  // sottotitoli l'ad parla a nessuno.
  const parlate = mont.segmenti.filter((seg) => {
    if (seg.tipo !== "scena" || seg.muta) return false;
    return !!(perId.get(seg.scena_id)?.speech ?? "").trim();
  }).length;
  if (!mont.sottotitoli && parlate > 0) {
    out.push({
      gravita: "verifica",
      cosa: "I sottotitoli sono spenti e ci sono clip parlate: nel feed la maggior parte guarda senza audio.",
    });
  }

  return {
    rilievi: out.sort((a, b) => Number(b.gravita === "blocca") - Number(a.gravita === "blocca")),
    durata,
  };
}
