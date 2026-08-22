import "server-only";
import { getServerSupabase } from "@/lib/supabase";

// Il quadro dei pagamenti: cosa entra da Whop, cosa costa il pool, cosa resta.
//
// Il margine ha due leve e la pagina le tiene separate, perché si muovono per
// ragioni diverse e vanno decise separatamente:
//
//   sconto in acquisto → quanto paghi tu un euro di generazione. Lo alzi
//                        comprando più grosso;
//   ricarico in vendita → quanto lo fai pagare. Lo alzi cambiando il listino.
//
// Un unico numero «margine» nasconde quale delle due sta reggendo il conto.

export type Pool = {
  fornitore: string; pagato: number; comprato: number;
  costoUnitario: number | null; erogato: number; residuo: number; costoErogato: number;
};

export type Margine = {
  incassato: number; valoreVenduto: number; costoUnitario: number | null;
  costoDelVenduto: number | null; margineTeorico: number | null;
  ricarico: number | null; scontoAcquisto: number | null;
};

export type Pacchetto = {
  slug: string; nome: string; descrizione: string | null;
  prezzo_eur: number; valore_eur: number; whop_plan_id: string | null;
  attivo: boolean; sort: number;
};

export type ContoCrediti = {
  brand: string; name: string; modo: string; saldo: number;
  accreditato: number; consumato: number; whop: string | null;
};

export type EventoRiga = {
  webhook_id: string; tipo: string; esito: string; errore: string | null;
  brand: string | null; ricevuto_il: string;
};

/** L'imbuto di un pacchetto: quanti aprono il checkout e quanti pagano. */
export type Imbuto = {
  pack_slug: string; nome_pacchetto: string | null;
  prezzo: number | null; valore: number | null;
  aperti: number; pagati: number; abbandonati: number;
  incassato: number | null; valore_venduto: number | null;
  chiusi_per_ipotesi: number; ultimo: string | null;
};

export type Richiesta = {
  id: number; brand: string; tipo: string; stato: string;
  nota: string | null; chiesto_da: string | null; chiesto_il: string;
};

export type Pagamenti = {
  pool: Pool | null;
  ricariche: { id: number; fornitore: string; pagato_eur: number; valore_eur: number; nota: string | null; fatta_il: string }[];
  margine: Margine | null;
  pacchetti: Pacchetto[];
  ordini: { id: number; brand: string; pack_slug: string | null; prezzo_eur: number; valore_eur: number; provider: string; stato: string; creato_il: string }[];
  conti: ContoCrediti[];
  eventi: EventoRiga[];
  prodotti: { whop_id: string; tipo: string; target: string; nota: string | null }[];
  piani: { slug: string; nome: string }[];
  /** l'imbuto per pacchetto: la prima casella e' l'intento, non il pagamento */
  imbuto: Imbuto[];
  /** cosa i clienti hanno chiesto e nessuno ha ancora evaso */
  richieste: Richiesta[];
  whopConfigurato: boolean;
  errore?: string;
};

export async function leggiPagamenti(): Promise<Pagamenti> {
  const vuoto: Pagamenti = {
    pool: null, ricariche: [], margine: null, pacchetti: [], ordini: [],
    conti: [], eventi: [], prodotti: [], piani: [], imbuto: [], richieste: [],
    whopConfigurato: false,
  };
  try {
    const supabase = getServerSupabase();
    const [poolRes, ricRes, margRes, packRes, ordRes, accRes, saldoRes, evRes, prodRes, pianiRes, imbRes, richRes] = await Promise.all([
      supabase.from("v_pool_stato").select("*").limit(1).maybeSingle(),
      supabase.from("pool_ricariche").select("*").order("id", { ascending: false }).limit(40),
      supabase.from("v_crediti_margine").select("*").limit(1).maybeSingle(),
      supabase.from("credit_packs").select("*").order("sort"),
      supabase.from("credit_orders").select("*").order("id", { ascending: false }).limit(60),
      supabase.from("accounts").select("brand, name, crediti_modo, whop_membership_id").order("brand"),
      supabase.from("v_credit_saldo").select("*"),
      supabase.from("whop_eventi").select("webhook_id, tipo, esito, errore, brand, ricevuto_il").order("ricevuto_il", { ascending: false }).limit(50),
      supabase.from("whop_prodotti").select("*").order("whop_id"),
      supabase.from("billing_plans").select("slug, nome").order("sort"),
      supabase.from("v_credit_funnel").select("*"),
      supabase.from("crediti_richieste").select("*").eq("stato", "aperta").order("chiesto_il", { ascending: false }),
    ]);

    const p = poolRes.data as Record<string, unknown> | null;
    const pool: Pool | null = p ? {
      fornitore: String(p.fornitore ?? "kie"),
      pagato: Number(p.pagato ?? 0), comprato: Number(p.comprato ?? 0),
      costoUnitario: p.costo_unitario === null ? null : Number(p.costo_unitario),
      erogato: Number(p.erogato ?? 0), residuo: Number(p.residuo ?? 0),
      costoErogato: Number(p.costo_erogato ?? 0),
    } : null;

    const m = margRes.data as Record<string, unknown> | null;
    const margine: Margine | null = m ? {
      incassato: Number(m.incassato ?? 0), valoreVenduto: Number(m.valore_venduto ?? 0),
      costoUnitario: m.costo_unitario === null ? null : Number(m.costo_unitario),
      costoDelVenduto: m.costo_del_venduto === null ? null : Number(m.costo_del_venduto),
      margineTeorico: m.margine_teorico === null ? null : Number(m.margine_teorico),
      ricarico: m.ricarico === null ? null : Number(m.ricarico),
      scontoAcquisto: m.sconto_acquisto === null ? null : Number(m.sconto_acquisto),
    } : null;

    const saldi = Object.fromEntries(
      (((saldoRes.data as Record<string, unknown>[]) ?? [])).map((s) => [String(s.brand), s])
    );
    const conti: ContoCrediti[] = ((accRes.data as Record<string, unknown>[]) ?? []).map((a) => {
      const s = saldi[String(a.brand)] as Record<string, unknown> | undefined;
      return {
        brand: String(a.brand), name: String(a.name),
        modo: String(a.crediti_modo ?? "kie_diretto"),
        saldo: Number(s?.saldo ?? 0),
        accreditato: Number(s?.accreditato ?? 0),
        consumato: Number(s?.consumato ?? 0),
        whop: (a.whop_membership_id as string) ?? null,
      };
    });

    return {
      pool,
      ricariche: ((ricRes.data as Pagamenti["ricariche"]) ?? []),
      margine,
      pacchetti: ((packRes.data as Pacchetto[]) ?? []),
      ordini: ((ordRes.data as Pagamenti["ordini"]) ?? []),
      conti,
      eventi: ((evRes.data as EventoRiga[]) ?? []),
      prodotti: ((prodRes.data as Pagamenti["prodotti"]) ?? []),
      piani: ((pianiRes.data as { slug: string; nome: string }[]) ?? []),
      imbuto: ((imbRes.data as Imbuto[]) ?? []).sort((a, b) => (b.pagati - a.pagati) || (b.aperti - a.aperti)),
      richieste: ((richRes.data as Richiesta[]) ?? []),
      // Non si legge il segreto, si legge se esiste: un valore così non deve
      // arrivare al browser nemmeno mascherato.
      whopConfigurato: !!process.env.WHOP_WEBHOOK_SECRET,
    };
  } catch (e) {
    return { ...vuoto, errore: (e as Error).message };
  }
}
