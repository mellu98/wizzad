import Sidebar from "@/components/Sidebar";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const n = (v: number | null | undefined) => Number(v ?? 0);
const fmt = (v: number | null | undefined) => eur.format(n(v));

type OrderRow = { created_at: string; channel: string; gross_total: number; cod_status: string | null; items: unknown };

function monthLabel(ym: string) {
  return new Date(ym + "-01T00:00:00").toLocaleDateString("it-IT", { month: "long", year: "numeric" });
}
function dayLabel(iso: string) {
  return new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
}

export default async function ShopifyPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let rows: OrderRow[] = [];
  let error: string | null = null;
  try {
    const { data, error: e } = await supabase
      .from("orders")
      .select("created_at, channel, gross_total, cod_status, items")
      .eq("brand", BRAND)
      .order("created_at", { ascending: false })
      .limit(5000);
    if (e) throw e;
    rows = (data as OrderRow[]) ?? [];
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  const tot = rows.length;
  const card = rows.filter((r) => r.channel === "card").length;
  const cod = tot - card;
  const gross = rows.reduce((a, r) => a + n(r.gross_total), 0);
  const aov = tot ? gross / tot : 0;
  const last = rows[0]?.created_at ?? null;

  // per mese
  const byMonth = new Map<string, { n: number; gross: number; card: number; cod: number }>();
  for (const r of rows) {
    const ym = r.created_at.slice(0, 7);
    const m = byMonth.get(ym) ?? { n: 0, gross: 0, card: 0, cod: 0 };
    m.n++;
    m.gross += n(r.gross_total);
    if (r.channel === "card") m.card++;
    else m.cod++;
    byMonth.set(ym, m);
  }
  const months = [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0]));

  // top prodotti (per sku dagli items)
  const bySku = new Map<string, { qty: number; rev: number }>();
  for (const r of rows) {
    const items = Array.isArray(r.items) ? (r.items as { sku: string | null; qty: number; price: number }[]) : [];
    for (const it of items) {
      const k = it.sku || "(senza SKU)";
      const s = bySku.get(k) ?? { qty: 0, rev: 0 };
      s.qty += n(it.qty);
      s.rev += n(it.qty) * n(it.price);
      bySku.set(k, s);
    }
  }
  const topSku = [...bySku.entries()].sort((a, b) => b[1].rev - a[1].rev).slice(0, 8);

  return (
    <div className="shell">
      <Sidebar active="Integrazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Integrazioni</span><span>/</span><span className="cur">Shopify</span>
          </div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">🛍 Fonte ordini · vendite e canali</div>
          <h1 style={{ fontSize: 24 }}>Shopify</h1>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">Ordini totali</span></div>
                  <div className="value">{tot}</div>
                  <div className="detail">{card} carta · {cod} COD</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--good)" }}>
                  <div className="head"><span className="label">Valore ordini</span></div>
                  <div className="value">{fmt(gross)}</div>
                  <div className="detail">lordo generato (tutti gli stati)</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--accent)" }}>
                  <div className="head"><span className="label">Scontrino medio</span></div>
                  <div className="value">{fmt(aov)}</div>
                  <div className="detail">AOV su {tot} ordini</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                  <div className="head"><span className="label">Mix pagamento</span></div>
                  <div className="value">{tot ? Math.round((cod / tot) * 100) : 0}% COD</div>
                  <div className="detail">ultimo ordine {last ? dayLabel(last) : "—"}</div>
                </div>
              </div>
            </section>

            <section>
              <div className="grid-2" style={{ alignItems: "start" }}>
                <div className="panel">
                  <div className="panel-head"><h3>Ordini per mese</h3></div>
                  <div className="table-wrap" style={{ border: "none", background: "transparent" }}>
                    <table>
                      <thead><tr><th>Mese</th><th>Ordini</th><th>Carta</th><th>COD</th><th>Valore</th></tr></thead>
                      <tbody>
                        {months.map(([ym, m]) => (
                          <tr key={ym}>
                            <td style={{ textTransform: "capitalize" }}>{monthLabel(ym)}</td>
                            <td>{m.n}</td>
                            <td>{m.card}</td>
                            <td>{m.cod}</td>
                            <td>{fmt(m.gross)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-head"><h3>Top prodotti (per valore)</h3></div>
                  <div className="table-wrap" style={{ border: "none", background: "transparent" }}>
                    <table>
                      <thead><tr><th>SKU</th><th>Pezzi</th><th>Valore</th></tr></thead>
                      <tbody>
                        {topSku.length === 0 ? (
                          <tr><td colSpan={3} style={{ color: "var(--ink-muted)" }}>Nessun dato prodotto negli ordini.</td></tr>
                        ) : topSku.map(([sku, s]) => (
                          <tr key={sku}>
                            <td style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}>{sku}</td>
                            <td>{s.qty}</td>
                            <td>{fmt(s.rev)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="sim-note" style={{ marginTop: 8 }}>
                    Il valore prodotto è il prezzo di listino per pezzo negli ordini
                    (non tiene conto di sconti a livello ordine).
                  </p>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
