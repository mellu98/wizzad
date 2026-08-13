import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { phoneHash } from "./capi";
import { brandAttivo } from "@/lib/brand";

// Attribuzione last-click: ogni ordine reale viene legato alla sessione da cui
// è nato, e quindi alla campagna che l'ha pagato.
//
// L'ordine dei tentativi va dal più forte al più debole, e il metodo usato
// resta scritto sulla riga. Un ordine agganciato "perché c'era un checkout
// vicino" non deve poter passare per una certezza.

const FINESTRA_ORE = 24 * 7; // finestra di attribuzione: 7 giorni

type OrderRow = {
  id: number;
  order_number: string | null;
  shopify_id: string | null;
  created_at: string;
  gross_total: number | null;
  customer_phone: string | null;
};

type SessionRow = {
  session_id: string;
  visitor_id: string;
  source: string;
  campaign_id: string | null;
  adset_id: string | null;
  ad_id: string | null;
  utm_source: string | null;
  utm_campaign: string | null;
  fbclid: string | null;
  ttclid: string | null;
  gclid: string | null;
  last_event_at: string;
  started_at: string;
};

export type AttributeResult = {
  ok: boolean;
  error?: string;
  esaminati: number;
  attribuiti: number;
  non_attribuiti: number;
  per_metodo: Record<string, number>;
};

function clickId(s: SessionRow): string | null {
  return s.fbclid ?? s.ttclid ?? s.gclid ?? null;
}

function rowFor(BRAND: string, order: OrderRow, ref: string, session: SessionRow | null, matched_by: string) {
  return {
    brand: BRAND,
    order_ref: ref,
    order_id: order.id,
    order_created_at: order.created_at,
    revenue: Number(order.gross_total ?? 0),
    session_id: session?.session_id ?? null,
    visitor_id: session?.visitor_id ?? null,
    source: session?.source ?? "direct",
    campaign_id: session?.campaign_id ?? null,
    adset_id: session?.adset_id ?? null,
    ad_id: session?.ad_id ?? null,
    utm_source: session?.utm_source ?? null,
    utm_campaign: session?.utm_campaign ?? null,
    click_id: session ? clickId(session) : null,
    model: "last_click",
    matched_by,
    attributed_at: new Date().toISOString(),
  };
}

/**
 * Rigira l'attribuzione sugli ordini del periodo. È idempotente: la chiave
 * naturale è (brand, order_ref), quindi rilanciarlo aggiorna invece di
 * duplicare. Serve sia dopo ogni sync ordini sia a mano dalla dashboard.
 */
