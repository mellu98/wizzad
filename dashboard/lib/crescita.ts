import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { quote, costoPerGiro, prezzoDelPeriodo, canone, type Premio, type Quota } from "@/lib/ruota";
import { rilieviListino, type Rilievo } from "@/lib/piani-coerenza";
import { FUNZIONI_CON_GATE, FUNZIONI_UMANE } from "@/lib/funzioni";

// Il quadro della crescita: abbonamenti, affiliati, ruota.
//
// Tre cose che nel superadmin devono stare nella stessa schermata, perché sono
// la stessa domanda vista da tre lati: quanto entra, chi porta clienti, quanto
// costa il gioco che li porta.
//
// Nessun numero qui è scritto in tabella: il ricavo ricorrente si somma dai
// piani, la probabilità si calcola dai pesi, il costo atteso dalle probabilità.
// Un valore salvato è un valore che smette di essere vero al primo cambio.

/**
 * Il tetto AI del piano, applicato all'account. È la regola «il tetto segue
 * l'abbonamento»: si chiama quando il piano parte o cambia (prova, attivazione
 * da Whop, cambio dalla console). Marca l'origine come 'piano', così un tetto
 * toccato a mano ('manuale') resta una scelta dichiarata e la spia
 * `tetto_fuori_piano` sa quando tacere. Un piano senza tetto non tocca niente:
 * azzerare il budget perché il piano non lo dichiara sarebbe inventare.
 */
export async function applicaTettoDelPiano(brand: string, planSlug: string): Promise<number | null> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("billing_plans")
    .select("tetto_ai").eq("slug", planSlug).maybeSingle();
  const tetto = (data as { tetto_ai: number | null } | null)?.tetto_ai;
  if (tetto == null) return null;
  const { error } = await supabase.from("ai_budget")
    .upsert({ brand, weekly_cap: tetto, origine: "piano", updated_at: new Date().toISOString() }, { onConflict: "brand" });
  if (error) throw error;
  return Number(tetto);
}

export type Piano = {
  slug: string; nome: string; descrizione: string | null;
  prezzo_mese: number; prezzo_anno: number | null; prova_giorni: number;
  /** il tetto di spesa AI SETTIMANALE del piano (dalla 0143: prima era giornaliero) */
  tetto_ai: number | null; max_brand: number; max_utenti: number;
  prezzo_brand_extra: number;
  /** lo sconto aggiuntivo sui pacchetti crediti che porta questo piano (0.10 = 10%) */
  sconto_crediti: number;
  pubblico: boolean; attivo: boolean; sort: number;
  /** ogni quanti giorni riparte il ciclo del rubinetto */
  ciclo_giorni: number;
  /** quanto eroga ogni settimana. Il totale del ciclo e' la somma, non una colonna */
  crediti_settimane: number[];
  funzioni: string[];
  moduli: string[];
  gratuito: boolean;
  max_modelli_organici: number | null;
  max_modelli_ads: number | null;
};

export type Abbonato = {
  brand: string; name: string; plan: string; status: string;
  prova_fino_al: string | null; prova_iniziata_il: string | null;
  rinnovo_il: string | null; pagamento_stato: string; referral_da: string | null;
  /** i campi da cui `statoAbbonamento()` ricava lo stato: non è una colonna */
  disdetta_il: string | null; attivo_fino_al: string | null;
  piano_prossimo: string | null; chiuso_il: string | null; gratuito: boolean;
  listino: number; prezzo: number; scontoAttivo: number | null;
  coupon: number;
  /** quante posizioni brand tiene questo cliente, e quanto costano oltre l'incluso */
  posizioni: number; extra: number;
  /** giorni alla fine della prova: negativo = scaduta */
  giorniProva: number | null;
};

export type Referral = {
  id: number; codice: string; referrer_brand: string;
  invitato_brand: string | null; invitato_email: string | null;
  stato: string; creato_il: string; convertito_il: string | null;
};

