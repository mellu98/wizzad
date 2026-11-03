// Edge Function: webhook WiDrop. WiDrop identifica gli ordini col PROPRIO id
// interno (data.id); lo risolviamo in shopify_id via widrop_order_map.
// Sicurezza: ?token=<API_KEY> verificato contro integration_settings.
//
// v6: la traduzione degli stati viene da dashboard/lib/widrop-stati.ts (CLOSED
// è «confermato», non «consegnato»; RITIRATA è il ritiro del corriere), e uno
// stato ripetuto non riscrive l'ordine. Misurato sugli eventi veri: WiDrop
// manda SOLO id e status — gli aff_sub arrivano sempre vuoti, quindi
// l'auto-match qui sotto per telefono e nome non scatta mai. Resta perché non
// costa niente e scatterebbe il giorno in cui quei campi arrivassero pieni.
//
// v5: se il widrop_id non è ancora in mappa proviamo l'auto-match prima di
// arrenderci — 1° per telefono cliente (se il payload lo contiene), 2° per
// nome cliente. Se troviamo un candidato UNICO scriviamo la mappa al volo
// (matched_by 'phone-auto' | 'name-auto') e proseguiamo col flusso normale.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

// Il brand NON e' una costante: lo dice il token della richiesta (vedi il handler).

// vocabolario stati WiDrop -> cod_status. Il blocco fra i marcatori è copiato
// parola per parola da dashboard/lib/widrop-stati.ts (le regole e il perché
// stanno lì); scripts/prova-widrop-stati.ts controlla che le due copie siano
// identiche. Si cambia lì, poi si ricopia qui.

// <stati-widrop>
export type StatoCod = "pending" | "shipped" | "giacenza" | "delivered" | "returned" | "cancelled";

// L'ordine conta: la prima regola che aggancia decide.
const REGOLE_WIDROP: [RegExp, StatoCod][] = [
  [/NON CONSEGNAT|MANCATA CONSEGNA/, "shipped"], // un tentativo fallito, il pacco è ancora in giro
  [/RIFIUT/, "returned"], // rifiutato alla porta: partito e torna indietro, spedizione e rientro pagati
  [/ANNULLAT|CANCEL/, "cancelled"], // annullato prima di partire: niente spedizione
  [/\bRESO\b|RIENTR|RETURN/, "returned"], // \b: «PRESO IN CARICO» non è un reso
  [/NO_SHOW|GIACENZ/, "giacenza"],
  [/^(CONSEGNAT[AO]|DELIVERED)\b/, "delivered"],
  [/^(NEW|NUOVO|WORKING|CLOSED)$/, "pending"], // CLOSED = confermato, non consegnato
  [/PARTITA|SPEDIT|SPEDIZ|BRT|TRASMESS|SHIP|TRANSIT|FILIALE|LAVORAZIONE|CONSEGNA|AVVISO|ASSENTE|RITIRAT|RIMANDA|CHIUSO|FORZA MAGGIORE|SCIOPERO|SCONOSC|INESISTENT|INDIRIZ/, "shipped"],
];

export function statoWidrop(raw: string | null | undefined): StatoCod | null {
  const s = (raw ?? "").trim().toUpperCase();
  if (!s) return null;
  for (const [re, stato] of REGOLE_WIDROP) if (re.test(s)) return stato;
  return null;
}

export const RANGO_COD: Record<StatoCod, number> = { pending: 0, shipped: 1, giacenza: 2, delivered: 3, returned: 3, cancelled: 3 };
export const FINALI_COD: ReadonlySet<string> = new Set(["delivered", "returned", "cancelled"]);

// Cosa fa un evento a un ordine che sta in `attuale`. Un esito finale passa
// sempre (anche sopra un altro esito); uno di transito solo se non torna
// indietro. Lo stesso stato non riscrive niente: la sua data resta la prima.
export function passoCod(attuale: string | null, nuovo: StatoCod): "aggiorna" | "uguale" | "indietro" {
  if (attuale === nuovo) return "uguale";
  if (FINALI_COD.has(nuovo)) return "aggiorna";
  const rango = RANGO_COD[(attuale ?? "pending") as StatoCod] ?? 0;
  return rango > RANGO_COD[nuovo] ? "indietro" : "aggiorna";
}
// </stati-widrop>

