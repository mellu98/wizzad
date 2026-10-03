import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { kieConfig } from "./providers";
import { statoPool } from "./coda-conti";

// Il terzo vincolo: il portafoglio del fornitore.
//
// Il tetto giornaliero di `ai_budget` limita la VELOCITÀ di spesa. Il saldo
// comprato in `credit_ledger` limita il TOTALE. Nessuno dei due sa se dal
// fornitore uscirà qualcosa: quello lo decide il suo conto, che è un terzo
// numero e vive fuori da Jarvis.
//
// Senza questo controllo il sistema prenotava il suo budget, diceva «vai», e
// poi KIE rispondeva che non ha soldi: 36 fallimenti su 96, sempre in grappoli
// — perché un batch scopre il muro una scena alla volta e ci sbatte contro
// ventotto volte.
//
// ## Perché in crediti e non in euro
//
// KIE parla in crediti, e il tasso crediti→euro non è configurato (sta sulla
// fattura, non lo indovina il codice). Convertire per confrontare sarebbe
// aggiungere una stima a una stima. In crediti invece il confronto è ESATTO:
// il saldo è in crediti e il consumo reale di ogni generazione è registrato in
// crediti in `studio_jobs.output`. Si confronta la moneta del fornitore con la
// moneta del fornitore.
//
// ## Perché il costo per generazione si misura invece di dichiararlo
//
// Sui dati veri: `nano-banana-2` consuma 8 crediti, sempre — minimo 8, massimo
// 8 su 259 generazioni. `kling-3.0/video` va da 60 a 300 secondo la durata,
// mediana 159. Un numero scritto nel codice sarebbe sbagliato al primo ritocco
// di listino del fornitore; la storia di quel brand è invece sempre vera.

const TTL_MS = 45_000;
const cache = new Map<string, { t: number; crediti: number | null; errore?: string }>();

export type SaldoFornitore = {
  /** crediti residui sul conto del fornitore. null = non leggibile */
  crediti: number | null;
  /** perché non è leggibile, quando non lo è */
  errore?: string;
};

/**
 * I crediti residui su KIE. In cache per 45 secondi e per brand: un batch da
 * ventotto generazioni deve fare UNA lettura, non ventotto, e due clienti non
 * condividono il conto (chi porta la propria chiave paga il proprio).
 */
