"use client";

import { useEffect, useRef } from "react";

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
const PRIMO = 3_000;
const MAX = 12_000;
/** Oltre questo, si smette e si dice perché. La mediana misurata di
 *  un'immagine è ~41s; sei minuti è il novantanovesimo percentile, non una
 *  speranza. */
const PAZIENZA_MS = 6 * 60_000;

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
        .then((r) => r.json()).catch(() => null);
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
  const j = await fetch("/api/studio/libera").then((r) => r.json()).catch(() => null);
  return ((j?.feed ?? []) as { id: number }[]).reduce((m, a) => Math.max(m, a.id), 0);
}