export type Premiato = {
  id: number; brand: string; tipo: string; nome: string; descrizione: string | null;
  valore_eur: number; stato: string; creato_il: string; nota: string | null;
};

export type Giro = {
  id: number; brand: string; prize_nome: string; prize_tipo: string;
  probabilita: number | null; creato_il: string; attore: string | null;
};

export type Codice = {
  codice: string; brand: string; attivo: boolean; usi: number; convertiti: number;
  etichetta: string | null; accordo: string | null;
  sconto_invitato_pct: number; sconto_invitato_periodi: number;
  premio_referrer_pct: number; premio_referrer_periodi: number;
  con_giro: boolean; max_usi: number | null; scade_il: string | null;
};

export type Coupon = {
  id: number; brand: string; percentuale: number; periodi: number; motivo: string;
  origine: string; valido_dal: string; scade_il: string | null; usato_il: string | null;
};

export type ValutaRiga = { codice: string; nome: string; tasso: number; attiva: boolean; updated_at: string };

export type Crescita = {
  piani: Piano[];
  /** i rilievi sul listino: un piano sbagliato non fallisce, vende */
  rilievi: Rilievo[];
  abbonati: Abbonato[];
  referral: Referral[];
  codici: Codice[];
  coupons: Coupon[];
  valute: ValutaRiga[];
  premi: Quota[];
  costoGiro: number;
  giri: Giro[];
  daConsegnare: Premiato[];
  ticketLiberi: Record<string, number>;
  mrr: number;
  mrrLordo: number;
  errore?: string;
};

const oggi = () => new Date().toISOString().slice(0, 10);

const giorniA = (data: string | null): number | null => {
  if (!data) return null;
  return Math.round((new Date(data + "T00:00:00Z").getTime() - new Date(oggi() + "T00:00:00Z").getTime()) / 86_400_000);
};

