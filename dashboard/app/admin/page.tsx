import Link from "next/link";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// La plancia del superadmin: tutti i tenant in una schermata.
//
// Jarvis è multi-tenant per costruzione (ogni tabella ha `brand`): questa
// pagina interroga SENZA filtro brand e aggrega per tenant — fatturato,
// ordini, spesa AI, progetti Studio, ultima attività. È la vista di chi
// gestisce gli abbonamenti: chi lavora, chi è fermo, chi costa.
//
// Oggi vive dietro la stessa Basic Auth del resto; quando arriverà l'accesso
// per-utente (Supabase Auth + RLS, docs/multi-tenant-spec.md) resterà
// visibile solo al ruolo superadmin.

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

type Account = { id: number; brand: string; name: string; plan: string; status: string; monthly_price: number; created_at: string };

export default async function AdminPage() {
  const supabase = getServerSupabase();
  const trenta = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().slice(0, 10);

  const [accRes, pnlRes, ordRes, aiRes, progRes, evRes] = await Promise.all([
    supabase.from("accounts").select("*").order("id"),
    supabase.from("v_daily_pnl").select("brand, revenue, ad_spend, net_profit").gte("date", trenta),
    supabase.from("orders").select("brand, id, created_at").gte("created_at", trenta),
    supabase.from("ai_spend").select("brand, reserved, actual, status").gte("created_at", new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()),
    supabase.from("studio_projects").select("brand, id"),
    supabase.from("trackem_events").select("brand, occurred_at").order("occurred_at", { ascending: false }).limit(500),
  ]);

  const accounts = (accRes.data as Account[]) ?? [];

  // Aggregazione per brand, in memoria: i volumi sono da cruscotto, non da ETL.
  const agg = new Map<string, { revenue: number; ads: number; net: number; ordini: number; ai: number; progetti: number; ultimo: string | null }>();
  const per = (b: string) => {
    if (!agg.has(b)) agg.set(b, { revenue: 0, ads: 0, net: 0, ordini: 0, ai: 0, progetti: 0, ultimo: null });
    return agg.get(b)!;
  };
  for (const r of ((pnlRes.data as { brand: string; revenue: number | null; ad_spend: number | null; net_profit: number | null }[]) ?? [])) {
    const a = per(r.brand); a.revenue += Number(r.revenue ?? 0); a.ads += Number(r.ad_spend ?? 0); a.net += Number(r.net_profit ?? 0);
  }
  for (const r of ((ordRes.data as { brand: string }[]) ?? [])) per(r.brand).ordini += 1;
  for (const r of ((aiRes.data as { brand: string; reserved: number; actual: number | null; status: string }[]) ?? [])) {
    if (r.status === "settled") per(r.brand).ai += Number(r.actual ?? r.reserved ?? 0);
  }
  for (const r of ((progRes.data as { brand: string }[]) ?? [])) per(r.brand).progetti += 1;
  for (const r of ((evRes.data as { brand: string; occurred_at: string }[]) ?? [])) {
    const a = per(r.brand); if (!a.ultimo) a.ultimo = r.occurred_at;
  }

  const mrr = accounts.filter((a) => a.status === "active").reduce((t, a) => t + Number(a.monthly_price), 0);
  const tot = [...agg.values()].reduce((t, a) => ({ revenue: t.revenue + a.revenue, ai: t.ai + a.ai, ordini: t.ordini + a.ordini }), { revenue: 0, ai: 0, ordini: 0 });

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb"><span>⌂</span><span className="cur">Superadmin</span></div>
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <Link className="day-link" href="/admin/mercato">Mercato e concorrenti →</Link>
          <Link className="day-link" href="/panoramica">← Torna a Jarvis</Link>
        </div>
      </div>

      <div className="hm-hero">
        <div className="hm-greet">Tutti i tenant, una schermata</div>
        <h1 className="hm-titolo">Plancia superadmin</h1>
        <p className="hm-sub">
          Ogni riga è un account Jarvis: piano, stato, e cosa sta producendo negli ultimi 30 giorni.
          I numeri vengono dalle stesse view dei tenant — nessun calcolo parallelo da tenere allineato.
        </p>
      </div>

      <section>
        <div className="kpis">
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
            <div className="head"><span className="label">Account attivi</span></div>
            <div className="value">{accounts.filter((a) => a.status === "active").length}</div>
            <div className="detail">{accounts.length} totali · MRR {eur.format(mrr)}</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
            <div className="head"><span className="label">Fatturato tenant · 30g</span></div>
            <div className="value">{eur.format(tot.revenue)}</div>
            <div className="detail">{tot.ordini} ordini in piattaforma</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
            <div className="head"><span className="label">Spesa AI · 30g</span></div>
            <div className="value">{eur2.format(tot.ai)}</div>
            <div className="detail">costo di piattaforma consolidato</div>
          </div>
        </div>
      </section>

      <section style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-head"><h3>Tenant</h3></div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th><th>Piano</th><th>Stato</th>
                  <th style={{ textAlign: "right" }}>Fatturato 30g</th>
                  <th style={{ textAlign: "right" }}>Netto 30g</th>
                  <th style={{ textAlign: "right" }}>Ordini</th>
                  <th style={{ textAlign: "right" }}>Spesa AI</th>
                  <th style={{ textAlign: "right" }}>Ads Studio</th>
                  <th>Ultima attività</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => {
                  const x = agg.get(a.brand) ?? { revenue: 0, ads: 0, net: 0, ordini: 0, ai: 0, progetti: 0, ultimo: null };
                  return (
                    <tr key={a.id}>
                      <td><b>{a.name}</b> <span className="tk-muted">· {a.brand}</span></td>
                      <td><span className="adm-plan">{a.plan}</span></td>
                      <td className={a.status === "active" ? "tk-good" : "tk-bad"}>{a.status}</td>
                      <td style={{ textAlign: "right" }}>{eur.format(x.revenue)}</td>
                      <td style={{ textAlign: "right" }} className={x.net >= 0 ? "num-good" : "num-bad"}>{eur.format(x.net)}</td>
                      <td style={{ textAlign: "right" }}>{x.ordini}</td>
                      <td style={{ textAlign: "right" }}>{eur2.format(x.ai)}</td>
                      <td style={{ textAlign: "right" }}>{x.progetti}</td>
                      <td className="tk-muted">
                        {x.ultimo ? new Date(x.ultimo).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}
                      </td>
                      <td>
                        {/* Entra nel tenant: oggi un solo brand, quindi la home.
                            Con più tenant qui si cambierà contesto di brand. */}
                        <Link className="day-link" href="/panoramica">apri →</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="sim-note">
            <Link className="day-link" href="/admin/mercato">Mercato e concorrenti</Link> —
            chi c&apos;è, quanto costa, dove cade il nostro prezzo e cosa ne facciamo.
          </p>
          <p className="sim-note">
            Il percorso verso l&apos;accesso per-utente e i sotto-account è scritto in{" "}
            <code>docs/multi-tenant-spec.md</code>: Supabase Auth, RLS per brand, cambio di contesto
            dal selettore in topbar, fatturazione per abbonamento. Queste tabelle (accounts,
            account_members) sono il punto d&apos;appoggio già pronto.
          </p>
        </div>
      </section>
    </div>
  );
}
