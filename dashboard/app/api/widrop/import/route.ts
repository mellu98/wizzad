import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 60;


// POST { text } — importer del file/export WiDrop: per ogni riga estrae
// numero ordine WiDrop + telefono/nome, aggancia l'ordine Shopify
// corrispondente (telefono prima, nome poi), aggiorna widrop_order_map e
// ri-processa gli stati dagli eventi già ricevuti. Idempotente.

function normPhone(v: string): string | null {
  let d = v.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("0039") && d.length - 4 >= 9) d = d.slice(4);
  else if (d.startsWith("39") && d.length - 2 >= 9) d = d.slice(2);
  return d.length >= 8 && d.length <= 11 ? d : null;
}
const last9 = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "").slice(-9);

const STOP = new Set(["bar", "osteria", "store", "market", "srl", "new"]);
function nameTokens(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z]+/)
    .filter((t) => t.length > 2 && !STOP.has(t));
}

function mapStatus(raw: string): string | null {
  if (/CONSEGNAT|DELIVERED|CLOSED|EVASO/i.test(raw)) return "delivered";
  if (/RIENTR|RESO|RETURN/i.test(raw)) return "returned";
  if (/NO_SHOW|GIACENZ/i.test(raw)) return "giacenza";
  if (/CANCEL|ANNULLAT|RIFIUT/i.test(raw)) return "cancelled";
  if (/PARTITA|SPEDIT|SPEDIZ|BRT|TRASMESS|SHIP|TRANSIT|FILIALE|LAVORAZIONE|IN CONSEGNA|AVVISO|ASSENTE/i.test(raw)) return "shipped";
  if (/NEW|NUOVO/i.test(raw)) return "pending";
  return null;
}
const RANK: Record<string, number> = { pending: 0, shipped: 1, giacenza: 2, delivered: 3, returned: 3, cancelled: 3 };
const FINAL = new Set(["delivered", "returned", "cancelled"]);