export async function leggiCrescita(): Promise<Crescita> {
  const vuoto: Crescita = {
    piani: [], rilievi: [], abbonati: [], referral: [], codici: [], premi: [], costoGiro: 0,
    giri: [], daConsegnare: [], ticketLiberi: {}, mrr: 0, mrrLordo: 0,
    coupons: [], valute: [],
  };
  try {
    const supabase = getServerSupabase();
    const [pianiRes, accRes, coupRes, refRes, codRes, prizeRes, spinRes, premRes, tickRes, coupTuttiRes, valRes] = await Promise.all([
      supabase.from("billing_plans").select("*").order("sort"),
      supabase.from("accounts").select("brand, name, plan, status, prova_fino_al, prova_iniziata_il, rinnovo_il, pagamento_stato, referral_da, monthly_price, owner_brand, disdetta_il, attivo_fino_al, piano_prossimo, chiuso_il").order("brand"),
      supabase.from("billing_coupons").select("*").is("usato_il", null).order("valido_dal"),
      supabase.from("referrals").select("*").order("id", { ascending: false }).limit(200),
      supabase.from("referral_codes").select("*").order("creato_il", { ascending: false }),
      supabase.from("wheel_prizes").select("*").order("sort"),
      supabase.from("wheel_spins").select("id, brand, prize_nome, prize_tipo, probabilita, creato_il, attore").order("id", { ascending: false }).limit(60),
      supabase.from("premi_assegnati").select("*").order("id", { ascending: false }).limit(120),
      supabase.from("wheel_tickets").select("brand").is("usato_il", null),
      supabase.from("billing_coupons").select("*").order("id", { ascending: false }).limit(80),
      supabase.from("billing_valute").select("*").order("sort"),
    ]);

    const piani = ((pianiRes.data as Record<string, unknown>[]) ?? []).map((p) => ({
      slug: String(p.slug), nome: String(p.nome), descrizione: (p.descrizione as string) ?? null,
      prezzo_mese: Number(p.prezzo_mese), prezzo_anno: p.prezzo_anno === null ? null : Number(p.prezzo_anno),
      prova_giorni: Number(p.prova_giorni), tetto_ai: p.tetto_ai === null ? null : Number(p.tetto_ai),
      max_brand: Number(p.max_brand), max_utenti: Number(p.max_utenti),
      prezzo_brand_extra: Number(p.prezzo_brand_extra ?? 5.9),
      sconto_crediti: Number(p.sconto_crediti ?? 0),
      pubblico: !!p.pubblico, attivo: !!p.attivo, sort: Number(p.sort),
      ciclo_giorni: Number(p.ciclo_giorni ?? 28),
      crediti_settimane: ((p.crediti_settimane as unknown[]) ?? []).map(Number),
      funzioni: ((p.funzioni as string[]) ?? []),
      moduli: ((p.moduli as string[]) ?? []),
      gratuito: !!p.gratuito,
      max_modelli_organici: p.max_modelli_organici === null || p.max_modelli_organici === undefined ? null : Number(p.max_modelli_organici),
      max_modelli_ads: p.max_modelli_ads === null || p.max_modelli_ads === undefined ? null : Number(p.max_modelli_ads),
    }));
    const pianoDi = Object.fromEntries(piani.map((p) => [p.slug, p]));

    // I coupon in coda per brand: il primo della fila è quello che sconta il
    // prossimo rinnovo. Gli altri aspettano il loro turno.
    const coupon = ((coupRes.data as { brand: string; percentuale: number; valido_dal: string; scade_il: string | null }[]) ?? [])
      .filter((c) => c.valido_dal <= oggi() && (!c.scade_il || c.scade_il >= oggi()));
    const codaDi: Record<string, { percentuale: number }[]> = {};
    for (const c of coupon) (codaDi[c.brand] ??= []).push({ percentuale: c.percentuale });
    for (const b of Object.keys(codaDi)) codaDi[b].sort((a, z) => z.percentuale - a.percentuale);

    // Le posizioni di ciascun proprietario. Una posizione non e' un abbonato:
    // non ha un piano suo, e contarla come tale raddoppierebbe il ricorrente.
    const tutti = ((accRes.data as Record<string, unknown>[]) ?? []);
    const posizioniDi: Record<string, number> = {};
    for (const a of tutti) {
      const owner = String(a.owner_brand ?? a.brand);
      posizioniDi[owner] = (posizioniDi[owner] ?? 0) + 1;
    }

    const abbonati: Abbonato[] = tutti.filter((a) => !a.owner_brand).map((a) => {
      const brand = String(a.brand);
      // Il listino viene dal PIANO, non dalla riga dell'account: un prezzo
      // scritto due volte diverge alla prima modifica. Le posizioni oltre
      // quelle incluse si sommano al canone, non lo moltiplicano.
      const p = pianoDi[String(a.plan)];
      const posizioni = posizioniDi[brand] ?? 1;
      const c = p ? canone(p, posizioni) : { base: Number(a.monthly_price ?? 0), extra: 0, oltre: 0, totale: Number(a.monthly_price ?? 0) };
      const coda = codaDi[brand] ?? [];
      const { prezzo, applicato } = prezzoDelPeriodo(c.totale, coda);
      return {
        brand, name: String(a.name), plan: String(a.plan), status: String(a.status),
        prova_fino_al: (a.prova_fino_al as string) ?? null,
        prova_iniziata_il: (a.prova_iniziata_il as string) ?? null,
        rinnovo_il: (a.rinnovo_il as string) ?? null,
        pagamento_stato: String(a.pagamento_stato ?? "nessuno"),
        referral_da: (a.referral_da as string) ?? null,
        disdetta_il: (a.disdetta_il as string) ?? null,
        attivo_fino_al: (a.attivo_fino_al as string) ?? null,
        piano_prossimo: (a.piano_prossimo as string) ?? null,
        chiuso_il: (a.chiuso_il as string) ?? null,
        // Gratuito è una proprietà del PIANO, non dell'account: un piano senza
        // prezzo non ha niente da pagare e quindi niente da disdire.
        gratuito: !p || p.prezzo_mese === 0,
        listino: c.totale, prezzo, scontoAttivo: applicato, coupon: coda.length,
        posizioni, extra: c.extra,
        giorniProva: giorniA((a.prova_fino_al as string) ?? null),
      };
    });

    // Il ricorrente vero è quello che si incassa: un account in prova o sospeso
    // non è ricavo, è speranza.
    const pagante = (a: Abbonato) =>
      a.status === "active" && (a.giorniProva === null || a.giorniProva < 0);
    const mrr = abbonati.filter(pagante).reduce((s, a) => s + a.prezzo, 0);
    const mrrLordo = abbonati.filter(pagante).reduce((s, a) => s + a.listino, 0);

    const premiRighe = ((prizeRes.data as Record<string, unknown>[]) ?? []).map((p): Premio & { descrizione: string | null; colore: string | null; sconto_pct: number | null; sort: number } => ({
      id: Number(p.id), nome: String(p.nome), tipo: String(p.tipo),
      valore_eur: Number(p.valore_eur), peso: Number(p.peso),
      stock: p.stock === null ? null : Number(p.stock), attivo: !!p.attivo,
      descrizione: (p.descrizione as string) ?? null, colore: (p.colore as string) ?? null,
      sconto_pct: p.sconto_pct === null ? null : Number(p.sconto_pct), sort: Number(p.sort),
    }));

    const referral = ((refRes.data as Referral[]) ?? []);
    const usiDi: Record<string, number> = {};
    for (const r of referral) usiDi[r.codice] = (usiDi[r.codice] ?? 0) + 1;

    const ticketLiberi: Record<string, number> = {};
    for (const t of (((tickRes.data as { brand: string }[]) ?? []))) {
      ticketLiberi[t.brand] = (ticketLiberi[t.brand] ?? 0) + 1;
    }

    return {
      piani, rilievi: rilieviListino(piani, FUNZIONI_CON_GATE, FUNZIONI_UMANE), abbonati, referral,
      codici: ((codRes.data as Record<string, unknown>[]) ?? []).map((c) => ({
        codice: String(c.codice), brand: String(c.brand), attivo: !!c.attivo,
        usi: usiDi[String(c.codice)] ?? 0,
        convertiti: referral.filter((r) => r.codice === c.codice && r.stato === "convertito").length,
        etichetta: (c.etichetta as string) ?? null, accordo: (c.accordo as string) ?? null,
        sconto_invitato_pct: Number(c.sconto_invitato_pct ?? 0),
        sconto_invitato_periodi: Number(c.sconto_invitato_periodi ?? 1),
        premio_referrer_pct: Number(c.premio_referrer_pct ?? 50),
        premio_referrer_periodi: Number(c.premio_referrer_periodi ?? 1),
        con_giro: c.con_giro !== false,
        max_usi: c.max_usi === null || c.max_usi === undefined ? null : Number(c.max_usi),
        scade_il: (c.scade_il as string) ?? null,
      })),
      coupons: ((coupTuttiRes.data as Coupon[]) ?? []),
      valute: ((valRes.data as Record<string, unknown>[]) ?? []).map((v) => ({
        codice: String(v.codice), nome: String(v.nome), tasso: Number(v.tasso),
        attiva: !!v.attiva, updated_at: String(v.updated_at),
      })),
      premi: quote(premiRighe) as Quota[],
      costoGiro: costoPerGiro(premiRighe),
      giri: ((spinRes.data as Giro[]) ?? []),
      daConsegnare: ((premRes.data as Premiato[]) ?? []),
      ticketLiberi, mrr, mrrLordo,
    };
  } catch (e) {
    return { ...vuoto, errore: (e as Error).message };
  }
}
