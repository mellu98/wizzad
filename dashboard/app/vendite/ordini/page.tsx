import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import DateRangePicker from "@/components/DateRangePicker";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const n = (v: number | null | undefined) => Number(v ?? 0);
const fmt = (v: number | null | undefined) => eur.format(n(v));

type OrderRow = {
  id: number;
  shopify_id: string;
  order_number: string | null;
  created_at: string;
  channel: string;
  cod_status: string | null;
  gross_total: number;
  pieces: number;
  expected_margin: number;
  incassato: boolean;
  giacenza_cost: number;
};

const STATI: Record<string, { label: string; cls: string }> = {
  card: { label: "Carta", cls: "st-good" },
  pending: { label: "In attesa", cls: "st-muted" },
  shipped: { label: "Spedito", cls: "st-info" },
  in_transito: { label: "In transito", cls: "st-info" },
  delivered: { label: "Consegnato", cls: "st-good" },
  giacenza: { label: "Giacenza", cls: "st-bad" },
  cancelled: { label: "Annullato", cls: "st-muted" },
  returned: { label: "Reso", cls: "st-warn" },
};

function statusKey(r: OrderRow): string {
  if (r.channel === "card") return "card";
  return r.cod_status ?? "pending";
}

function dayLabel(iso: string) {
  return new Date(iso).toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default async function Ordini({
  searchParams,
}: {
  searchParams: Promise<{ stato?: string; canale?: string; from?: string; to?: string; q?: string }>;
}) {
  const BRAND = await brandAttivo();
  const sp = await searchParams;
  const fStato = sp.stato ?? "";
  const fCanale = sp.canale ?? "";
  const isDate = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");
  const fFrom = isDate(sp.from) ? sp.from! : null;
  const fTo = isDate(sp.to) ? sp.to! : null;
  const fQ = (sp.q ?? "").trim();

  const supabase = getServerSupabase();
  let rows: OrderRow[] = [];
  let error: string | null = null;

  try {
    let query = supabase
      .from("v_orders")
      .select("*")
      .eq("brand", BRAND)
      .order("created_at", { ascending: false });

    if (fCanale === "card" || fCanale === "cod") query = query.eq("channel", fCanale);
    if (fStato) {
      if (fStato === "card") query = query.eq("channel", "card");
      else query = query.eq("cod_status", fStato);
    }
    if (fFrom) query = query.gte("created_at", `${fFrom}T00:00:00`);
    if (fTo) {
      const end = new Date(fTo + "T00:00:00");
      end.setDate(end.getDate() + 1);
      query = query.lt("created_at", `${end.toISOString().slice(0, 10)}T00:00:00`);
    }
    if (fQ) query = query.ilike("order_number", `%${fQ}%`);

    const { data, error: e } = await query.limit(1000);
    if (e) throw e;
    rows = (data as OrderRow[]) ?? [];
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  // riepilogo dal set filtrato
  const sum = {
    tot: rows.length,
    consegnati: rows.filter((r) => r.cod_status === "delivered").length,
    attesa: rows.filter((r) => r.channel === "cod" && (r.cod_status === "pending" || r.cod_status === "shipped")).length,
    giacenze: rows.filter((r) => r.cod_status === "giacenza").length,
    annullati: rows.filter((r) => r.cod_status === "cancelled").length,
    resi: rows.filter((r) => r.cod_status === "returned").length,
    carta: rows.filter((r) => r.channel === "card").length,
    fatturatoIncassato: rows.filter((r) => r.incassato).reduce((a, r) => a + n(r.gross_total), 0),
    margineIncassato: rows.filter((r) => r.incassato).reduce((a, r) => a + n(r.expected_margin), 0),
    margineAtteso: rows.reduce((a, r) => a + n(r.expected_margin), 0),
  };

  return (
    <div className="shell">
      <Sidebar active="Ordini" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>Vendite</span>
            <span>/</span>
            <span className="cur">Ordini</span>
          </div>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">Ordini</span></div>
                  <div className="value">{sum.tot}</div>
                  <div className="detail">{sum.carta} carta · {sum.tot - sum.carta} COD</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--accent)" }}>
                  <div className="head"><span className="label">Pending</span></div>
                  <div className="value">{sum.attesa}</div>
                  <div className="detail">COD in attesa di esito</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                  <div className="head"><span className="label">Annullati / Giacenze</span></div>
                  <div className="value">{sum.annullati} / {sum.giacenze}</div>
                  <div className="detail">{sum.resi} resi · non incassati</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--good)" }}>
                  <div className="head"><span className="label">Incassati</span></div>
                  <div className="value">{fmt(sum.fatturatoIncassato)}</div>
                  <div className="detail">{sum.consegnati + sum.carta} ordini · margine {fmt(sum.margineIncassato)}</div>
                </div>
              </div>
            </section>

            <section>
              <div className="filters">
                <DateRangePicker from={fFrom} to={fTo} />
                <form className="filters" method="get" style={{ margin: 0, gap: 9 }}>
                  {fFrom && <input type="hidden" name="from" value={fFrom} />}
                  {fTo && <input type="hidden" name="to" value={fTo} />}
                  <select name="stato" defaultValue={fStato}>
                    <option value="">Tutti gli stati</option>
                    <option value="delivered">Consegnato</option>
                    <option value="pending">In attesa</option>
                    <option value="shipped">Spedito</option>
                    <option value="giacenza">Giacenza</option>
                    <option value="cancelled">Annullato</option>
                    <option value="card">Carta</option>
                  </select>
                  <select name="canale" defaultValue={fCanale}>
                    <option value="">Tutti i canali</option>
                    <option value="cod">COD</option>
                    <option value="card">Carta</option>
                  </select>
                  <input type="text" name="q" placeholder="Cerca n° ordine…" defaultValue={fQ} />
                  <button className="btn primary" type="submit">Filtra</button>
                  <Link className="btn" href="/vendite/ordini">Reset</Link>
                </form>
              </div>
            </section>

            <section>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ordine</th>
                      <th>Data</th>
                      <th>Canale</th>
                      <th>Stato</th>
                      <th>Pezzi</th>
                      <th>Totale</th>
                      <th>Guadagno atteso</th>
                      <th>Incassato</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--ink-muted)" }}>Nessun ordine con questi filtri.</td></tr>
                    ) : (
                      rows.map((r) => {
                        const st = STATI[statusKey(r)] ?? STATI.pending;
                        return (
                          <tr key={r.id}>
                            <td>{r.order_number ?? r.shopify_id}</td>
                            <td>{dayLabel(r.created_at)}</td>
                            <td>{r.channel === "cod" ? "COD" : "Carta"}</td>
                            <td><span className={`st ${st.cls}`}>{st.label}</span></td>
                            <td>{n(r.pieces)}</td>
                            <td>{fmt(r.gross_total)}</td>
                            <td className={n(r.expected_margin) >= 0 ? "num-good" : "num-bad"}>{fmt(r.expected_margin)}</td>
                            <td>{r.incassato ? "✓" : "—"}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <p className="sim-note" style={{ marginTop: 10 }}>
                «Guadagno atteso» = totale − spedizione − fee (come su WiDrop),
                al lordo di ads e costo prodotto. «Incassato» = carta o COD
                consegnato.
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