type OrderRow = {
  id: number;
  shopify_id: string;
  customer_name: string | null;
  customer_phone: string | null;
  cod_status: string | null;
  created_at: string;
};

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { text?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  const text = (body.text ?? "").trim();
  if (!text) return NextResponse.json({ ok: false, error: "Nessun contenuto da importare" }, { status: 400 });
  if (text.length > 500_000)
    return NextResponse.json({ ok: false, error: "File troppo grande (max 500KB)" }, { status: 400 });

  const supabase = getServerSupabase();
  const [ordersRes, mapRes] = await Promise.all([
    supabase
      .from("orders")
      .select("id, shopify_id, customer_name, customer_phone, cod_status, created_at")
      .eq("brand", BRAND),
    supabase.from("widrop_order_map").select("widrop_id, shopify_id").eq("brand", BRAND),
  ]);
  if (ordersRes.error)
    return NextResponse.json({ ok: false, error: ordersRes.error.message }, { status: 500 });
  const orders = (ordersRes.data as OrderRow[]) ?? [];
  const mapRows = (mapRes.data as { widrop_id: string; shopify_id: string }[]) ?? [];
  const inMap = new Set(mapRows.map((m) => m.widrop_id));
  const usedShopify = new Set(mapRows.map((m) => m.shopify_id));

  const ordersTok = orders.map((o) => ({ ...o, tok: nameTokens(o.customer_name ?? "") }));

  // ---- parse righe ----
  const lines = text.split(/\r?\n/);
  let righe = 0;
  let giaMappati = 0;
  let mappatiTelefono = 0;
  let mappatiNome = 0;
  const ambigui: { widrop_id: string; motivo: string }[] = [];
  const senzaMatch: string[] = [];
  const inserts: { widrop_id: string; shopify_id: string; matched_by: string }[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const idm = line.match(/\b(5\d{4,5})\b/);
    if (!idm) continue;
    const widropId = idm[1];
    if (seen.has(widropId)) continue;
    seen.add(widropId);
    righe++;
    if (inMap.has(widropId)) {
      giaMappati++;
      continue;
    }

    // telefono: primo numero lungo che non sia l'id stesso
    let phone: string | null = null;
    for (const pm of line.matchAll(/(\+?\d[\d .\-]{7,}\d)/g)) {
      const cand = normPhone(pm[1]);
      if (cand && cand !== widropId) {
        phone = cand;
        break;
      }
    }
    // nome: riga senza numeri/simboli
    const nameStr = line.replace(/[\d\t;,|"'.\-+()\/]+/g, " ").replace(/\s+/g, " ").trim();
    const nameOk = nameStr.split(" ").filter((w) => w.length >= 2).length >= 2;

    let matchId: string | null = null;
    let by: string | null = null;

    if (phone) {
      const t9 = last9(phone);
      const cands = ordersTok.filter((o) => !usedShopify.has(o.shopify_id) && last9(o.customer_phone) === t9);
      if (cands.length === 1) {
        matchId = cands[0].shopify_id;
        by = "phone-file";
      } else if (cands.length > 1) {
        ambigui.push({ widrop_id: widropId, motivo: "telefono ambiguo" });
        continue;
      }
    }
    if (!matchId && nameOk) {
      const target = new Set(nameTokens(nameStr));
      const cands = ordersTok.filter(
        (o) => !usedShopify.has(o.shopify_id) && o.tok.filter((t) => target.has(t)).length >= 2
      );
      if (cands.length === 1) {
        matchId = cands[0].shopify_id;
        by = "name-file";
      } else if (cands.length > 1) {
        ambigui.push({ widrop_id: widropId, motivo: "nome ambiguo" });
        continue;
      }
    }

    if (matchId && by) {
      inserts.push({ widrop_id: widropId, shopify_id: matchId, matched_by: by });
      usedShopify.add(matchId);
      if (by === "phone-file") mappatiTelefono++;
      else mappatiNome++;
    } else {
      senzaMatch.push(widropId);
    }
  }

  if (inserts.length) {
    const { error } = await supabase
      .from("widrop_order_map")
      .upsert(
        inserts.map((i) => ({ ...i, brand: BRAND })),
        { onConflict: "widrop_id" }
      );
    if (error) return NextResponse.json({ ok: false, error: `Salvataggio mappa: ${error.message}` }, { status: 500 });
  }

  // ---- ri-processa gli stati dagli eventi già ricevuti ----
  let statiAggiornati = 0;
  if (inserts.length) {
    const newIds = inserts.map((i) => i.widrop_id);
    const { data: evs } = await supabase
      .from("widrop_events")
      .select("order_ref, raw_status, received_at")
      .eq("brand", BRAND)
      .in("order_ref", newIds)
      .not("raw_status", "is", null);

    // per widrop_id scegli lo stato a rank più alto (a parità il più recente)
    const best = new Map<string, { st: string; rank: number; at: string }>();
    for (const e of (evs as { order_ref: string; raw_status: string; received_at: string }[]) ?? []) {
      const st = mapStatus(e.raw_status);
      if (!st) continue;
      const r = RANK[st];
      const cur = best.get(e.order_ref);
      if (!cur || r > cur.rank || (r === cur.rank && e.received_at > cur.at)) {
        best.set(e.order_ref, { st, rank: r, at: e.received_at });
      }
    }

    const byShopify = new Map(inserts.map((i) => [i.widrop_id, i.shopify_id]));
    const orderByShopify = new Map(orders.map((o) => [o.shopify_id, o]));
    const now = new Date().toISOString();
    for (const [wid, b] of best) {
      const sid = byShopify.get(wid);
      const ord = sid ? orderByShopify.get(sid) : undefined;
      if (!ord) continue;
      const curRank = RANK[ord.cod_status ?? "pending"] ?? 0;
      if (b.rank > curRank || FINAL.has(b.st)) {
        if (ord.cod_status === b.st) continue;
        const { error } = await supabase
          .from("orders")
          .update({ cod_status: b.st, cod_status_at: now, updated_at: now })
          .eq("id", ord.id);
        if (!error) statiAggiornati++;
      }
    }
  }

  return NextResponse.json({
    ok: true,
    report: { righe, giaMappati, mappatiTelefono, mappatiNome, ambigui, senzaMatch, statiAggiornati },
  });
}
