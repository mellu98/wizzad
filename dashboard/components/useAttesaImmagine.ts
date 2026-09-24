"use client";

import { useEffect, useRef } from "react";
import { leggiJson } from "@/lib/leggi-json";

// Aspettare un'immagine che sta arrivando — una volta sola, per tutti.
//
// I tre percorsi guidati (podcast, autority, voce fuori campo) avevano lo
// stesso ciclo copiato tre volte, e con lui gli stessi tre difetti:
//
//   1. **non finiva mai.** Il polling si richiamava ogni cinque secondi
//      all'infinito: se la generazione falliva — crediti finiti, prompt
//      rifiutato, modello inesistente — la pagina restava a «genero…» per
//      sempre. Un'attesa senza fine non è un'attesa: è un blocco che sembra
//      colpa del sistema;
//   2. **non guardava l'errore.** Cercava solo l'immagine nel feed. Il job
//      fallito era lì, con dentro il motivo vero, e nessuno lo leggeva;
//   3. **chiedeva troppo.** Cinque secondi fissi per minuti sono decine di
//      richieste per un'attesa che dura in mediana quaranta secondi.
//
// Qui l'attesa ha una fine dichiarata, legge l'errore del provider quando c'è,
// e rallenta man mano — fitta all'inizio, quando la risposta è probabile.

/** Da quanti secondi si parte e fin dove si rallenta. */
export const PRIMO = 3_000;
export const MAX = 12_000;
/** Oltre questo, si smette e si dice perché. La mediana misurata di
 *  un'immagine è ~41s; sei minuti è il novantanovesimo percentile, non una
 *  speranza. */
export const PAZIENZA_MS = 6 * 60_000;

type Asset = { id: number; kind: string; op: string | null; url: string };
type Job = { id: number; status: string; error: string | null };

export function useAttesaImmagine(opts: {
  /** Il prefisso di `op` da aspettare. `null` = non aspettare niente. */
  op: string | null;
  /** L'id più alto del feed PRIMA di lanciare: separa il nuovo dal vecchio. */
  daId: number;
  onTrovata: (url: string) => void;
  /** Perché ha smesso: l'errore vero del provider, o la pazienza finita. */
  onFinita: (motivo: string) => void;
}) {
  const { op, daId, onTrovata, onFinita } = opts;
  // I callback entrano in un ref: cambiano a ogni render, e metterli fra le
  // dipendenze farebbe ripartire l'attesa da capo a ogni battuta di tasto.
  const cb = useRef({ onTrovata, onFinita });
  cb.current = { onTrovata, onFinita };

  useEffect(() => {
    if (!op) return;
    let vivo = true;
    let attesa = PRIMO;
    const inizio = Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;

    const giro = async () => {
      if (!vivo) return;
      // Riconciliare prima di guardare: il callback del fornitore può essere
      // già arrivato, e il refresh è ciò che trasforma un job finito in un
      // asset visibile.
      await fetch("/api/studio/refresh", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      }).catch(() => null);

      const j = await fetch(`/api/studio/libera?op=${encodeURIComponent(op)}`)
        .then(leggiJson).catch(() => null);
      if (!vivo) return;

      const trovata = ((j?.feed ?? []) as Asset[]).find(
        (a) => a.kind === "image" && (a.op ?? "").startsWith(op) && a.id > daId && a.url);
      if (trovata) { cb.current.onTrovata(trovata.url); return; }

      // L'errore del provider arriva PRIMA della pazienza: se il job è morto,
      // aspettare altri cinque minuti non lo fa resuscitare.
      const morto = ((j?.attesi ?? []) as Job[]).find((x) => x.status === "error" && x.id > daId);
      if (morto) {
        cb.current.onFinita(morto.error?.trim() || "la generazione è fallita senza un motivo dichiarato dal fornitore");
        return;
      }

      if (Date.now() - inizio > PAZIENZA_MS) {
        cb.current.onFinita(
          "l'immagine non è arrivata in sei minuti. Non è necessariamente persa: guarda in Motori e budget se il job è ancora in volo o se è finito il tetto giornaliero.",
        );
        return;
      }
      attesa = Math.min(Math.round(attesa * 1.35), MAX);
      timer = setTimeout(giro, attesa);
    };

    timer = setTimeout(giro, PRIMO);
    return () => { vivo = false; if (timer) clearTimeout(timer); };
  }, [op, daId]);
}

/** L'id più alto del feed adesso: quello che separa il nuovo dal vecchio. */
export async function ultimoIdFeed(): Promise<number> {
  const j = await fetch("/api/studio/libera").then(leggiJson).catch(() => null);
  return ((j?.feed ?? []) as { id: number }[]).reduce((m, a) => Math.max(m, a.id), 0);
}

/**
 * Aspettare un RITRATTO — che non passa dal feed.
 *
 * Il feed di `/api/studio/libera` esclude per costruzione gli asset con
 * `avatar_id`, e un ritratto ce l'ha: e' la foto che diventa riferimento
 * bloccato dell'avatar. Quindi qui non si cerca un asset: si guarda se
 * l'avatar ha UNA FOTO IN PIU' di prima. L'errore invece arriva dallo stesso
 * posto di sempre — il job, cercato per prefisso di `op`.
 *
 * Stesse regole dell'attesa sopra: una fine dichiarata, l'errore vero, il
 * ritmo che rallenta.
 */
export function useAttesaRitratto(opts: {
  /** L'avatar da guardare. `null` = non aspettare niente. */
  avatarId: number | null;
  /** Quante foto aveva PRIMA di lanciare: la nuova e' quella in piu'. */
  refsPrima: number;
  onTrovata: (url: string) => void;
  onFinita: (motivo: string) => void;
}) {
  const { avatarId, refsPrima, onTrovata, onFinita } = opts;
  const cb = useRef({ onTrovata, onFinita });
  cb.current = { onTrovata, onFinita };

  useEffect(() => {
    if (!avatarId) return;
    let vivo = true;
    let attesa = PRIMO;
    const inizio = Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;

    const giro = async () => {
      if (!vivo) return;
      await fetch("/api/studio/refresh", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      }).catch(() => null);

      const [av, lib] = await Promise.all([
        fetch("/api/studio/avatar").then(leggiJson).catch(() => null),
        fetch(`/api/studio/libera?op=${encodeURIComponent(`ritratto-${avatarId}`)}`).then(leggiJson).catch(() => null),
      ]);
      if (!vivo) return;

      const mio = ((av?.avatars ?? []) as { id: number; reference_urls?: string[] | null }[])
        .find((a) => a.id === avatarId);
      const refs = mio?.reference_urls ?? [];
      if (refs.length > refsPrima) { cb.current.onTrovata(refs[refs.length - 1]); return; }

      const morto = ((lib?.attesi ?? []) as Job[]).find((x) => x.status === "error");
      if (morto) {
        cb.current.onFinita(morto.error?.trim() || "la generazione e' fallita senza un motivo dichiarato dal fornitore");
        return;
      }
      if (Date.now() - inizio > PAZIENZA_MS) {
        cb.current.onFinita("il ritratto non e' arrivato in sei minuti. Guarda in Motori e budget se il job e' ancora in volo o se e' finito il tetto.");
        return;
      }
      attesa = Math.min(Math.round(attesa * 1.35), MAX);
      timer = setTimeout(giro, attesa);
    };

    timer = setTimeout(giro, PRIMO);
    return () => { vivo = false; if (timer) clearTimeout(timer); };
  }, [avatarId, refsPrima]);
}
