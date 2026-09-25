// La classificazione di una clip caricata: da un file senza nome a un pezzo
// di girato che una ricerca ritrova. File **puro** — nessuna query, nessun
// I/O — prove in `scripts/prova-classifica-clip.ts`.
//
// Una clip generata nasce col suo prompt, e «Dai un nome alle clip» la
// schedava leggendo quello. Una clip GIRATA non ha prompt: entrava col nome
// del file («IMG_4412»), il tipo scelto a mano, e «se qualcuno parla» vuoto —
// cioè esattamente i tre buchi che la tengono fuori da ogni piano. Sotto una
// voce fuori campo «non sappiamo se parla» vale come no, e un b-roll perfetto
// restava in magazzino per sempre.
//
// La classificazione ha due fonti, e ognuna decide solo quello che sa:
//
//  - **i fotogrammi** (tre, estratti nel browser) dicono cosa si VEDE: titolo,
//    tag, tipo, chi è in campo, dove. Li legge un modello che guarda;
//  - **la trascrizione** (Scribe, dal file) dice se qualcuno PARLA. Un
//    fotogramma non lo sa dire — una bocca aperta in un fermo immagine può
//    essere uno sbadiglio — e un modello che lo indovina da tre foto è un
//    modello che sbaglia proprio il campo che decide il riuso.
//
// E una regola sopra le due: **quello che una persona ha scritto non si
// tocca.** La classificazione riempie i buchi, non corregge.

import { TIPOLOGIE, parlaDaTipologia } from "./libreria";

export type Classifica = {
  /** cosa si vede, in italiano, max 9 parole — come la chiamerebbe un montatore */
  titolo: string | null;
  tag: string[];
  tipologia: string | null;
  /** chi è in campo («donna sui 40», «nessuno, solo il prodotto») */
  soggetto: string | null;
  /** dove («camera da letto», «bagno», «studio neutro») */
  luogo: string | null;
  /** una riga su cosa succede nella clip: finisce nelle note */
  cosa: string | null;
};

/**
 * Dove prendere i fotogrammi: tre istanti che raccontano la clip — dentro,
 * a metà, verso la fine — lontani dai bordi, dove spesso c'è un nero o uno
 * stacco. Senza durata si prende il primo secondo: meglio un fotogramma che
 * nessuno.
 */
export function istantiFotogrammi(durata: number | null | undefined, n = 3): number[] {
  const d = Number(durata);
  if (!Number.isFinite(d) || d <= 0) return [0.5];
  if (d < 1.5) return [d / 2];
  const quanti = Math.max(1, Math.min(n, 4));
  if (quanti === 1) return [Math.round(d * 50) / 100];
  const primo = d * 0.12, ultimo = d * 0.88;
  return Array.from({ length: quanti }, (_, i) =>
    Math.round((primo + ((ultimo - primo) * i) / (quanti - 1)) * 100) / 100);
}

const IDS_TIPOLOGIA = new Set(TIPOLOGIE.map((t) => t.id));

