import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });

type OrderRow = {
  id: number;
  order_number: string | null;
  created_at: string;
  cod_status: string | null;
  gross_total: number;
};

const LABEL: Record<string, string> = {
  pending: "In lavorazione",
  shipped: "In viaggio",
  giacenza: "Giacenza",
  delivered: "Consegnato",
  returned: "Reso",
  cancelled: "Annullato",
};

function ageDays(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

export default async function FulfillmentPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let error: string | null = null;
  let cod: OrderRow[] = [];

  const res = await supabase
    .from("orders")
    .select("id, order_number, created_at, cod_status, gross_total")
    .eq("brand", BRAND)
    .eq("channel", "cod")
    .order("created_at", { ascending: false });
  if (res.error) error = res.error.message;
  else cod = (res.data as OrderRow[]) ?? [];

  const by = (s: string) => cod.filter((o) => (o.cod_status ?? "pending") === s);
  const pending = by("pending");
  const shipped = by("shipped");
  const giacenza = by("giacenza");
  const delivered = by("delivered");
  const returned = by("returned");
  const terminal = delivered.length + returned.length + by("cancelled").length;
  const deliveryRate = terminal > 0 ? (delivered.length / terminal) * 100 : null;

  // irrisolti: non terminali fermi da più di 15 giorni (soglia cohort_config)
  const unresolved = cod
    .filter((o) => ["pending", "shipped", "giacenza"].includes(o.cod_status ?? "pending"))
    .filter((o) => ageDays(o.created_at) > 15);
  const inFlight = [...pending, ...shipped, ...giacenza].sort(
    (a, b) => ageDays(b.created_at) - ageDays(a.created_at)
  );

  return (
    <div className="shell">
      <Sidebar active="Pipeline COD" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>Fulfillment</span>
            <span>/</span>
            <span className="cur">Pipeline COD</span>
          </div>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">In lavorazione</span></div>
                  <div className="value">{pending.length}</div>
                  <div className="detail">ordini COD non ancora spediti</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                  <div className="head"><span className="label">In viaggio</span></div>
                  <div className="value">{shipped.length}</div>
                  <div className="detail">{giacenza.length} in giacenza aperta</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: deliveryRate !== null && deliveryRate >= 70 ? "var(--good)" : "var(--bad)" }}>
                  <div className="head"><span className="label">Delivery rate</span></div>
                  <div className="value">{deliveryRate === null ? "—" : `${deliveryRate.toFixed(1)}%`}</div>
                  <div className="detail">{delivered.length} consegnati / {terminal} esiti chiusi (reale)</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: unresolved.length > 0 ? "var(--bad)" : "var(--good)" }}>
                  <div className="head"><span className="label">Irrisolti &gt;15gg</span></div>
                  <div className="value">{unresolved.length}</div>
                  <div className="detail">{returned.length} resi totali</div>
                </div>
              </div>
            </section>

            <section style={{ marginTop: 18 }}>
              <div className="panel">
                <div className="panel-head"><h3>Ordini aperti ({inFlight.length})</h3></div>
                {inFlight.length === 0 ? (
                  <p className="sim-note" style={{ margin: 0 }}>Nessun ordine COD aperto: pipeline pulita.</p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Ordine</th><th>Data</th><th>Stato</th>
                          <th style={{ textAlign: "right" }}>Età (gg)</th>
                          <th style={{ textAlign: "right" }}>Valore</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inFlight.map((o) => {
                          const age = ageDays(o.created_at);
                          const st = o.cod_status ?? "pending";
                          return (
                            <tr key={o.id}>
                              <td>{o.order_number ?? o.id}</td>
                              <td>{new Date(o.created_at).toLocaleDateString("it-IT")}</td>
                              <td>
                                <span style={{ color: st === "giacenza" ? "var(--bad)" : st === "shipped" ? "var(--series-2)" : "var(--ink-secondary)" }}>
                                  {LABEL[st] ?? st}
                                </span>
                              </td>
                              <td style={{ textAlign: "right", color: age > 15 ? "var(--bad)" : "inherit" }}>{age}</td>
                              <td style={{ textAlign: "right" }}>{eur.format(o.gross_total)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="sim-note">
                  Un ordine è considerato irrisolto oltre i 15 giorni senza esito (soglia
                  configurabile in cohort_config). Gli esiti arrivano dal webhook WiDrop e
                  dall&apos;import file. <Link className="day-link" href="/integrazioni/widrop">Vai a WiDrop →</Link>
                </p>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