// -------- normalizzazione telefono / nome per l'auto-match --------

// String -> sole cifre -> togli prefisso 0039/39 iniziale se la lunghezza
// resta ≥9. Valido se 8-11 cifre.
function normalizePhone(v: unknown): string | null {
  if (v == null) return null;
  let digits = String(v).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0039") && digits.length - 4 >= 9) digits = digits.slice(4);
  else if (digits.startsWith("39") && digits.length - 2 >= 9) digits = digits.slice(2);
  if (digits.length >= 8 && digits.length <= 11) return digits;
  return null;
}

// campi in cui WiDrop potrebbe nascondere il telefono del cliente
const PHONE_FIELDS = ["phone", "telephone", "customer_phone", "tel", "aff_sub", "aff_sub2", "aff_sub3", "aff_sub4", "aff_sub5"];

function extractPhone(data: Record<string, unknown>): string | null {
  for (const f of PHONE_FIELDS) {
    const norm = normalizePhone(data[f]);
    if (norm) return norm;
  }
  return null;
}

const NAME_FIELDS = ["customer", "name", "customer_name"];

function extractName(data: Record<string, unknown>): string | null {
  for (const f of NAME_FIELDS) {
    const v = data[f];
    if (typeof v === "string" && v.trim().includes(" ")) return v.trim();
  }
  return null;
}

function last9(phone: string | null | undefined): string {
  return (phone ?? "").replace(/\D/g, "").slice(-9);
}

// lowercase, senza accenti, token > 2 caratteri
function nameTokens(name: string): string[] {
  const norm = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return norm.split(/[^a-z]+/).filter((t) => t.length > 2);
}

type OrderRow = { id: number; shopify_id: string; customer_phone: string | null; customer_name: string | null; cod_status: string | null };

async function matchByPhone(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  phone: string,
  brand: string,
): Promise<string | null> {
  const cutoff = new Date(Date.now() - 120 * 86_400_000).toISOString();
  const [ordersRes, mapRes] = await Promise.all([
    supabase
      .from("orders")
      .select("id, shopify_id, customer_phone, cod_status")
      .eq("brand", brand)
      .eq("channel", "cod")
      .not("customer_phone", "is", null)
      .gte("created_at", cutoff),
    supabase.from("widrop_order_map").select("shopify_id").eq("brand", brand),
  ]);
  const mapped = new Set(((mapRes.data ?? []) as { shopify_id: string }[]).map((m) => m.shopify_id));
  const target = last9(phone);
  const candidates = ((ordersRes.data ?? []) as OrderRow[]).filter(
    (o) => !mapped.has(o.shopify_id) && last9(o.customer_phone) === target
  );
  return candidates.length === 1 ? candidates[0].shopify_id : null;
}

async function matchByName(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  name: string,
  brand: string,
): Promise<string | null> {
  const target = new Set(nameTokens(name));
  if (target.size === 0) return null;
  const cutoff = new Date(Date.now() - 120 * 86_400_000).toISOString();
  const [ordersRes, mapRes] = await Promise.all([
    supabase
      .from("orders")
      .select("id, shopify_id, customer_phone, customer_name, cod_status")
      .eq("brand", brand)
      .eq("channel", "cod")
      .not("customer_name", "is", null)
      .gte("created_at", cutoff),
    supabase.from("widrop_order_map").select("shopify_id").eq("brand", brand),
  ]);
  const mapped = new Set(((mapRes.data ?? []) as { shopify_id: string }[]).map((m) => m.shopify_id));
  const candidates = ((ordersRes.data ?? []) as OrderRow[]).filter((o) => {
    if (mapped.has(o.shopify_id)) return false;
    const tokens = nameTokens(o.customer_name ?? "");
    const common = tokens.filter((t) => target.has(t));
    return common.length >= 2;
  });
  return candidates.length === 1 ? candidates[0].shopify_id : null;
}

