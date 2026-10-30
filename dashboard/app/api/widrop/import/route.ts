import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { rigiocaStoria } from "@/lib/widrop-stati";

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
      .not("raw_status", "is", null)
      .order("received_at", { ascending: true })
      .order("id", { ascending: true });

    // la storia di ogni pacco, in ordine di arrivo: si rigioca con le stesse
    // regole del webhook, così l'import e il webhook non danno due stati
    // diversi allo stesso ordine
    const storie = new Map<string, { raw: string | null; at: string }[]>();
    for (const e of (evs as { order_ref: string; raw_status: string; received_at: string }[]) ?? []) {
      const s = storie.get(e.order_ref) ?? [];
      s.push({ raw: e.raw_status, at: e.received_at });
      storie.set(e.order_ref, s);
    }

    const byShopify = new Map(inserts.map((i) => [i.widrop_id, i.shopify_id]));
    const orderByShopify = new Map(orders.map((o) => [o.shopify_id, o]));
    const now = new Date().toISOString();
    for (const [wid, storia] of storie) {
      const sid = byShopify.get(wid);
      const ord = sid ? orderByShopify.get(sid) : undefined;
      if (!ord) continue;
      const esito = rigiocaStoria(ord.cod_status, storia);
      if (!esito) continue;
      const { error } = await supabase
        .from("orders")
        // la data è la prima volta che WiDrop ha detto quello stato, non l'import
        .update({ cod_status: esito.stato, cod_status_at: esito.dal, updated_at: now })
        .eq("id", ord.id);
      if (!error) statiAggiornati++;
    }
  }

  return NextResponse.json({
    ok: true,
    report: { righe, giaMappati, mappatiTelefono, mappatiNome, ambigui, senzaMatch, statiAggiornati },
  });
}
