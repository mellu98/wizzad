import Link from "next/link";
import { getServerSupabase } from "@/lib/supabase";
import { getControlRoom, type Alert } from "@/lib/alerts";
import ShipmentChart from "@/components/ShipmentChart";
import ProjectionChart from "@/components/ProjectionChart";
import Sparkline from "@/components/Sparkline";
import Sidebar from "@/components/Sidebar";
import SyncButton from "@/components/SyncButton";
import DateRangePicker from "@/components/DateRangePicker";
import AgentsPanel from "@/components/AgentsPanel";
import ChatPanel from "@/components/ChatPanel";

export const dynamic = "force-dynamic";

type MonthlyRow = {
  brand: string;
  month: string;
  revenue: number | null;
  ad_spend: number | null;
  shipping: number | null;
  giacenze_cost: number | null;
  fees: number | null;
  manual_costs: number | null;
  net_profit: number | null;
};

type DailyRow = MonthlyRow & {
  date: string;
  orders_card: number | null;
  orders_cod: number | null;
  cod_delivered: number | null;
  cod_cancelled: number | null;
  cod_giacenze: number | null;
};

const eur = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
});

const n = (v: number | null | undefined) => Number(v ?? 0);
const fmt = (v: number | null | undefined) => eur.format(n(v));

function monthLabel(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });
}

function dayLabel(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function currentMonthStart(): string {
  const ym = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  return `${ym}-01`;
}

function todayRome(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Rome",
      hour: "2-digit",
      hour12: false,
    }).format(new Date())
  );
  if (hour < 12) return "Buongiorno";
  if (hour < 18) return "Buon pomeriggio";
  return "Buonasera";
}

function pct(cur: number, prev: number | null): number | null {
  if (prev === null || prev === 0) return null;
  return ((cur - prev) / Math.abs(prev)) * 100;
}