// Risolve widropId -> shopify_id: prima la mappa esistente, poi l'auto-match
// (telefono, poi nome). Se l'auto-match riesce, scrive subito la mappa.
async function resolveShopifyId(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  widropId: string,
  data: Record<string, unknown>,
  brand: string,
): Promise<{ shopifyId: string | null; autoNote: string | null }> {
  const { data: m } = await supabase.from("widrop_order_map").select("shopify_id").eq("brand", brand).eq("widrop_id", widropId).maybeSingle();
  const mapped = (m as { shopify_id: string } | null)?.shopify_id;
  if (mapped) return { shopifyId: mapped, autoNote: null };

  const phone = extractPhone(data);
  if (phone) {
    const shopifyId = await matchByPhone(supabase, phone, brand);
    if (shopifyId) {
      await supabase.from("widrop_order_map").insert({ widrop_id: widropId, shopify_id: shopifyId, brand: brand, matched_by: "phone-auto" });
      return { shopifyId, autoNote: "auto-match telefono" };
    }
  }

  const name = extractName(data);
  if (name) {
    const shopifyId = await matchByName(supabase, name, brand);
    if (shopifyId) {
      await supabase.from("widrop_order_map").insert({ widrop_id: widropId, shopify_id: shopifyId, brand: brand, matched_by: "name-auto" });
      return { shopifyId, autoNote: "auto-match nome" };
    }
  }

  return { shopifyId: null, autoNote: null };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? req.headers.get("x-api-key") ?? "";
  // Il token DICE il brand: ogni tenant con WiDrop ha la sua chiave, e la
  // riga che la porta e' la riga del suo brand. Prima si leggeva UNA riga
  // (`.single()`) senza filtro — con due tenant collegati sarebbe esplosa —
  // e gli eventi venivano scritti senza brand, cioe' letti da chiunque.
  const { data: righe } = await supabase.from("integration_settings").select("brand, secrets").eq("connector", "widrop");
  const mio = ((righe ?? []) as { brand: string; secrets: Record<string, string> | null }[])
    .find((r) => token && r.secrets?.api_key === token);
  if (!mio) return new Response("Unauthorized", { status: 401 });
  const BRAND = mio.brand;

  const raw = await req.text();
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch {
    await supabase.from("widrop_events").insert({ brand: BRAND, payload: { _raw: raw }, note: "JSON non valido" });
    return new Response("Bad JSON", { status: 400 });
  }

  const data = (payload.data ?? {}) as Record<string, unknown>;
  const widropId = data.id != null ? String(data.id) : null;
  const rawStatus = data.status != null ? String(data.status) : "";
  const mapped = statoWidrop(rawStatus);

  let matched = false;
  let note: string | null = null;

  if (widropId) {
    const { shopifyId, autoNote } = await resolveShopifyId(supabase, widropId, data, BRAND);
    let flowNote: string | null = null;
    if (!shopifyId) {
      flowNote = "widrop_id non in mappa";
    } else if (!rawStatus.trim()) {
      // il segnale di vita fra la conferma e la spedizione: non è uno stato
      flowNote = "stato vuoto";
    } else if (!mapped) {
      flowNote = `stato non mappato: "${rawStatus}"`;
    } else {
      const { data: ord } = await supabase.from("orders").select("id, cod_status").eq("brand", BRAND).eq("shopify_id", shopifyId).maybeSingle();
      const cur = (ord as { id: number; cod_status: string | null } | null);
      const esito = cur ? passoCod(cur.cod_status, mapped) : null;
      if (!cur) flowNote = "ordine non trovato";
      else if (esito === "uguale") {
        // WiDrop rimanda lo stesso stato decine di volte: riscriverlo
        // sposterebbe cod_status_at all'ultima ripetizione
        matched = true;
        flowNote = "già in questo stato";
      } else if (esito === "indietro") {
        flowNote = `no downgrade ${cur.cod_status} -> ${mapped}`;
      } else {
        const ora = new Date().toISOString();
        const { error } = await supabase.from("orders").update({ cod_status: mapped, cod_status_at: ora, updated_at: ora }).eq("id", cur.id);
        // un HTML di Cloudflare intero nella nota non serve a nessuno
        if (error) flowNote = `update err: ${error.message.slice(0, 200)}`; else matched = true;
      }
    }
    note = autoNote ? (flowNote ? `${autoNote}; ${flowNote}` : autoNote) : flowNote;
  } else {
    note = "nessun id nel payload";
  }

  await supabase.from("widrop_events").insert({
    brand: BRAND, payload, order_ref: widropId, raw_status: rawStatus || null, mapped_status: mapped, matched, note,
  });
  return new Response(JSON.stringify({ ok: true, matched }), { status: 200, headers: { "Content-Type": "application/json" } });
});