function riga(v: unknown, max: number): string | null {
  const s = String(v ?? "").replace(/\s+/g, " ").replace(/^["'«»\s]+|["'«».\s]+$/g, "");
  return s ? s.slice(0, max) : null;
}

/**
 * Quello che torna dal modello, ripulito. Un tipo che non è nel catalogo
 * diventa null (un tipo inventato non fallisce: cambia se la clip entra in
 * una VSL), i tag diventano parole corte in minuscolo, senza doppioni.
 */
export function normalizzaClassifica(raw: unknown): Classifica {
  const x = (raw ?? {}) as Record<string, unknown>;
  const tipologia = String(x.tipologia ?? "").trim();
  const tag = Array.isArray(x.tag) ? x.tag : [];
  return {
    titolo: riga(x.titolo, 120),
    tag: [...new Set(tag
      .map((t) => String(t ?? "").trim().toLowerCase().replace(/^#/, ""))
      .filter((t) => t.length > 1 && t.length < 24))].slice(0, 6),
    tipologia: IDS_TIPOLOGIA.has(tipologia) ? tipologia : null,
    soggetto: riga(x.soggetto, 80),
    luogo: riga(x.luogo, 80),
    cosa: riga(x.cosa, 240),
  };
}

/**
 * Scribe che rifiuta il file perché «non è audio riproducibile» su un video
 * che il browser apre benissimo vuol dire una cosa sola: il video non ha una
 * traccia audio. Le clip generate mute (Wan, inserti) sono tutte così — e una
 * clip senza audio è muta per definizione, non «da verificare».
 */
export function senzaTracciaAudio(errore: string | null | undefined): boolean {
  return /invalid_audio|corrupted|no audio|does not contain (an )?audio|audio stream/i.test(String(errore ?? ""));
}

/**
 * Se qualcuno parla, dalla trascrizione del file.
 *
 * - trascritta con almeno tre parole → parla;
 * - trascritta e vuota → muta (è la prova che serve a una voce fuori campo);
 * - una o due parole → non si decide: un «ok» di sottofondo non fa di un
 *   b-roll un parlato, ma nemmeno lo rende sicuro;
 * - non trascritta → non si sa.
 */
export function parlaDaTrascrizione(t: { trascritta: boolean; testo?: string | null; senzaAudio?: boolean }): boolean | null {
  // Senza traccia audio nessuno può parlare: è la prova più forte di tutte.
  if (t.senzaAudio) return false;
  if (!t.trascritta) return null;
  const parole = String(t.testo ?? "").trim().split(/\s+/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length;
  if (parole === 0) return false;
  if (parole >= 3) return true;
  return null;
}

export type SchedaAttuale = {
  titolo: string | null; tag: string[] | null; tipologia: string | null;
  soggetto: string | null; luogo: string | null; note: string | null;
  parlato: boolean | null; copione: string | null;
  meta: Record<string, unknown> | null;
};

/**
 * Cosa scrivere sulla riga. Solo i buchi.
 *
 * Il titolo vale come buco anche quando è il nome del file (`meta.titolo_da_file`):
 * «IMG_4412» non è un titolo che qualcuno ha scelto. I tag si UNISCONO. Il
 * parlato lo decide la trascrizione; senza, il tipo riconosciuto (un b-roll è
 * muto, un talking head parla); un valore già scritto non si tocca.
 */
export function patchDaClassifica(
  att: SchedaAttuale,
  c: Classifica,
  voce: { trascritta: boolean; testo?: string | null; senzaAudio?: boolean },
): Record<string, unknown> {
  const p: Record<string, unknown> = {};
  const titoloDaFile = att.meta?.titolo_da_file === true;
  if (c.titolo && (!(att.titolo ?? "").trim() || titoloDaFile)) p.titolo = c.titolo;
  const tag = [...new Set([...(att.tag ?? []), ...c.tag])];
  if (tag.length !== (att.tag ?? []).length) p.tag = tag;
  if (!att.tipologia && c.tipologia) p.tipologia = c.tipologia;
  if (!att.soggetto && c.soggetto) p.soggetto = c.soggetto;
  if (!att.luogo && c.luogo) p.luogo = c.luogo;
  if (!att.note && c.cosa) p.note = c.cosa;

  if (att.parlato == null) {
    const parla = parlaDaTrascrizione(voce) ?? parlaDaTipologia((p.tipologia as string) ?? att.tipologia);
    if (parla != null) p.parlato = parla;
  }
  // Su un parlato la frase è il campo che la ritrova: si scrive dal file.
  const testo = String(voce.testo ?? "").trim();
  if (voce.trascritta && testo && !att.copione && parlaDaTrascrizione(voce) === true) p.copione = testo.slice(0, 4000);

  p.meta = {
    ...(att.meta ?? {}),
    classificata: true,
    titolo_da_file: titoloDaFile && !p.titolo,
    // Da dove viene ogni campo: una scheda automatica si corregge meglio se
    // sai che è automatica.
    classifica_fonte: { vista: "fotogrammi", parlato: voce.senzaAudio ? "senza traccia audio" : voce.trascritta ? "trascrizione" : "tipo" },
  };
  return p;
}
