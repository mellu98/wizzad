import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

// Sala di controllo: alert automatici, stato flussi e novità, calcolati LIVE
// da query (nessun valore scritto in tabella — coerente con la regola "solo
// view" del P&L, qui semplicemente non persistiamo nulla).

const n = (v: number | null | undefined) => Number(v ?? 0);

export type Alert = {
  severity: "info" | "warn" | "crit";
  title: string;
  detail: string;
  href?: string;
};

export type Flow = {
  name: string;
  ok: boolean;
  detail: string;
  href: string;
};

export type Nov = {
  when: string; // iso
  text: string;
};

export type ControlRoom = {
  alerts: Alert[];
  flows: Flow[];
  novita: Nov[];
};

function currentMonthStart(): string {
  const ym = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  return `${ym}-01`;
}

function todayRome(): Date {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return new Date(iso + "T00:00:00Z");
}

function daysAgo(date: Date, days: number): boolean {
  const diff = todayRome().getTime() - date.getTime();
  return diff < days * 86_400_000;
}

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const dateIt = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" });

export async function getControlRoom(): Promise<ControlRoom> {
  const BRAND = await brandAttivo();
  try {
    const supabase = getServerSupabase();
    const monthStart = currentMonthStart();

    const [
      widropRefsRes,
      widropMapRes,
      monthlyRes,
      giacenzaRes,
      adSpendLastRes,
      lastOrderRes,
      widropLastEventRes,
      widropCoverageRes,
      deliveredRecentRes,
      giacenzaRecentRes,
    ] = await Promise.all([
      supabase
        .from("widrop_events")
        .select("order_ref")
        .eq("brand", BRAND)
        .not("order_ref", "is", null)
        .limit(3000),
      supabase.from("widrop_order_map").select("widrop_id").eq("brand", BRAND).limit(3000),
      supabase.from("v_monthly_pnl").select("*").eq("brand", BRAND).eq("month", monthStart).maybeSingle(),
      supabase
        .from("orders")
        .select("cod_status")
        .eq("brand", BRAND)
        .eq("channel", "cod")
        .in("cod_status", ["delivered", "returned", "giacenza"]),
      supabase.from("ad_spend_daily").select("date").eq("brand", BRAND).order("date", { ascending: false }).limit(1),
      supabase.from("orders").select("created_at").eq("brand", BRAND).order("created_at", { ascending: false }).limit(1),
      supabase.from("widrop_events").select("received_at").eq("brand", BRAND).order("received_at", { ascending: false }).limit(1),
      supabase
        .from("widrop_events")
        .select("matched, received_at")
        .eq("brand", BRAND)
        .gte("received_at", new Date(Date.now() - 30 * 86_400_000).toISOString()),
      supabase
        .from("orders")
        .select("order_number, gross_total, cod_status_at")
        .eq("brand", BRAND)
        .eq("channel", "cod")
        .eq("cod_status", "delivered")
        .order("cod_status_at", { ascending: false })
        .limit(4),
      supabase
        .from("orders")
        .select("order_number, gross_total, cod_status_at")
        .eq("brand", BRAND)
        .eq("channel", "cod")
        .eq("cod_status", "giacenza")
        .order("cod_status_at", { ascending: false })
        .limit(4),
    ]);

    const alerts: Alert[] = [];

    // a. Ordini WiDrop non agganciati
    const refs = new Set(
      ((widropRefsRes.data as { order_ref: string }[] | null) ?? []).map((r) => r.order_ref)
    );
    const mapped = new Set(
      ((widropMapRes.data as { widrop_id: string }[] | null) ?? []).map((r) => r.widrop_id)
    );
    const unmatched = [...refs].filter((r) => !mapped.has(r));
    if (unmatched.length > 0) {
      alerts.push({
        severity: "warn",
        title: `${unmatched.length} ordini WiDrop non agganciati`,
        detail: "i loro esiti (giacenze incluse) non entrano nel P&L",
        href: "/integrazioni/widrop",
      });
    }

    // b/c. ROAS e netto del mese corrente
    const monthly = monthlyRes.data as {
      revenue: number | null;
      ad_spend: number | null;
      net_profit: number | null;
    } | null;
    if (monthly) {
      const revenue = n(monthly.revenue);
      const adSpend = n(monthly.ad_spend);
      if (adSpend > 0) {
        const roas = revenue / adSpend;
        if (roas < 1) {
          alerts.push({
            severity: "crit",
            title: `ROAS del mese sotto 1 (${roas.toFixed(2)}×)`,
            detail:
              "stai spendendo più di quanto incassi dal fatturato riconosciuto — parte è COD in attesa",
          });
        }
      }
      const net = n(monthly.net_profit);
      if (net < 0) {
        alerts.push({
          severity: "warn",
          title: `Netto mese negativo (−${eur.format(Math.abs(net))})`,
          detail: "normale se molti COD sono in viaggio: guarda l'incassato previsto",
        });
      }
    }

    // d. Tasso giacenza
    const risolti = (giacenzaRes.data as { cod_status: string }[] | null) ?? [];
    if (risolti.length > 0) {
      const giacenze = risolti.filter((r) => r.cod_status === "giacenza").length;
      const tasso = giacenze / risolti.length;
      if (tasso > 0.1) {
        alerts.push({
          severity: "warn",
          title: `Tasso giacenza ${(tasso * 100).toFixed(0)}% (sopra il 10%)`,
          detail: "le giacenze costano care — valuta conferma ordini via WhatsApp",
        });
      }
    }

    // e. Meta senza dati da >2 giorni
    const adSpendLast = (adSpendLastRes.data as { date: string }[] | null)?.[0]?.date ?? null;
    if (adSpendLast) {
      const lastDate = new Date(adSpendLast + "T00:00:00Z");
      if (!daysAgo(lastDate, 2)) {
        alerts.push({
          severity: "warn",
          title: `Spesa Meta ferma al ${dateIt(adSpendLast)}`,
          detail: "il connettore Meta Ads potrebbe essersi bloccato",
        });
      }
    }

    // f. Nessun ordine nelle ultime 24h
    const lastOrderAt = (lastOrderRes.data as { created_at: string }[] | null)?.[0]?.created_at ?? null;
    if (!lastOrderAt || !daysAgo(new Date(lastOrderAt), 1)) {
      alerts.push({
        severity: "info",
        title: "Nessun ordine nelle ultime 24 ore",
        detail: "controlla che Shopify e il traffico ads siano regolari",
      });
    }

    // ---- flussi ----
    const flows: Flow[] = [];

    flows.push({
      name: "Shopify",
      ok: Boolean(lastOrderAt && daysAgo(new Date(lastOrderAt), 2)),
      detail: lastOrderAt
        ? `ultimo ordine ${new Date(lastOrderAt).toLocaleString("it-IT", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}`
        : "nessun ordine ricevuto",
      href: "/integrazioni",
    });

    flows.push({
      name: "Meta Ads",
      ok: Boolean(adSpendLast && daysAgo(new Date(adSpendLast + "T00:00:00Z"), 2)),
      detail: adSpendLast ? `ultimo dato spesa ${dateIt(adSpendLast)}` : "nessun dato spesa",
      href: "/integrazioni",
    });

    const widropLastEventAt = (widropLastEventRes.data as { received_at: string }[] | null)?.[0]?.received_at ?? null;
    const coverageRows = (widropCoverageRes.data as { matched: boolean }[] | null) ?? [];
    const coveragePct =
      coverageRows.length > 0
        ? Math.round((coverageRows.filter((r) => r.matched).length / coverageRows.length) * 100)
        : null;
    flows.push({
      name: "WiDrop",
      ok: Boolean(widropLastEventAt && daysAgo(new Date(widropLastEventAt), 1)),
      detail:
        widropLastEventAt
          ? `ultimo evento ${new Date(widropLastEventAt).toLocaleString("it-IT", {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}` + (coveragePct !== null ? ` · copertura ${coveragePct}%` : "")
          : "nessun evento ricevuto",
      href: "/integrazioni/widrop",
    });

    const cronOk = (() => {
      const today = todayRome();
      const yesterday = new Date(today.getTime() - 86_400_000);
      const todayIso = today.toISOString().slice(0, 10);
      const yesterdayIso = yesterday.toISOString().slice(0, 10);
      return adSpendLast === todayIso || adSpendLast === yesterdayIso;
    })();
    flows.push({
      name: "Cron daily-sync",
      ok: cronOk,
      detail: cronOk ? "dato di ieri/oggi presente" : "manca il dato recente",
      href: "/integrazioni",
    });

    // ---- novità ----
    const novita: Nov[] = [];
    for (const r of (deliveredRecentRes.data as {
      order_number: string | null;
      gross_total: number | null;
      cod_status_at: string | null;
    }[] | null) ?? []) {
      if (!r.cod_status_at) continue;
      novita.push({
        when: r.cod_status_at,
        text: `Consegnato #${r.order_number ?? "?"} · ${eur.format(n(r.gross_total))}`,
      });
    }
    for (const r of (giacenzaRecentRes.data as {
      order_number: string | null;
      gross_total: number | null;
      cod_status_at: string | null;
    }[] | null) ?? []) {
      if (!r.cod_status_at) continue;
      novita.push({
        when: r.cod_status_at,
        text: `In giacenza #${r.order_number ?? "?"}`,
      });
    }
    if (widropLastEventAt) {
      novita.push({ when: widropLastEventAt, text: "Ultimo evento WiDrop ricevuto" });
    }
    novita.sort((a, b) => (a.when < b.when ? 1 : -1));

    return { alerts, flows, novita: novita.slice(0, 8) };
  } catch {
    return { alerts: [], flows: [], novita: [] };
  }
}