export async function saldoKie(brand?: string): Promise<SaldoFornitore> {
  const b = brand ?? (await brandAttivo());
  const ora = Date.now();
  const c = cache.get(b);
  if (c && ora - c.t < TTL_MS) return { crediti: c.crediti, errore: c.errore };

  const cfg = await kieConfig();
  if (!cfg) {
    const r = { t: ora, crediti: null, errore: "KIE non configurato" };
    cache.set(b, r);
    return { crediti: null, errore: r.errore };
  }
  try {
    const res = await fetch(`${cfg.base}/api/v1/chat/credit`, {
      headers: { authorization: `Bearer ${cfg.key}` },
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({})) as { code?: number; msg?: string; data?: unknown };
    if (json.code !== 200 || typeof json.data !== "number") {
      // Un saldo illeggibile NON blocca: si prosegue e si lascia parlare il
      // provider. Meglio un fallimento vero che un blocco inventato.
      const errore = json.msg ?? `KIE HTTP ${res.status}`;
      cache.set(b, { t: ora, crediti: null, errore });
      return { crediti: null, errore };
    }
    cache.set(b, { t: ora, crediti: json.data });
    return { crediti: json.data };
  } catch (e) {
    const errore = e instanceof Error ? e.message : String(e);
    cache.set(b, { t: ora, crediti: null, errore });
    return { crediti: null, errore };
  }
}

/** Il saldo appena letto non vale più: lo si rilegge al prossimo controllo. */
export function scordaSaldo(brand: string): void {
  cache.delete(brand);
}

/**
 * Il fornitore ha appena detto in faccia che non ha crediti: si prende per vera
 * la sua parola e si azzera la cache al valore che ha dichiarato.
 *
 * Serve a fermare il RESTO del batch dal server, senza aspettare che il browser
 * se ne accorga. È la rete che rende impossibile il grappolo di ventotto errori
 * identici anche se la pagina è vecchia o la chiamata arriva dall'MCP.
 */
export function segnaFornitoreASecco(brand: string): void {
  cache.set(brand, { t: Date.now(), crediti: 0 });
}

/** Il fornitore risponde così quando il conto è a secco. */
export const SENZA_CREDITI = /credits?\s*insufficient|insufficient\s*credits|not\s*enough\s*credit|top\s*up/i;

/**
 * Quanti crediti consuma davvero una generazione di questo tipo, secondo la
 * storia di questo brand.
 *
 * Mediana e non media: le clip vanno da 60 a 300 crediti secondo la durata, e
 * la media di dieci clip con una da 300 dentro descrive la clip da 300.
 */
export async function creditiPerGenerazione(
  kind: "image" | "video",
  model: string | null,
  brand: string,
): Promise<number | null> {
  const supabase = getServerSupabase();
  let q = supabase.from("studio_jobs")
    .select("output")
    .eq("brand", brand).eq("kind", kind).eq("status", "done")
    .order("id", { ascending: false }).limit(30);
  if (model) q = q.eq("model", model);
  const { data } = await q;
  const valori = (((data as { output: { crediti?: number | null } | null }[]) ?? [])
    .map((r) => r.output?.crediti)
    .filter((v): v is number => typeof v === "number" && v > 0))
    .sort((a, b) => a - b);
  if (valori.length === 0) return null;
  return valori[Math.floor(valori.length / 2)];
}

export type Capienza = {
  /** crediti sul conto del fornitore, null se non leggibile */
  crediti: number | null;
  /** consumo tipico di UNA generazione, misurato; null se non c'è storia */
  perGenerazione: number | null;
  /** quante generazioni il saldo copre, se sappiamo entrambi i numeri */
  coperte: number | null;
  /** quante ne sono state chieste */
  chieste: number;
  /** false solo quando siamo CERTI che non ne esce nemmeno una */
  parte: boolean;
  /** la frase da mostrare, già scritta. null quando non c'è niente da dire */
  avviso: string | null;
};

/**
 * Il conto del fornitore basta per questo batch?
 *
 * Distingue due risposte diverse, e la distinzione è il punto: «non ne esce
 * nemmeno una» è una certezza e ferma; «ne escono nove su ventotto» è una
 * stima e avverte. Un blocco basato su una stima ferma anche i batch che
 * sarebbero passati, e allora si impara a scavalcarlo.
 */
export async function capienzaFornitore(opts: {
  kind: "image" | "video";
  model?: string | null;
  chieste: number;
  brand?: string;
}): Promise<Capienza> {
  const brand = opts.brand ?? (await brandAttivo());
  const [{ crediti, errore }, perGenerazione] = await Promise.all([
    saldoKie(brand),
    creditiPerGenerazione(opts.kind, opts.model ?? null, brand),
  ]);
  const cosa = opts.kind === "video" ? "clip" : "immagini";

  if (crediti == null) {
    return {
      crediti: null, perGenerazione, coperte: null, chieste: opts.chieste, parte: true,
      avviso: errore ? `Saldo del fornitore non leggibile (${errore}): si prova comunque.` : null,
    };
  }
  if (crediti <= 0) {
    return {
      crediti, perGenerazione, coperte: 0, chieste: opts.chieste, parte: false,
      avviso: `Il conto KIE è a zero crediti: nessuna generazione può uscire. Ricarica su kie.ai — il budget di wizzadd.ai non c'entra, e finché è a secco ogni tentativo fallisce subito.`,
    };
  }
  if (perGenerazione == null) {
    return {
      crediti, perGenerazione: null, coperte: null, chieste: opts.chieste, parte: true,
      avviso: `Il fornitore ha ${crediti.toLocaleString("it-IT", { useGrouping: true })} crediti. Quanti ne consuma una generazione con questo motore non lo sappiamo ancora: si vedrà dalla prima.`,
    };
  }
  const coperte = Math.floor(crediti / perGenerazione);
  if (coperte === 0) {
    return {
      crediti, perGenerazione, coperte, chieste: opts.chieste, parte: false,
      avviso: `Il fornitore ha ${crediti.toLocaleString("it-IT", { useGrouping: true })} crediti e una ${cosa === "clip" ? "clip" : "immagine"} ne consuma circa ${perGenerazione}: non basta per nessuna. Ricarica su kie.ai.`,
    };
  }
  if (coperte < opts.chieste) {
    return {
      crediti, perGenerazione, coperte, chieste: opts.chieste, parte: true,
      avviso: `Il fornitore ha credito per circa ${coperte} ${cosa} su ${opts.chieste} (${crediti.toLocaleString("it-IT", { useGrouping: true })} crediti, ~${perGenerazione} a testa). Le ultime falliranno: ricarica prima, o genera in due volte.`,
    };
  }
  return { crediti, perGenerazione, coperte, chieste: opts.chieste, parte: true, avviso: null };
}

/**
 * Lo stato del pool del fornitore, per la plancia.
 *
 * La differenza con `capienzaFornitore` è **quando** serve: quella si chiede
 * prima di un batch, per non partire contro un muro. Questa si guarda senza
 * che nessuno stia generando, e serve a ricaricare PRIMA del muro.
 *
 * Oggi il conto a secco si scopre da un errore in faccia a un cliente — che
 * per giunta legge «crediti insufficienti» e pensa che siano finiti i suoi.
 *
 * La soglia è in **generazioni**, non in crediti: «restano 4.200 crediti» non
 * dice niente a nessuno, «restano 26 clip» sì.
 */
export async function statoPoolFornitore(brand: string) {
  const [saldo, perImg, perVid] = await Promise.all([
    saldoKie(brand),
    creditiPerGenerazione("image", null, brand),
    creditiPerGenerazione("video", null, brand),
  ]);
  // Il costo tipico è quello della cosa CARA: una clip. Misurare la capienza
  // sulle immagini direbbe «ne restano trecento» a un conto che non copre
  // nemmeno cinque clip, ed è la stessa illusione di prima con un numero
  // grande davanti.
  const medio = perVid ?? perImg;
  return {
    ...statoPool(saldo.crediti, medio),
    errore: saldo.errore ?? null,
    perImmagine: perImg,
    perClip: perVid,
  };
}
