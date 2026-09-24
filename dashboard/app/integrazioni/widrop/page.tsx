import Sidebar from "@/components/Sidebar";
import WidropImport from "./WidropImport";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import ChiaveConnettore from "@/components/ChiaveConnettore";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const n = (v: number | null | undefined) => Number(v ?? 0);
const fmt = (v: number | null | undefined) => eur.format(n(v));

const STATI: { key: string; label: string; color: string }[] = [
  { key: "delivered", label: "Consegnato", color: "var(--good)" },
  { key: "shipped", label: "In spedizione", color: "#38bdf8" },
  { key: "pending", label: "In attesa", color: "#7c8aa5" },
  { key: "giacenza", label: "Giacenza", color: "#ffb454" },
  { key: "returned", label: "Reso", color: "#fb923c" },
  { key: "cancelled", label: "Annullato", color: "var(--bad)" },
];

function dayShort(iso: string) {
  return new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default async function WidropPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let error: string | null = null;
  let cod: { cod_status: string | null; gross_total: number }[] = [];
  let rate = 0;
  let giacenzaCost = 0;
  let eventsTot = 0;
  let eventsMatched = 0;
  let lastEvent: string | null = null;
  let unmatched: { widrop_id: string; ultimo_stato: string | null; eventi: number; ultimo: string }[] = [];

  try {
    const [c, r, gc, ev, evm, evl, evrows, mapRows] = await Promise.all([
      supabase.from("orders").select("cod_status, gross_total").eq("brand", BRAND).eq("channel", "cod"),
      supabase.from("v_cod_collection_rate").select("rate").eq("brand", BRAND).maybeSingle(),
      supabase.from("v_monthly_pnl").select("giacenze_cost").eq("brand", BRAND),
      supabase.from("widrop_events").select("*", { count: "exact", head: true }).eq("brand", BRAND),
      supabase.from("widrop_events").select("*", { count: "exact", head: true }).eq("brand", BRAND).eq("matched", true),
      supabase.from("widrop_events").select("received_at").eq("brand", BRAND).order("received_at", { ascending: false }).limit(1),
      supabase.from("widrop_events").select("order_ref, raw_status, received_at").eq("brand", BRAND).not("order_ref", "is", null).order("received_at", { ascending: false }).limit(3000),
      supabase.from("widrop_order_map").select("widrop_id").eq("brand", BRAND),
    ]);
    if (c.error) throw c.error;
    cod = (c.data as typeof cod) ?? [];
    rate = n((r.data as { rate: number } | null)?.rate);
    giacenzaCost = ((gc.data as { giacenze_cost: number }[]) ?? []).reduce((a, x) => a + n(x.giacenze_cost), 0);
    eventsTot = ev.count ?? 0;
    eventsMatched = evm.count ?? 0;
    lastEvent = evl.data?.[0]?.received_at ?? null;

    const inMap = new Set(((mapRows.data ?? []) as { widrop_id: string }[]).map((m) => m.widrop_id));
    const byId = new Map<string, { widrop_id: string; ultimo_stato: string | null; eventi: number; ultimo: string }>();
    for (const e of ((evrows.data ?? []) as { order_ref: string; raw_status: string | null; received_at: string }[])) {
      if (inMap.has(e.order_ref)) continue;
      const cur = byId.get(e.order_ref);
      if (!cur) byId.set(e.order_ref, { widrop_id: e.order_ref, ultimo_stato: e.raw_status, eventi: 1, ultimo: e.received_at });
      else { cur.eventi++; if (!cur.ultimo_stato && e.raw_status) cur.ultimo_stato = e.raw_status; }
    }
    unmatched = [...byId.values()].sort((a, b) => b.ultimo.localeCompare(a.ultimo));
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  const codTot = cod.length;
  const cnt = (k: string) => cod.filter((r) => (r.cod_status ?? "pending") === k).length;
  const val = (k: string) => cod.filter((r) => (r.cod_status ?? "pending") === k).reduce((a, r) => a + n(r.gross_total), 0);
  const resolved = cnt("delivered") + cnt("returned") + cnt("giacenza");
  const deliveryRate = resolved > 0 ? (cnt("delivered") / resolved) * 100 : null;
  const giacenzaRate = resolved > 0 ? (cnt("giacenza") / resolved) * 100 : null;
  const mappedPct = eventsTot > 0 ? Math.round((eventsMatched / eventsTot) * 100) : 0;

  return (
    <div className="shell">
      <Sidebar active="Integrazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Integrazioni</span><span>/</span><span className="cur">WiDrop</span>
          </div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">📦 Esiti spedizioni COD · consegne e giacenze</div>
          <h1 style={{ fontSize: 24 }}>WiDrop</h1>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--good)" }}>
                  <div className="head"><span className="label">Tasso di consegna</span></div>
                  <div className="value">{deliveryRate != null ? `${deliveryRate.toFixed(0)}%` : "—"}</div>
                  <div className="detail">su {resolved} COD risolti · incasso {(rate * 100).toFixed(0)}%</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "#ffb454" }}>
                  <div className="head"><span className="label">Giacenze</span></div>
                  <div className="value">{cnt("giacenza")}</div>
                  <div className="detail">{giacenzaRate != null ? `${giacenzaRate.toFixed(0)}% dei risolti` : ""} · costo {fmt(giacenzaCost)}</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "#38bdf8" }}>
                  <div className="head"><span className="label">In viaggio</span></div>
                  <div className="value">{cnt("pending") + cnt("shipped")}</div>
                  <div className="detail">{fmt(val("pending") + val("shipped"))} in attesa di esito</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: unmatched.length ? "var(--bad)" : "var(--good)" }}>
                  <div className="head"><span className="label">Copertura webhook</span></div>
                  <div className="value">{mappedPct}%</div>
                  <div className="detail">{unmatched.length} ordini non agganciati</div>
                </div>
              </div>
            </section>

            <section>
              <div className="panel">
                <div className="panel-head"><h3>Funnel COD (numero e valore)</h3></div>
                <div className="table-wrap" style={{ border: "none", background: "transparent" }}>
                  <table>
                    <thead><tr><th>Stato</th><th>Ordini</th><th>% sul totale</th><th>Valore €</th></tr></thead>
                    <tbody>
                      {STATI.map((s) => (
                        <tr key={s.key}>
                          <td><span className="st" style={{ color: s.color, background: "transparent" }}>● {s.label}</span></td>
                          <td>{cnt(s.key)}</td>
                          <td>{codTot ? Math.round((cnt(s.key) / codTot) * 100) : 0}%</td>
                          <td>{fmt(val(s.key))}</td>
                        </tr>
                      ))}
                      <tr style={{ fontWeight: 700 }}>
                        <td>TOTALE COD</td><td>{codTot}</td><td>100%</td>
                        <td>{fmt(cod.reduce((a, r) => a + n(r.gross_total), 0))}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <section>
              <div className="panel">
                <div className="panel-head"><h3>Importa file WiDrop (auto-aggancio)</h3></div>
                <p className="sim-note" style={{ marginTop: 0, marginBottom: 10 }}>
                  Incolla o carica un export/lista WiDrop con numero ordine e
                  nome/telefono: gli ordini vengono agganciati in automatico e
                  gli esiti già ricevuti applicati subito al P&amp;L.
                </p>
                <WidropImport />
              </div>
            </section>

            <section>
              <div className="panel">
                <div className="panel-head">
                  <h3>Eventi non agganciati</h3>
                  <span className={`status-pill ${unmatched.length ? "ko" : "ok"}`}><span className="d" />{unmatched.length}</span>
                </div>
                <p className="sim-note" style={{ marginTop: 0, marginBottom: 12 }}>
                  Ordini per cui WiDrop invia esiti ma il numero non è in mappa: i
                  loro stati (giacenze incluse) non entrano nel P&amp;L. Questo è il
                  punto da automatizzare — vedi nota sotto.
                </p>
                {unmatched.length === 0 ? (
                  <p className="sim-note" style={{ margin: 0 }}>Tutti gli eventi sono agganciati. ✓</p>
                ) : (
                  <div className="table-wrap" style={{ border: "none", background: "transparent" }}>
                    <table>
                      <thead><tr><th>N° WiDrop</th><th>Ultimo stato</th><th>Eventi</th><th>Ultimo</th></tr></thead>
                      <tbody>
                        {unmatched.slice(0, 30).map((u) => (
                          <tr key={u.widrop_id}>
                            <td style={{ fontFamily: "ui-monospace, monospace" }}>{u.widrop_id}</td>
                            <td>{u.ultimo_stato ?? "—"}</td>
                            <td>{u.eventi}</td>
                            <td>{dayShort(u.ultimo)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="sim-note" style={{ marginTop: 10 }}>
                  <b>Stato integrazione:</b> {eventsTot} eventi ricevuti · ultimo{" "}
                  {lastEvent ? dayShort(lastEvent) : "—"}. L&apos;aggancio ora è
                  automatico: via telefono/nome sul webhook (quando il payload li
                  contiene) oppure con l&apos;importer qui sopra. Gli ordini
                  elencati sono quelli ancora scoperti.
                </p>
              </div>
            </section>
          </>
        )}
        <section style={{ marginTop: 22, maxWidth: 600 }}>
          {/* La chiave si cambia QUI, non solo dalla pagina generale:
              la configurazione sta dove sta il monitoraggio. */}
          <ChiaveConnettore id="widrop" />
        </section>
      </main>
    </div>
  );
}
