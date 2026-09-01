import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import {
  prezzoPack, confrontaPiani, rigaRisparmio, volumeCoerente,
  type Pack, type Piano, type Prezzo, type Confronto,
} from "@/lib/crediti-prezzo";

// Il listino dei crediti visto dal piano di chi guarda.
//
// Qui c'è solo lettura: il prezzo, lo sconto e il confronto fra piani li
// calcola `crediti-prezzo.ts`, che è puro e provato. È l'unico punto del
// prodotto in cui il sistema consiglia al cliente di spendere di più, e un
// consiglio del genere o è aritmetica verificabile o è marketing.

export type ListinoPiano = {
  /** i pacchetti col prezzo già scontato dal piano */
  prezzi: Prezzo[];
  piano: Piano | null;
  /** i piani superiori messi a confronto, o null se il ritmo non si conosce */
  confronti: Confronto[] | null;
  /** la riga da mostrare sotto i pacchetti, o null se non c'è niente di onesto da dire */
  riga: string | null;
  /** rilievi sul listino: lo sconto a volume regge? */
  rilieviListino: string[];
};

/**
 * `ritmoMensile` sono gli euro di crediti consumati in un mese, MISURATI.
 * `null` quando non c'è abbastanza storia: senza, nessun consiglio.
 */
export async function listinoPerPiano(brand: string, ritmoMensile: number | null): Promise<ListinoPiano> {
  const supabase = getServerSupabase();

  const [accR, packR, pianiR] = await Promise.all([
    supabase.from("accounts").select("plan").eq("brand", brand).maybeSingle(),
    supabase.from("credit_packs").select("slug, nome, prezzo_eur, valore_eur")
      .eq("attivo", true).order("sort"),
    supabase.from("billing_plans").select("slug, nome, prezzo_mese, sconto_crediti")
      .eq("attivo", true).eq("pubblico", true).order("prezzo_mese"),
  ]);

  const packs = ((packR.data as Pack[] | null) ?? []).map((p) => ({
    ...p, prezzo_eur: Number(p.prezzo_eur), valore_eur: Number(p.valore_eur),
  }));
  const piani = ((pianiR.data as Piano[] | null) ?? []).map((p) => ({
    ...p, prezzo_mese: Number(p.prezzo_mese), sconto_crediti: Number(p.sconto_crediti),
  }));

  const slug = (accR.data as { plan: string | null } | null)?.plan ?? null;
  const piano = piani.find((p) => p.slug === slug) ?? null;
  const sconto = piano?.sconto_crediti ?? 0;

  // Solo i piani che costano più di quello attuale: proporre di scendere per
  // risparmiare sui crediti sarebbe un consiglio che il cliente non ha chiesto
  // e che non sappiamo valutare — il piano porta anche funzioni.
  const superiori = piano ? piani.filter((p) => p.prezzo_mese > piano.prezzo_mese) : piani;
  const confronti = piano ? confrontaPiani(piano, superiori, ritmoMensile) : null;

  return {
    prezzi: packs.map((p) => prezzoPack(p, sconto)),
    piano,
    confronti,
    riga: rigaRisparmio(confronti),
    rilieviListino: volumeCoerente(packs).rilievi,
  };
}
