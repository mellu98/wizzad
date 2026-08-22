import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import DateRangePicker from "@/components/DateRangePicker";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });

type SpendRow = { date: string; spend: number };

export default async function MarketingPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const BRAND = await brandAttivo();
  const sp = await searchParams;
  const supabase = getServerSupabase();
  let error: string | null = null;
  let rows: SpendRow[] = [];

  // Periodo: default mese corrente, sovrascrivibile dal selettore.
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const periodFrom = sp.from ?? iso(monthStart);
  const periodTo = sp.to ?? iso(today);

  const res = await supabase
    .from("ad_spend_daily")
    .select("date, spend")
    .eq("brand", BRAND)
    .gte("date", periodFrom)
    .lte("date", periodTo)
    .order("date", { ascending: false });
  if (res.error) error = res.error.message;
  else {
    // somma per giorno (più campagne/account)
    const perDay = new Map<string, number>();
    for (const r of (res.data as SpendRow[]) ?? []) {
      perDay.set(r.date, (perDay.get(r.date) ?? 0) + Number(r.spend));
    }
    rows = [...perDay.entries()].map(([date, spend]) => ({ date, spend }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  const sumDays = (n: number) =>
    rows.slice(0, n).reduce((acc, r) => acc + r.spend, 0);
  const total = rows.reduce((acc, r) => acc + r.spend, 0);
  const media = rows.length ? total / rows.length : 0;

  return (
    <div className="shell">
      <Sidebar active="Advertising" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>Marketing</span>
            <span>/</span>
            <span className="cur">Advertising</span>
          </div>
          <DateRangePicker from={periodFrom} to={periodTo} basePath="/marketing" />
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">Spesa nel periodo</span></div>
                  <div className="value">{eur.format(total)}</div>
                  <div className="detail">{rows.length} giorni con spesa · Meta (reale)</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
                  <div className="head"><span className="label">Media giornaliera</span></div>
                  <div className="value">{eur.format(media)}</div>
                  <div className="detail">sui giorni con spesa nel periodo</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                  <div className="head"><span className="label">Ultimi 7 giorni</span></div>
                  <div className="value">{eur.format(sumDays(7))}</div>
                  <div className="detail">dentro il periodo selezionato</div>
                </div>
              </div>
            </section>

            <section style={{ marginTop: 18 }}>
              <div className="panel">
                <div className="panel-head"><h3>Spesa giornaliera nel periodo</h3></div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Data</th><th style={{ textAlign: "right" }}>Spesa</th></tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 21).map((r) => (
                        <tr key={r.date}>
                          <td>{new Date(r.date + "T00:00:00").toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })}</td>
                          <td style={{ textAlign: "right" }}>{eur.format(r.spend)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="sim-note">
                  La redditività dell&apos;advertising (Advertising CPD, CPA massimo) si valuta
                  SOLO sulle coorti di acquisizione: <Link className="day-link" href="/finance/cpd">Finance → CPD Coorti →</Link>
                </p>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
