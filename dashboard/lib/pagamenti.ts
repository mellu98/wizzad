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

/**
 * La scheda di un piano nella plancia: il prodotto Whop che lo vende, il link
 * di checkout, e cosa è successo davvero su quel prodotto. Ogni numero viene
 * dagli eventi registrati — non da un contatore scritto a parte.
 */
export type PianoWhop = {
  slug: string; nome: string; prezzo_mese: number; tetto_ai: number | null;
  attivo: boolean; gratuito: boolean;
  /** il prodotto Whop mappato su questo piano, se c'è */
  whop_id: string | null; checkout_url: string | null;
  /** account con questo piano: tutti, e quelli agganciati a Whop */
  abbonati: number; via_whop: number;
  /** l'attività del prodotto: eventi totali, ultimi 30 giorni, errori, ultimo evento */
  eventi: number; eventi_30g: number; errori: number; ultimo_evento: string | null;
};

export type Pagamenti = {
  pool: Pool | null;
  ricariche: { id: number; fornitore: string; pagato_eur: number; valore_eur: number; nota: string | null; fatta_il: string }[];
  margine: Margine | null;
  pacchetti: Pacchetto[];
  ordini: { id: number; brand: string; pack_slug: string | null; prezzo_eur: number; valore_eur: number; provider: string; stato: string; creato_il: string }[];
  conti: ContoCrediti[];
  eventi: EventoRiga[];
  prodotti: { whop_id: string; tipo: string; target: string; nota: string | null; checkout_url: string | null }[];
  piani: { slug: string; nome: string }[];
  /** una scheda per piano: prodotto, link, e attività misurata dagli eventi */
  pianiWhop: PianoWhop[];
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
    conti: [], eventi: [], prodotti: [], piani: [], pianiWhop: [], imbuto: [], richieste: [],
    whopConfigurato: false,
  };
  try {
    const supabase = getServerSupabase();
    const [poolRes, ricRes, margRes, packRes, ordRes, accRes, saldoRes, evRes, prodRes, pianiRes, imbRes, richRes, attRes] = await Promise.all([
      supabase.from("v_pool_stato").select("*").limit(1).maybeSingle(),
      supabase.from("pool_ricariche").select("*").order("id", { ascending: false }).limit(40),
      supabase.from("v_crediti_margine").select("*").limit(1).maybeSingle(),
      supabase.from("credit_packs").select("*").order("sort"),
      supabase.from("credit_orders").select("*").order("id", { ascending: false }).limit(60),
      supabase.from("accounts").select("brand, name, crediti_modo, whop_membership_id, plan, status, pagamento_metodo").order("brand"),
      supabase.from("v_credit_saldo").select("*"),
      supabase.from("whop_eventi").select("webhook_id, tipo, esito, errore, brand, ricevuto_il").order("ricevuto_il", { ascending: false }).limit(50),
      supabase.from("whop_prodotti").select("*").order("whop_id"),
      supabase.from("billing_plans").select("slug, nome, prezzo_mese, tetto_ai, attivo, gratuito").order("sort"),
      supabase.from("v_credit_funnel").select("*"),
      supabase.from("crediti_richieste").select("*").eq("stato", "aperta").order("chiesto_il", { ascending: false }),
      // L'attività Whop per prodotto: la vista estrae dal payload quale
      // prodotto ha generato l'evento. 2000 righe coprono mesi; oltre, i
      // totali di una scheda diventano «almeno», non sbagliati.
      supabase.from("v_whop_attivita").select("prodotto, esito, ricevuto_il").order("ricevuto_il", { ascending: false }).limit(2000),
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

    // Le schede per piano: la mappa Whop più l'attività misurata dagli eventi.
    // Nessun contatore scritto: si conta da whop_eventi e da accounts, adesso.
    const prodottiRighe = ((prodRes.data as Pagamenti["prodotti"]) ?? []);
    const pianiRighe = ((pianiRes.data as { slug: string; nome: string; prezzo_mese: number | null; tetto_ai: number | null; attivo: boolean; gratuito: boolean }[]) ?? []);
    const attivita = ((attRes.data as { prodotto: string | null; esito: string | null; ricevuto_il: string }[]) ?? []);
    const accountsRighe = ((accRes.data as Record<string, unknown>[]) ?? []);
    const trentaGiorniFa = Date.now() - 30 * 24 * 3600 * 1000;
    const pianiWhop: PianoWhop[] = pianiRighe.map((p) => {
      const mappa = prodottiRighe.find((m) => m.tipo === "abbonamento" && m.target === p.slug) ?? null;
      const ev = mappa ? attivita.filter((a) => a.prodotto === mappa.whop_id) : [];
      const attivi = accountsRighe.filter((a) => String(a.plan ?? "") === p.slug && String(a.status ?? "") === "active");
      return {
        slug: p.slug, nome: p.nome, prezzo_mese: Number(p.prezzo_mese ?? 0),
        tetto_ai: p.tetto_ai === null ? null : Number(p.tetto_ai),
        attivo: !!p.attivo, gratuito: !!p.gratuito,
        whop_id: mappa?.whop_id ?? null, checkout_url: mappa?.checkout_url ?? null,
        abbonati: attivi.length,
        via_whop: attivi.filter((a) => String(a.pagamento_metodo ?? "") === "whop" || !!a.whop_membership_id).length,
        eventi: ev.length,
        eventi_30g: ev.filter((a) => new Date(a.ricevuto_il).getTime() >= trentaGiorniFa).length,
        errori: ev.filter((a) => a.esito === "errore" || a.esito === "da_abbinare").length,
        ultimo_evento: ev[0]?.ricevuto_il ?? null,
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
      prodotti: prodottiRighe,
      piani: pianiRighe.map((p) => ({ slug: p.slug, nome: p.nome })),
      pianiWhop,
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