function Trend({ value }: { value: number | null }) {
  if (value === null) return <span className="trend flat">—</span>;
  const up = value >= 0;
  return (
    <span
      className={`trend ${up ? "up" : "down"}`}
      title="vs stesso periodo del mese scorso"
    >
      {up ? "↗" : "↘"} {up ? "+" : ""}
      {value.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%
    </span>
  );
}

function NetCell({ value }: { value: number | null }) {
  const v = n(value);
  return <td className={v >= 0 ? "num-good" : "num-bad"}>{fmt(v)}</td>;
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const isDate = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");

  const monthStart = currentMonthStart();
  const today = todayRome();

  // periodo effettivo: range da URL, altrimenti mese corrente
  const hasRange = isDate(sp.from) && isDate(sp.to);
  const periodFrom = hasRange ? sp.from! : monthStart;
  const periodTo = hasRange ? sp.to! : today;

  // periodo precedente di pari lunghezza, subito prima
  const dFrom = new Date(periodFrom + "T00:00:00");
  const dTo = new Date(periodTo + "T00:00:00");
  const lenDays = Math.round((dTo.getTime() - dFrom.getTime()) / 86_400_000) + 1;
  const prevTo = new Date(dFrom);
  prevTo.setDate(prevTo.getDate() - 1);
  const prevFrom = new Date(prevTo);
  prevFrom.setDate(prevFrom.getDate() - (lenDays - 1));
  const prevFromIso = prevFrom.toISOString().slice(0, 10);
  const prevToIso = prevTo.toISOString().slice(0, 10);

  type StatusRow = {
    date: string;
    val_delivered: number; val_shipped: number; val_pending: number;
    val_giacenza: number; val_returned: number; val_cancelled: number;
  };

  // confini del mese corrente (per la proiezione a fine mese)
  const monthEndDate = new Date(monthStart + "T00:00:00");
  monthEndDate.setMonth(monthEndDate.getMonth() + 1);
  monthEndDate.setDate(0);
  const monthEndIso = monthEndDate.toISOString().slice(0, 10);

  let monthly: MonthlyRow[] = [];
  let daily: DailyRow[] = [];
  let statusData: StatusRow[] = [];
  const monthInc: Record<string, number> = {};
  let incassatoReale = 0;
  let incassatoPendingPrev = 0;
  let loadError: string | null = null;

  type AgentRunRow = {
    agent: string;
    status: string;
    summary: string | null;
    started_at: string;
  };
  type AgentInsightRow = {
    agent: string;
    severity: "info" | "warn" | "crit";
    title: string;
    body: string | null;
    created_at: string;
  };

  let controlRoom: Awaited<ReturnType<typeof getControlRoom>> = { alerts: [], flows: [], novita: [] };
  let agentRuns: AgentRunRow[] = [];
  let questionsOpen = 0;
  let proposalsPending = 0;
  let agentInsightsOpen: AgentInsightRow[] = [];

  try {
    const supabase = getServerSupabase();
    // finestra ampia: copre periodo, periodo precedente e ultimi 60 giorni
    const recent = new Date();
    recent.setDate(recent.getDate() - 60);
    const lower = [prevFromIso, recent.toISOString().slice(0, 10)].sort()[0];

    const [
      monthlyRes,
      dailyRes,
      incRes,
      statusRes,
      monthIncRes,
      controlRoomRes,
      agentRunsRes,
      questionsRes,
      proposalsRes,
      insightsRes,
    ] = await Promise.all([
      supabase
        .from("v_monthly_pnl")
        .select("*")
        .order("month", { ascending: false }),
      supabase
        .from("v_daily_pnl")
        .select("*")
        .gte("date", lower)
        .order("date", { ascending: true }),
      supabase
        .from("v_daily_incassato")
        .select("date, incassato_reale, previsto_pending")
        .eq("brand", "onyx")
        .gte("date", periodFrom)
        .lte("date", periodTo),
      supabase
        .from("v_daily_cod_status_value")
        .select("*")
        .eq("brand", "onyx")
        .gte("date", periodFrom)
        .lte("date", periodTo)
        .order("date", { ascending: true }),
      supabase
        .from("v_daily_incassato")
        .select("date, incassato_reale, previsto_pending")
        .eq("brand", "onyx")
        .gte("date", monthStart)
        .lte("date", monthEndIso),
      getControlRoom(),
      supabase
        .from("agent_runs")
        .select("agent, status, summary, started_at")
        .order("started_at", { ascending: false })
        .limit(5),
      supabase.from("agent_questions").select("id", { count: "exact", head: true }).eq("status", "open"),
      supabase.from("agent_proposals").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase
        .from("agent_insights")
        .select("agent, severity, title, body, created_at")
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(6),
    ]);

    if (monthlyRes.error) throw monthlyRes.error;
    if (dailyRes.error) throw dailyRes.error;
    monthly = (monthlyRes.data as MonthlyRow[]) ?? [];
    daily = (dailyRes.data as DailyRow[]) ?? [];
    statusData = (statusRes.data as StatusRow[]) ?? [];
    for (const row of (incRes.data as { incassato_reale: number; previsto_pending: number }[]) ?? []) {
      incassatoReale += n(row.incassato_reale);
      incassatoPendingPrev += n(row.previsto_pending);
    }
    for (const row of (monthIncRes.data as { date: string; incassato_reale: number; previsto_pending: number }[]) ?? [])
      monthInc[row.date] = n(row.incassato_reale) + n(row.previsto_pending);

    controlRoom = controlRoomRes;
    agentRuns = (agentRunsRes.data as AgentRunRow[]) ?? [];
    questionsOpen = questionsRes.count ?? 0;
    proposalsPending = proposalsRes.count ?? 0;
    agentInsightsOpen = (insightsRes.data as AgentInsightRow[]) ?? [];
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e);
  }

  const periodDaily = daily.filter((d) => d.date >= periodFrom && d.date <= periodTo);
  const prevPeriod = daily.filter((d) => d.date >= prevFromIso && d.date <= prevToIso);
  const prevOk = prevPeriod.length > 0;
  const sumPrev = (f: (d: DailyRow) => number) =>
    prevOk ? prevPeriod.reduce((a, d) => a + f(d), 0) : null;

  // aggregato del periodo (dai giorni della view — unica fonte di verità)
  const sumP = (f: (d: DailyRow) => number) => periodDaily.reduce((a, d) => a + f(d), 0);
  const period = {
    revenue: sumP((d) => n(d.revenue)),
    ad_spend: sumP((d) => n(d.ad_spend)),
    shipping: sumP((d) => n(d.shipping)),
    giacenze_cost: sumP((d) => n(d.giacenze_cost)),
    fees: sumP((d) => n(d.fees)),
    manual_costs: sumP((d) => n(d.manual_costs)),
    net_profit: sumP((d) => n(d.net_profit)),
  };
  // costi totali del periodo: TUTTI i costi presenti (ads inclusa: se c'è
  // viene considerata) e sottoinsieme "logistica" (spedizioni + giacenze)
  const costiTotali =
    period.ad_spend + period.shipping + period.giacenze_cost + period.fees + period.manual_costs;
  const costiLogistica = period.shipping + period.giacenze_cost;
  // incassato previsto = incassato reale (carta + COD consegnato) + stima sui COD in attesa
  const incassatoPrevisto = incassatoReale + incassatoPendingPrev;

  const ordersThisMonth = sumP((d) => n(d.orders_card) + n(d.orders_cod));
  const giacenzeThisMonth = sumP((d) => n(d.cod_giacenze));
  const deliveredThisMonth = sumP((d) => n(d.cod_delivered));
  const codThisMonth = sumP((d) => n(d.orders_cod));
  const deliveryRate =
    codThisMonth > 0 ? (deliveredThisMonth / codThisMonth) * 100 : null;

  // etichetta del periodo per titoli/heading
  const periodLabel = hasRange
    ? periodFrom === periodTo
      ? dayLabel(periodFrom)
      : `${dayLabel(periodFrom)} – ${dayLabel(periodTo)}`
    : monthLabel(monthStart);

  const last = daily[daily.length - 1];
  const spark = (f: (d: DailyRow) => number) => periodDaily.slice(-14).map(f);

  // grafico sinistra: valore € per stato spedizione, per giorno del periodo
  const shipmentData = statusData.slice(-60).map((s) => ({
    date: s.date,
    delivered: n(s.val_delivered),
    shipped: n(s.val_shipped),
    pending: n(s.val_pending),
    giacenza: n(s.val_giacenza),
    returned: n(s.val_returned),
    cancelled: n(s.val_cancelled),
  }));

  // grafico destra: proiezione del mese CORRENTE (ricavi=incassato previsto,
  // costi totali, netto cumulati) con stima dei giorni restanti a media
  const daysInMonth = monthEndDate.getDate();
  const todayDay = Number(today.slice(8, 10));
  const ymCur = monthStart.slice(0, 7);
  const monthCost: Record<string, number> = {};
  for (const d of daily)
    if (d.date >= monthStart && d.date <= monthEndIso)
      monthCost[d.date] =
        n(d.ad_spend) + n(d.shipping) + n(d.giacenze_cost) + n(d.fees) + n(d.manual_costs);

  const projPoints: { label: string; revenue: number; cost: number; net: number }[] = [];
  let revCum = 0;
  let costCum = 0;
  for (let day = 1; day <= todayDay; day++) {
    const ds = `${ymCur}-${String(day).padStart(2, "0")}`;
    revCum += monthInc[ds] ?? 0;
    costCum += monthCost[ds] ?? 0;
    projPoints.push({ label: String(day), revenue: revCum, cost: costCum, net: revCum - costCum });
  }
  const avgRev = todayDay > 0 ? revCum / todayDay : 0;
  const avgCost = todayDay > 0 ? costCum / todayDay : 0;
  for (let day = todayDay + 1; day <= daysInMonth; day++) {
    revCum += avgRev;
    costCum += avgCost;
    projPoints.push({ label: String(day), revenue: revCum, cost: costCum, net: revCum - costCum });
  }
  const projTodayIndex = Math.max(0, todayDay - 1);
  const projMonthEndNet = projPoints.length ? projPoints[projPoints.length - 1].net : 0;
  // breakeven = giorno in cui il netto cumulato RISALE sopra lo zero dopo
  // essere stato negativo (i costi anticipati vengono recuperati). Se il netto
  // non va mai in negativo, non c'è un breakeven da segnare.
  let breakevenIndex: number | null = null;
  let seenNeg = false;
  for (let i = 0; i < projPoints.length; i++) {
    if (projPoints[i].net < 0) seenNeg = true;
    else if (seenNeg) { breakevenIndex = i; break; }
  }

  const dailyDesc = [...daily].reverse();
  const hasData = monthly.length > 0 || daily.length > 0;

  const todayLabel = new Date(today + "T00:00:00").toLocaleDateString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const netRow = (b: string) => (
    <span className="brand-badge">
      <span className="chip">{b.slice(0, 2).toUpperCase()}</span>
      {b}
    </span>
  );

  // merge alert rule-based (lib/alerts) + insight aperti generati dagli agenti
  const combinedAlerts: Alert[] = [
    ...controlRoom.alerts,
    ...agentInsightsOpen.map((i) => ({
      severity: i.severity,
      title: i.title,
      detail: i.body ?? "",
    })),
  ];

  return (
    <div className="shell">
      <Sidebar active="Dashboard" />

      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>Panoramica</span>
            <span>/</span>
            <span className="cur">Dashboard</span>
          </div>
          <div className="topbar-right">
            <span className="update-chip">
              <span className="dot" /> Dati aggiornati in tempo reale
            </span>
            <DateRangePicker from={periodFrom} to={periodTo} basePath="/" hideAll align="right" />
            <SyncButton />
            <span className="date-chip">{todayLabel}</span>
          </div>
        </div>

        {/* ---- sala di controllo: alert, flussi, agenti, novità, chat ---- */}
        <section>
          <div className="control-grid">
            <div className="panel">
              <div className="panel-head">
                <h3>⚠ Alert</h3>
                <span className={`status-pill ${combinedAlerts.some((a) => a.severity !== "info") ? "ko" : "ok"}`}>
                  <span className="d" />
                  {combinedAlerts.length}
                </span>
              </div>
              {combinedAlerts.length === 0 ? (
                <p className="sim-note" style={{ margin: 0 }}>Nessun alert. Tutto regolare ✓</p>
              ) : (
                combinedAlerts.map((a, i) => (
                  <div className="alert-row" key={i}>
                    <div className="head-line">
                      <span className={`alert-sev ${a.severity}`}>{a.severity}</span>
                      <span style={{ color: "var(--ink)", fontSize: 13.5, fontWeight: 600 }}>{a.title}</span>
                    </div>
                    <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                      {a.detail}
                      {a.href && (
                        <>
                          {" "}
                          <Link href={a.href} style={{ color: "var(--accent)" }}>apri →</Link>
                        </>
                      )}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div>
              <div className="panel">
                <div className="panel-head"><h3>Stato flussi</h3></div>
                {controlRoom.flows.map((f) => (
                  <Link className="flow-row" href={f.href} key={f.name}>
                    <span className={f.ok ? "dot-ok" : "dot-ko"} />
                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>{f.name}</span>
                    <span style={{ fontSize: 11.5, color: "var(--ink-muted)", marginLeft: "auto", textAlign: "right" }}>{f.detail}</span>
                  </Link>
                ))}
              </div>
              <div className="panel" style={{ marginTop: 14 }}>
                <div className="panel-head"><h3>Novità</h3></div>
                {controlRoom.novita.length === 0 ? (
                  <p className="sim-note" style={{ margin: 0 }}>Nessuna novità recente.</p>
                ) : (
                  controlRoom.novita.map((nv, i) => (
                    <div key={i} style={{ display: "flex", gap: 10, padding: "6px 0", fontSize: 12.5, borderBottom: i < controlRoom.novita.length - 1 ? "1px solid var(--border)" : "none" }}>
                      <span style={{ color: "var(--ink-muted)", flex: "none" }}>
                        {new Date(nv.when).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}
                      </span>
                      <span style={{ color: "var(--ink-secondary)" }}>{nv.text}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <div className="panel">
                <div className="panel-head"><h3>Agenti AI</h3></div>
                <AgentsPanel runs={agentRuns} questionsOpen={questionsOpen} proposalsPending={proposalsPending} />
              </div>
              <div className="panel" style={{ marginTop: 14 }}>
                <div className="panel-head"><h3>Chiedi ai dati</h3></div>
                <ChatPanel />
              </div>
            </div>
          </div>
        </section>

        {loadError ? (
          <section>
            <div className="error-box">
              <strong>Errore di caricamento dati:</strong> {loadError}
            </div>
          </section>
        ) : !hasData ? (
          <section>
            <div className="empty">
              <strong>Nessun dato ancora.</strong> Il database è collegato ma
              non contiene ordini né spesa ads: appena parte l&apos;ingestione
              (backfill Shopify e sync Meta — Sessioni 2 e 3), i numeri
              compaiono qui da soli. Le view sono già attive e verificate.
            </div>
          </section>
        ) : (
          <>
            <div className="incassato-band">
              <div className="ib-main">
                <span className="ib-label">Incassato previsto · {periodLabel}</span>
                <span className="ib-value">{fmt(incassatoPrevisto)}</span>
              </div>
              <div className="ib-break">
                <span className="ib-chip">
                  <b>{fmt(incassatoReale)}</b> già incassato
                </span>
                <span className="ib-plus">+</span>
                <span className="ib-chip num-pred">
                  <b>{fmt(incassatoPendingPrev)}</b> stima COD in attesa
                </span>
                <span className="ib-note">proiezione al tasso di incasso storico</span>
              </div>
            </div>

            <div className="ticker">
              <div className="cell">
                <span className="k">Netto periodo</span>
                <span
                  className={`v ${
                    n(period.net_profit) >= 0 ? "up" : "down"
                  }`}
                >
                  {fmt(period.net_profit)}
                </span>
              </div>
              <div className="cell">
                <span className="k">Ordini periodo</span>
                <span className="v">{ordersThisMonth}</span>
              </div>
              <div className="cell">
                <span className="k">Fatturato periodo</span>
                <span className="v">{fmt(period.revenue)}</span>
              </div>
              <div className="cell">
                <span className="k">Consegna COD</span>
                <span className="v">
                  {deliveryRate === null
                    ? "—"
                    : `${deliveryRate.toFixed(0)}%`}
                </span>
              </div>
              <div className="cell">
                <span className="k">Giacenze</span>
                <span className={`v ${giacenzeThisMonth > 0 ? "down" : ""}`}>
                  {giacenzeThisMonth}
                </span>
              </div>
            </div>

            <div className="hero">
              <div className="greet">
                {greeting()} · ultimo dato {last ? dayLabel(last.date) : "—"}
              </div>
              <h1>Bentornato 👋</h1>
              <div className="hero-net">
                <span className="big">{fmt(period.net_profit)}</span>
                <Trend value={pct(n(period.net_profit), sumPrev((d) => n(d.net_profit)))} />
                <span className="greet">netto · {periodLabel}</span>
              </div>
            </div>

            <section>
              <div className="kpis">
                <div className="kpi" style={{ "--kpi-accent": "var(--series-1)" } as React.CSSProperties}>
                  <div className="head">
                    <span className="label">Fatturato</span>
                    <Trend value={pct(n(period.revenue), sumPrev((d) => n(d.revenue)))} />
                  </div>
                  <div className="value">{fmt(period.revenue)}</div>
                  <div className="detail">{ordersThisMonth} ordini nel periodo</div>
                  <Sparkline id="rev" color="var(--series-1)" data={spark((d) => n(d.revenue))} />
                </div>

                <div className="kpi" style={{ "--kpi-accent": "var(--accent-2)" } as React.CSSProperties}>
                  <div className="head">
                    <span className="label">Spesa ads</span>
                    <Trend value={pct(n(period.ad_spend), sumPrev((d) => n(d.ad_spend)))} />
                  </div>
                  <div className="value">{fmt(period.ad_spend)}</div>
                  <div className="detail">Meta · {periodLabel}</div>
                  <Sparkline id="ads" color="var(--accent-2)" data={spark((d) => n(d.ad_spend))} />
                </div>

                <div className="kpi" style={{ "--kpi-accent": "var(--series-2)" } as React.CSSProperties}>
                  <div className="head">
                    <span className="label">Costi</span>
                    <Trend value={pct(costiTotali, prevOk ? sumPrev((d) => n(d.ad_spend) + n(d.shipping) + n(d.giacenze_cost) + n(d.fees) + n(d.manual_costs)) : null)} />
                  </div>
                  <div className="value">{fmt(costiTotali)}</div>
                  <div className="cost-split">
                    <span>Logistica <b>{fmt(costiLogistica)}</b></span>
                    <span className="cs-sub">spedizioni {fmt(period.shipping)} · giacenze {fmt(period.giacenze_cost)}</span>
                    <span>Ads {fmt(period.ad_spend)} · Fee {fmt(period.fees)} · Fissi/varie {fmt(period.manual_costs)}</span>
                  </div>
                </div>

                <div className="kpi" style={{ "--kpi-accent": n(period.net_profit) >= 0 ? "var(--good)" : "var(--bad)" } as React.CSSProperties}>
                  <div className="head">
                    <span className="label">Netto</span>
                    <Trend value={pct(n(period.net_profit), sumPrev((d) => n(d.net_profit)))} />
                  </div>
                  <div
                    className="value"
                    style={{
                      color:
                        n(period.net_profit) >= 0
                          ? "var(--good)"
                          : "var(--bad)",
                    }}
                  >
                    {fmt(period.net_profit)}
                  </div>
                  <div className="detail">dopo tutti i costi</div>
                  <Sparkline
                    id="net"
                    color={n(period.net_profit) >= 0 ? "var(--good)" : "var(--bad)"}
                    data={spark((d) => n(d.net_profit))}
                  />
                </div>
              </div>
            </section>

            <section>
              <div className="grid-2">
                <div className="panel">
                  <div className="panel-head">
                    <h3>Valore pacchi per stato</h3>
                    <span className="panel-sub">{periodLabel}</span>
                  </div>
                  <ShipmentChart data={shipmentData} />
                  <div className="chart-legend">
                    <span className="item"><span className="dot" style={{ background: "var(--good)" }} />Consegnato</span>
                    <span className="item"><span className="dot" style={{ background: "#38bdf8" }} />Spedizione</span>
                    <span className="item"><span className="dot" style={{ background: "#7c8aa5" }} />Attesa</span>
                    <span className="item"><span className="dot" style={{ background: "#ffb454" }} />Giacenza</span>
                    <span className="item"><span className="dot" style={{ background: "#fb923c" }} />Reso</span>
                    <span className="item"><span className="dot" style={{ background: "var(--bad)" }} />Annullato</span>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-head">
                    <h3>Proiezione mese · {monthLabel(monthStart)}</h3>
                    <span className={`panel-sub ${projMonthEndNet >= 0 ? "pos" : "neg"}`}>
                      fine mese stimato <b>{fmt(projMonthEndNet)}</b>
                    </span>
                  </div>
                  <ProjectionChart
                    data={projPoints}
                    todayIndex={projTodayIndex}
                    breakevenIndex={breakevenIndex}
                  />
                  <div className="chart-legend">
                    <span className="item"><span className="dot" style={{ background: "var(--good)" }} />Ricavi</span>
                    <span className="item"><span className="dot" style={{ background: "#fb7185" }} />Costi</span>
                    <span className="item"><span className="dot" style={{ background: "var(--series-1)" }} />Netto</span>
                    <span className="item"><span className="be-line" />Breakeven</span>
                  </div>
                </div>
              </div>
            </section>

            <section>
              <h2>P&amp;L mensile</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Mese</th>
                      <th>Brand</th>
                      <th>Fatturato <span className="chev">⌄</span></th>
                      <th>Ads</th>
                      <th>Shipping</th>
                      <th>Giacenze</th>
                      <th>Fee</th>
                      <th>Manuali</th>
                      <th>Netto <span className="chev">⌄</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthly.map((m) => (
                      <tr key={`${m.brand}-${m.month}`}>
                        <td>{monthLabel(m.month)}</td>
                        <td>{netRow(m.brand)}</td>
                        <td>{fmt(m.revenue)}</td>
                        <td>{fmt(m.ad_spend)}</td>
                        <td>{fmt(m.shipping)}</td>
                        <td>{fmt(m.giacenze_cost)}</td>
                        <td>{fmt(m.fees)}</td>
                        <td>{fmt(m.manual_costs)}</td>
                        <NetCell value={m.net_profit} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section>
              <h2>Dettaglio giornaliero · ultimi 60 giorni</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Giorno</th>
                      <th>Ordini carta</th>
                      <th>Ordini COD</th>
                      <th>Consegnati</th>
                      <th>Annullati</th>
                      <th>Giacenze</th>
                      <th>Fatturato</th>
                      <th>Ads</th>
                      <th>Netto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailyDesc.map((d) => (
                      <tr key={`${d.brand}-${d.date}`}>
                        <td>{dayLabel(d.date)}</td>
                        <td>{n(d.orders_card)}</td>
                        <td>{n(d.orders_cod)}</td>
                        <td>{n(d.cod_delivered)}</td>
                        <td>{n(d.cod_cancelled)}</td>
                        <td>{n(d.cod_giacenze)}</td>
                        <td>{fmt(d.revenue)}</td>
                        <td>{fmt(d.ad_spend)}</td>
                        <NetCell value={d.net_profit} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
