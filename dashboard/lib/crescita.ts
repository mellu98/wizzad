import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { quote, costoPerGiro, prezzoDelPeriodo, type Premio, type Quota } from "@/lib/ruota";

// Il quadro della crescita: abbonamenti, affiliati, ruota.
//
// Tre cose che nel superadmin devono stare nella stessa schermata, perché sono
// la stessa domanda vista da tre lati: quanto entra, chi porta clienti, quanto
// costa il gioco che li porta.
//
// Nessun numero qui è scritto in tabella: il ricavo ricorrente si somma dai
// piani, la probabilità si calcola dai pesi, il costo atteso dalle probabilità.
// Un valore salvato è un valore che smette di essere vero al primo cambio.

export type Piano = {
  slug: string; nome: string; descrizione: string | null;
  prezzo_mese: number; prezzo_anno: number | null; prova_giorni: number;
  tetto_ai: number | null; max_brand: number; max_utenti: number;
  pubblico: boolean; attivo: boolean; sort: number;
};

export type Abbonato = {
  brand: string; name: string; plan: string; status: string;
  prova_fino_al: string | null; prova_iniziata_il: string | null;
  rinnovo_il: string | null; pagamento_stato: string; referral_da: string | null;
  listino: number; prezzo: number; scontoAttivo: number | null;
  coupon: number;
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

export type Crescita = {
  piani: Piano[];
  abbonati: Abbonato[];
  referral: Referral[];
  codici: { codice: string; brand: string; attivo: boolean; usi: number }[];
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
    piani: [], abbonati: [], referral: [], codici: [], premi: [], costoGiro: 0,
    giri: [], daConsegnare: [], ticketLiberi: {}, mrr: 0, mrrLordo: 0,
  };
  try {
    const supabase = getServerSupabase();
    const [pianiRes, accRes, coupRes, refRes, codRes, prizeRes, spinRes, premRes, tickRes] = await Promise.all([
      supabase.from("billing_plans").select("*").order("sort"),
      supabase.from("accounts").select("brand, name, plan, status, prova_fino_al, prova_iniziata_il, rinnovo_il, pagamento_stato, referral_da, monthly_price").order("brand"),
      supabase.from("billing_coupons").select("*").is("usato_il", null).order("valido_dal"),
      supabase.from("referrals").select("*").order("id", { ascending: false }).limit(200),
      supabase.from("referral_codes").select("*").order("creato_il", { ascending: false }),
      supabase.from("wheel_prizes").select("*").order("sort"),
      supabase.from("wheel_spins").select("id, brand, prize_nome, prize_tipo, probabilita, creato_il, attore").order("id", { ascending: false }).limit(60),
      supabase.from("premi_assegnati").select("*").order("id", { ascending: false }).limit(120),
      supabase.from("wheel_tickets").select("brand").is("usato_il", null),
    ]);

    const piani = ((pianiRes.data as Record<string, unknown>[]) ?? []).map((p) => ({
      slug: String(p.slug), nome: String(p.nome), descrizione: (p.descrizione as string) ?? null,
      prezzo_mese: Number(p.prezzo_mese), prezzo_anno: p.prezzo_anno === null ? null : Number(p.prezzo_anno),
      prova_giorni: Number(p.prova_giorni), tetto_ai: p.tetto_ai === null ? null : Number(p.tetto_ai),
      max_brand: Number(p.max_brand), max_utenti: Number(p.max_utenti),
      pubblico: !!p.pubblico, attivo: !!p.attivo, sort: Number(p.sort),
    }));
    const listinoDi = Object.fromEntries(piani.map((p) => [p.slug, p.prezzo_mese]));

    // I coupon in coda per brand: il primo della fila è quello che sconta il
    // prossimo rinnovo. Gli altri aspettano il loro turno.
    const coupon = ((coupRes.data as { brand: string; percentuale: number; valido_dal: string; scade_il: string | null }[]) ?? [])
      .filter((c) => c.valido_dal <= oggi() && (!c.scade_il || c.scade_il >= oggi()));
    const codaDi: Record<string, { percentuale: number }[]> = {};
    for (const c of coupon) (codaDi[c.brand] ??= []).push({ percentuale: c.percentuale });
    for (const b of Object.keys(codaDi)) codaDi[b].sort((a, z) => z.percentuale - a.percentuale);

    const abbonati: Abbonato[] = ((accRes.data as Record<string, unknown>[]) ?? []).map((a) => {
      const brand = String(a.brand);
      // Il listino viene dal PIANO, non dalla riga dell'account: un prezzo
      // scritto due volte diverge alla prima modifica.
      const listino = listinoDi[String(a.plan)] ?? Number(a.monthly_price ?? 0);
      const coda = codaDi[brand] ?? [];
      const { prezzo, applicato } = prezzoDelPeriodo(listino, coda);
      return {
        brand, name: String(a.name), plan: String(a.plan), status: String(a.status),
        prova_fino_al: (a.prova_fino_al as string) ?? null,
        prova_iniziata_il: (a.prova_iniziata_il as string) ?? null,
        rinnovo_il: (a.rinnovo_il as string) ?? null,
        pagamento_stato: String(a.pagamento_stato ?? "nessuno"),
        referral_da: (a.referral_da as string) ?? null,
        listino, prezzo, scontoAttivo: applicato, coupon: coda.length,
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
      piani, abbonati, referral,
      codici: ((codRes.data as { codice: string; brand: string; attivo: boolean }[]) ?? [])
        .map((c) => ({ ...c, usi: usiDi[c.codice] ?? 0 })),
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

/** Quello che vede il cliente: il suo link, i suoi inviti, i suoi giri. */
export async function leggiInvito(brand: string) {
  const supabase = getServerSupabase();
  const [codRes, refRes, tickRes, premRes, spinRes, prizeRes] = await Promise.all([
    supabase.from("referral_codes").select("codice, attivo").eq("brand", brand).eq("attivo", true).limit(1).maybeSingle(),
    supabase.from("referrals").select("id, invitato_email, invitato_brand, stato, creato_il, convertito_il").eq("referrer_brand", brand).order("id", { ascending: false }).limit(50),
    supabase.from("wheel_tickets").select("id, motivo, creato_il").eq("brand", brand).is("usato_il", null),
    supabase.from("premi_assegnati").select("id, tipo, nome, descrizione, stato, creato_il").eq("brand", brand).order("id", { ascending: false }).limit(30),
    supabase.from("wheel_spins").select("id, prize_nome, prize_tipo, creato_il").eq("brand", brand).order("id", { ascending: false }).limit(10),
    // Al cliente si mostrano i premi e le loro probabilità reali: una ruota che
    // non dichiara le probabilità è un gioco, non una promozione.
    supabase.from("wheel_prizes").select("id, nome, descrizione, tipo, valore_eur, peso, stock, attivo, colore").order("sort"),
  ]);

  const premi = ((prizeRes.data as Record<string, unknown>[]) ?? []).map((p) => ({
    id: Number(p.id), nome: String(p.nome), tipo: String(p.tipo),
    valore_eur: Number(p.valore_eur), peso: Number(p.peso),
    stock: p.stock === null ? null : Number(p.stock), attivo: !!p.attivo,
    descrizione: (p.descrizione as string) ?? null, colore: (p.colore as string) ?? null,
  }));

  return {
    codice: (codRes.data as { codice: string } | null)?.codice ?? null,
    inviti: ((refRes.data as Record<string, unknown>[]) ?? []),
    ticket: ((tickRes.data as { id: number; motivo: string }[]) ?? []).length,
    premi: quote(premi).map((q, i) => ({ ...q, colore: premi[i].colore, descrizione: premi[i].descrizione })),
    miei: ((premRes.data as Record<string, unknown>[]) ?? []),
    giri: ((spinRes.data as Record<string, unknown>[]) ?? []),
  };
}
