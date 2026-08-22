import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import DayEditor from "@/components/DayEditor";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const n = (v: number | null | undefined) => Number(v ?? 0);
const fmt = (v: number | null | undefined) => eur.format(n(v));

export default async function GiornoDetail({
  params,
}: {
  params: Promise<{ giorno: string }>;
}) {
  const BRAND = await brandAttivo();
  const { giorno } = await params;
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(giorno);
  const month = valid ? giorno.slice(0, 7) : "";

  const supabase = getServerSupabase();
  type Row = Record<string, number | null>;
  type Ov = Record<string, number | null>;
  type Ord = { order_number: string | null; channel: string; gross_total: number; cod_status: string | null };
  let row: Row | null = null;
  let ov: Ov | null = null;
  let orders: Ord[] = [];
  let error: string | null = null;

  if (valid) {
    try {
      const [d, o, ords] = await Promise.all([
        supabase.from("v_daily_pnl").select("*").eq("brand", BRAND).eq("date", giorno).maybeSingle(),
        supabase.from("daily_overrides").select("*").eq("brand", BRAND).eq("date", giorno).maybeSingle(),
        supabase
          .from("orders")
          .select("order_number, channel, gross_total, cod_status")
          .eq("brand", BRAND)
          .gte("created_at", `${giorno}T00:00:00+02:00`)
          .lt("created_at", `${giorno}T23:59:59+02:00`)
          .order("created_at", { ascending: true }),
      ]);
      if (d.error) throw d.error;
      row = (d.data as Row | null) ?? null;
      ov = (o.data as Ov | null) ?? null;
      orders = (ords.data as Ord[] | null) ?? [];
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  const dayLabel = valid
    ? new Date(giorno + "T00:00:00").toLocaleDateString("it-IT", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : giorno;

  const lines = row
    ? [
        { key: "o_revenue" as const, label: "Fatturato", applied: n(row.revenue), override: ov?.o_revenue ?? null },
        { key: "o_ad_spend" as const, label: "Spesa ads", applied: n(row.ad_spend), override: ov?.o_ad_spend ?? null },
        { key: "o_shipping" as const, label: "Shipping", applied: n(row.shipping), override: ov?.o_shipping ?? null },
        { key: "o_giacenze_cost" as const, label: "Costo giacenze", applied: n(row.giacenze_cost), override: ov?.o_giacenze_cost ?? null },
        { key: "o_fees" as const, label: "Fee", applied: n(row.fees), override: ov?.o_fees ?? null },
      ]
    : [];

  return (
    <div className="shell">
      <Sidebar active="Analisi" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <Link href={`/analisi?mese=${month}`} style={{ color: "var(--ink-secondary)" }}>
              Analisi
            </Link>
            <span>/</span>
            <span className="cur" style={{ textTransform: "capitalize" }}>{dayLabel}</span>
          </div>
          <Link className="btn" href={`/analisi?mese=${month}`}>‹ Torna al mese</Link>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : !valid || !row ? (
          <div className="empty">Nessun dato per questo giorno.</div>
        ) : (
          <div className="grid-2" style={{ alignItems: "start" }}>
            <div>
              <section>
                <div className="kpis" style={{ gridTemplateColumns: "1fr 1fr" }}>
                  <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                    <div className="head"><span className="label">Fatturato</span></div>
                    <div className="value">{fmt(row.revenue)}</div>
                  </div>
                  <div className="kpi" style={{ ["--kpi-accent" as string]: n(row.net_profit) >= 0 ? "var(--good)" : "var(--bad)" }}>
                    <div className="head"><span className="label">Netto</span></div>
                    <div className="value" style={{ color: n(row.net_profit) >= 0 ? "var(--good)" : "var(--bad)" }}>
                      {fmt(row.net_profit)}
                    </div>
                  </div>
                </div>
              </section>
              <section>
                <h2>Ordini del giorno ({orders.length})</h2>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Ordine</th><th>Canale</th><th>Stato COD</th><th>Valore</th></tr>
                    </thead>
                    <tbody>
                      {orders.length === 0 ? (
                        <tr><td colSpan={4} style={{ textAlign: "center", color: "var(--ink-muted)" }}>Nessun ordine.</td></tr>
                      ) : (
                        orders.map((o, i) => (
                          <tr key={i}>
                            <td>{o.order_number ?? "—"}</td>
                            <td>{o.channel === "cod" ? "COD" : "Carta"}</td>
                            <td>{o.cod_status ?? "—"}</td>
                            <td>{fmt(o.gross_total)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            <DayEditor
              date={giorno}
              lines={lines}
              manualTotal={n(row.manual_costs)}
              net={n(row.net_profit)}
            />
          </div>
        )}
      </main>
    </div>
  );
}
