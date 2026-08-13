import "server-only";
import { getServerSupabase } from "@/lib/supabase";

// Il mercato, letto e messo in ordine.
//
// Le query stanno qui e non nella pagina, come per il resto del sistema. Il
// calcolo derivato — mediane, dove cade il nostro prezzo, quanto è vecchia una
// rilevazione — sta qui e non nel database: sono numeri di lettura, cambiano
// col modo in cui li guardi, e non vanno scritti da nessuna parte.
//
// Regola ferma: una riga senza fonte e senza data di verifica è un'opinione.
// La pagina la marca come tale invece di mostrarla come un fatto.

export type Competitor = {
  id: number;
  slug: string;
  nome: string;
  categoria: string;
  mercato: string;
  sito: string | null;
  fondatore: string | null;
  descrizione: string | null;
  modello: string | null;
  prezzo_da: number | null;
  prezzo_a: number | null;
  valuta: string;
  prezzo_note: string | null;
  pubblico: string | null;
  forza: string | null;
  debolezza: string | null;
  overlap: string;
  minaccia: number;
  cosa_impariamo: string | null;
  noi: boolean;
  fonte_url: string | null;
  verificato_il: string | null;
  attivo: boolean;
};

export type Movimento = {
  competitor_id: number;
  slug: string;
  nome: string;
  categoria: string;
  rilevato_il: string;
  prezzo_da: number | null;
  prezzo_da_prec: number | null;
  prezzo_var_pct: number | null;
  membri: number | null;
  membri_prec: number | null;
  membri_var_pct: number | null;
  nota: string | null;
  fonte_url: string | null;
};

export type Lezione = {
  id: number;
  titolo: string;
  evidenza: string;
  decisione: string | null;
  stato: string;
  competitor_id: number | null;
  created_at: string;
};

export type Snapshot = {
  id: number;
  competitor_id: number;
  rilevato_il: string;
  prezzo_da: number | null;
  prezzo_a: number | null;
  valuta: string | null;
  membri: number | null;
  nota: string | null;
  fonte_url: string | null;
};

/** Le categorie, con il nome che si legge e l'ordine in cui contano per noi. */
export const CATEGORIE: { id: string; nome: string; spiega: string }[] = [
  { id: "creative_ai", nome: "Software creativo AI", spiega: "Chi produce le clip: è il nostro campo." },
  { id: "community", nome: "Community e metodo", spiega: "Chi vende il come, senza strumento." },
  { id: "creative_intel", nome: "Intelligence creativa", spiega: "Chi raccoglie e misura le ad altrui." },
  { id: "analytics", nome: "Analitica ecommerce", spiega: "Il conto economico: il nostro add-on." },
  { id: "tracking", nome: "Tracciamento", spiega: "L'attribuzione degli ordini: Track'em." },
  { id: "logistica", nome: "Logistica e COD", spiega: "Non concorrenti: canali dove stanno i clienti." },
  { id: "formazione", nome: "Formazione generalista", spiega: "L'ancora di prezzo del sapere, in Italia." },
];

export const nomeCategoria = (id: string) =>
  CATEGORIE.find((c) => c.id === id)?.nome ?? id;

/** Cambio dichiarato, non preso da un servizio: serve a confrontare, non a fatturare. */
export const USD_EUR = 0.92;

export function inEuro(valore: number | null, valuta: string | null): number | null {
  if (valore === null || valore === undefined) return null;
  return valuta === "USD" ? Math.round(valore * USD_EUR) : valore;
}

/** Quanti giorni ha una verifica. Oltre 90 la riga va riguardata. */
export function eta(data: string | null): number | null {
  if (!data) return null;
  return Math.floor((Date.now() - new Date(data).getTime()) / 86400000);
}

function mediana(valori: number[]): number | null {
  if (!valori.length) return null;
  const v = [...valori].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

/**
 * La forbice di una categoria in euro, e dove cade il nostro prezzo dentro
 * quella forbice. È il numero che serve per decidere se alzare o tenere.
 */
export type Forbice = {
  categoria: string;
  quanti: number;
  min: number | null;
  mediana: number | null;
  max: number | null;
  diretti: number;
  minacciaMedia: number | null;
};

export function forbice(comp: Competitor[], categoria: string): Forbice {
  const altri = comp.filter((c) => c.categoria === categoria && !c.noi && c.attivo);
  const prezzi = altri
    .map((c) => inEuro(c.prezzo_da, c.valuta))
    .filter((p): p is number => p !== null && p > 0);
  const minacce = altri.map((c) => c.minaccia);
  return {
    categoria,
    quanti: altri.length,
    min: prezzi.length ? Math.min(...prezzi) : null,
    mediana: mediana(prezzi),
    max: prezzi.length ? Math.max(...prezzi) : null,
    diretti: altri.filter((c) => c.overlap === "diretto").length,
    minacciaMedia: minacce.length
      ? Math.round((minacce.reduce((t, m) => t + m, 0) / minacce.length) * 10) / 10
      : null,
  };
}

/** Il quadro completo, in una lettura sola. */
export async function leggiMercato() {
  // La configurazione mancante è un errore da mostrare, non una pagina rotta:
  // questa è la plancia di chi deve capire cosa non va.
  let supabase: ReturnType<typeof getServerSupabase>;
  try {
    supabase = getServerSupabase();
  } catch (e) {
    return {
      competitors: [] as Competitor[], noi: null, movimenti: [] as Movimento[],
      lezioni: [] as Lezione[], snapshots: [] as Snapshot[], errore: (e as Error).message,
    };
  }
  const [compRes, movRes, lezRes, snapRes] = await Promise.all([
    supabase.from("competitors").select("*").order("minaccia", { ascending: false }).order("nome"),
    supabase.from("v_mercato_movimenti").select("*"),
    supabase.from("mercato_lezioni").select("*").order("id"),
    supabase.from("competitor_snapshots").select("*").order("rilevato_il", { ascending: false }),
  ]);

  const competitors = (compRes.data as Competitor[]) ?? [];
  const noi = competitors.find((c) => c.noi) ?? null;

  return {
    competitors,
    noi,
    movimenti: (movRes.data as Movimento[]) ?? [],
    lezioni: (lezRes.data as Lezione[]) ?? [],
    snapshots: (snapRes.data as Snapshot[]) ?? [],
    errore: compRes.error?.message ?? null,
  };
}