export async function runAttribution(opts?: { from?: string; to?: string; limit?: number }): Promise<AttributeResult> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const per_metodo: Record<string, number> = {};
  const bump = (k: string) => { per_metodo[k] = (per_metodo[k] ?? 0) + 1; };

  const to = opts?.to ?? new Date().toISOString();
  const from = opts?.from ?? new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();

  const ordersRes = await supabase
    .from("orders")
    .select("id, order_number, shopify_id, created_at, gross_total, customer_phone")
    .eq("brand", BRAND)
    .gte("created_at", from)
    .lte("created_at", to)
    .order("created_at", { ascending: false })
    .limit(opts?.limit ?? 500);
  if (ordersRes.error) return { ok: false, error: ordersRes.error.message, esaminati: 0, attribuiti: 0, non_attribuiti: 0, per_metodo };

  const orders = (ordersRes.data as OrderRow[]) ?? [];
  if (orders.length === 0) return { ok: true, esaminati: 0, attribuiti: 0, non_attribuiti: 0, per_metodo };

  const refs = orders.map((o) => o.order_number ?? o.shopify_id ?? String(o.id));

  // Eventi purchase che dichiarano un id ordine: è il match più forte,
  // perché il negozio ci ha detto esattamente quale ordine è.
  const purchaseRes = await supabase
    .from("trackem_events")
    .select("order_ref, session_id, occurred_at")
    .eq("brand", BRAND)
    .eq("event_name", "purchase")
    .in("order_ref", refs);
  const purchases = new Map<string, string>();
  for (const p of ((purchaseRes.data as { order_ref: string; session_id: string }[]) ?? [])) {
    if (p.order_ref && !purchases.has(p.order_ref)) purchases.set(p.order_ref, p.session_id);
  }

  // Sessioni della finestra, una volta sola: il resto è lavoro in memoria.
  const windowStart = new Date(new Date(from).getTime() - FINESTRA_ORE * 3600 * 1000).toISOString();
  const sessRes = await supabase
    .from("trackem_sessions")
    .select("session_id, visitor_id, source, campaign_id, adset_id, ad_id, utm_source, utm_campaign, fbclid, ttclid, gclid, last_event_at, started_at")
    .eq("brand", BRAND)
    .gte("last_event_at", windowStart)
    .order("last_event_at", { ascending: false })
    .limit(20000);
  if (sessRes.error) return { ok: false, error: sessRes.error.message, esaminati: 0, attribuiti: 0, non_attribuiti: 0, per_metodo };
  const sessions = (sessRes.data as SessionRow[]) ?? [];
  const byId = new Map(sessions.map((s) => [s.session_id, s]));

  // Sessioni che sono arrivate al checkout: l'indizio più utile quando manca
  // l'id ordine (tipico del COD, dove la thank-you page non sempre parte).
  const checkoutRes = await supabase
    .from("trackem_events")
    .select("session_id, occurred_at")
    .eq("brand", BRAND)
    .in("event_name", ["initiate_checkout", "purchase"])
    .gte("occurred_at", windowStart)
    .order("occurred_at", { ascending: false })
    .limit(20000);
  const checkouts = ((checkoutRes.data as { session_id: string; occurred_at: string }[]) ?? [])
    .map((c) => ({ ...c, t: new Date(c.occurred_at).getTime() }));

  // Eventi con l'impronta del telefono: l'appiglio degli ordini COD. Il
  // telefono c'è sempre sull'ordine COD; la thank-you page no.
  const phoneRes = await supabase
    .from("trackem_events")
    .select("phone_hash, session_id, occurred_at")
    .eq("brand", BRAND)
    .not("phone_hash", "is", null)
    .gte("occurred_at", windowStart)
    .order("occurred_at", { ascending: false })
    .limit(20000);
  const perTelefono = new Map<string, { session_id: string; t: number }[]>();
  for (const e of ((phoneRes.data as { phone_hash: string; session_id: string; occurred_at: string }[]) ?? [])) {
    const lista = perTelefono.get(e.phone_hash) ?? [];
    lista.push({ session_id: e.session_id, t: new Date(e.occurred_at).getTime() });
    perTelefono.set(e.phone_hash, lista);
  }

  const rows: ReturnType<typeof rowFor>[] = [];
  // Una sessione non può pagare due ordini diversi: senza questo, un solo
  // checkout finirebbe per attribuire mezza giornata di vendite.
  const usate = new Set<string>();

  for (let i = 0; i < orders.length; i += 1) {
    const order = orders[i];
    const ref = refs[i];
    const orderTime = new Date(order.created_at).getTime();

    // 1) l'evento purchase porta l'id ordine
    const direct = purchases.get(ref);
    const directSession = direct ? byId.get(direct) ?? null : null;
    if (directSession) {
      usate.add(directSession.session_id);
      rows.push(rowFor(BRAND, order, ref, directSession, clickId(directSession) ? "click_id" : "order_ref"));
      bump(clickId(directSession) ? "click_id" : "order_ref");
      continue;
    }

    // 1.5) lo stesso telefono dell'ordine ha lasciato un evento: è una
    //      prova quasi quanto l'order_ref — il numero è UNICO del cliente,
    //      non un "checkout lì vicino". È l'aggancio naturale del COD.
    const impronta = phoneHash(order.customer_phone);
    if (impronta) {
      const candidati = perTelefono.get(impronta) ?? [];
      const suo = candidati.find((c) =>
        !usate.has(c.session_id) &&
        c.t <= orderTime + 15 * 60_000 &&
        orderTime - c.t <= FINESTRA_ORE * 3600 * 1000);
      const suaSessione = suo ? byId.get(suo.session_id) ?? null : null;
      if (suaSessione) {
        usate.add(suaSessione.session_id);
        rows.push(rowFor(BRAND, order, ref, suaSessione, "phone"));
        bump("phone");
        continue;
      }
    }

    // 2) un checkout nella finestra prima dell'ordine, il più recente
    const near = checkouts.find((c) =>
      !usate.has(c.session_id) &&
      c.t <= orderTime + 15 * 60_000 &&
      orderTime - c.t <= FINESTRA_ORE * 3600 * 1000);
    const nearSession = near ? byId.get(near.session_id) ?? null : null;
    if (nearSession) {
      usate.add(nearSession.session_id);
      rows.push(rowFor(BRAND, order, ref, nearSession, clickId(nearSession) ? "click_id" : "checkout_window"));
      bump(clickId(nearSession) ? "click_id" : "checkout_window");
      continue;
    }

    // 3) niente da agganciare: resta scritto che è non attribuito, con
    //    revenue reale. Serve a calcolare l'accuratezza onestamente.
    rows.push(rowFor(BRAND, order, ref, null, "none"));
    bump("none");
  }

  const up = await supabase.from("trackem_attribution")
    .upsert(rows, { onConflict: "brand,order_ref" });
  if (up.error) return { ok: false, error: up.error.message, esaminati: orders.length, attribuiti: 0, non_attribuiti: 0, per_metodo };

  // Rilettura di verifica: senza questa non si può dire che è fatto.
  const check = await supabase.from("trackem_attribution")
    .select("matched_by", { count: "exact", head: false })
    .eq("brand", BRAND).in("order_ref", refs);
  const back = (check.data as { matched_by: string }[]) ?? [];
  const attribuiti = back.filter((r) => r.matched_by !== "none").length;

  return {
    ok: true,
    esaminati: orders.length,
    attribuiti,
    non_attribuiti: back.length - attribuiti,
    per_metodo,
  };
}
