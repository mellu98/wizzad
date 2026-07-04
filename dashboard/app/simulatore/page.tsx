"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Sidebar from "@/components/Sidebar";

// ============================================================
// Simulatore Cassa & Stock ONYX — logica di simulazione portata
// verbatim dall'app originale (modello invariato). Solo la UI è
// stata riscritta nello stile della piattaforma.
// ============================================================

const fmt = (n: number, d = 0) =>
  n.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d });
const eur = (n: number, d = 0) => fmt(n, d) + " €";

type Step = { day: number; adSpend: number };

interface P {
  days: number;
  startDow: number;
  initialStock: number;
  initialCash: number;
  adSpend: number;
  cpa: number;
  p1: number;
  p2: number;
  cardRate: number;
  canc: number;
  upRate: number;
  prod: number;
  fc: number;
  fcod: number;
  transit: number;
  rem: number;
  lead: number;
  safety: number;
  cover: number;
  steps: Step[];
}

function simulate(p: P) {
  const N = p.days,
    AHEAD = 60;
  let stock = p.initialStock,
    cash = p.initialCash;
  const cashIn = new Array(N + AHEAD).fill(0),
    cashOut = new Array(N + AHEAD).fill(0),
    shipQ = new Array(N + AHEAD).fill(0);
  const isWk = (d: number) => {
    const w = (p.startDow + d) % 7;
    return w >= 1 && w <= 5;
  };
  const nextWk = (d: number) => {
    let x = d;
    while (!isWk(x)) x++;
    return x;
  };
  const budgetAt = (d: number) => {
    let b = p.adSpend;
    for (const s of p.steps) if (d >= s.day) b = s.adSpend;
    return b;
  };
  const avgPc = (1 - p.upRate) * 1 + p.upRate * 2;
  const avgVal = (1 - p.upRate) * p.p1 + p.upRate * p.p2;

  let stockoutDay: number | null = null,
    minCash = Infinity,
    minCashDay = 0;
  let revenue = 0,
    adTot = 0,
    fulTot = 0,
    prodTot = 0;
  const restocks: { orderDay: number; arriveDay: number; qty: number; cost: number }[] = [];
  const arrivals: { day: number; qty: number }[] = [];
  let reorderPlaced = false;
  const log: { d: number; ad: number; stock: number; cash: number; in: number }[] = [];

  const dailyPiecesAt = (d: number) =>
    (budgetAt(d) / p.cpa) * (p.cardRate + (1 - p.cardRate) * (1 - p.canc)) * avgPc;

  for (let d = 0; d < N; d++) {
    const ad = budgetAt(d);
    adTot += ad;
    cash -= ad;
    const gross = ad / p.cpa,
      cardO = gross * p.cardRate,
      codO = gross * (1 - p.cardRate),
      codV = codO * (1 - p.canc);

    // CARD: incasso e fulfillment subito, spedizione prossimo gg lav.
    const cc = cardO * avgVal;
    cash += cc;
    revenue += cc;
    const cfu = cardO * p.fc;
    cash -= cfu;
    fulTot += cfu;
    shipQ[nextWk(d)] += cardO * avgPc;

    // COD: spedizione gg lav., venerdì metà a lunedì
    const sDay = nextWk(d),
      dow = (p.startDow + sDay) % 7;
    const sched = (sd: number, ord: number) => {
      let del = sd,
        t = p.transit;
      while (t > 0) {
        del++;
        if (isWk(del)) t--;
      }
      let col = del,
        r = p.rem;
      while (r > 0) {
        col++;
        if (isWk(col)) r--;
      }
      if (col < cashIn.length) {
        cashIn[col] += ord * avgVal;
        cashOut[col] += ord * p.fcod;
      }
    };
    if (dow === 5) {
      shipQ[sDay] += codV * avgPc * 0.5;
      const mon = nextWk(sDay + 1);
      shipQ[mon] += codV * avgPc * 0.5;
      sched(sDay, codV * 0.5);
      sched(mon, codV * 0.5);
    } else {
      shipQ[sDay] += codV * avgPc;
      sched(sDay, codV);
    }

    // spedizioni di oggi → consuma stock
    stock -= shipQ[d];
    if (stock <= 0 && stockoutDay === null) stockoutDay = d;

    // incassi/esborsi che cadono oggi
    cash += cashIn[d];
    revenue += cashIn[d];
    cash -= cashOut[d];
    fulTot += cashOut[d];

    // arrivi restock
    for (const a of arrivals) if (a.day === d) stock += a.qty;

    // riordino
    const dp = dailyPiecesAt(d),
      reorderPt = dp * p.lead * p.safety;
    if (stock <= reorderPt && !reorderPlaced && stock > 0) {
      const fb = budgetAt(Math.min(N - 1, d + p.lead + p.cover));
      const fd =
        (fb / p.cpa) * (p.cardRate + (1 - p.cardRate) * (1 - p.canc)) * avgPc;
      const qty = Math.ceil((fd * (p.lead + p.cover)) / 10) * 10;
      const cost = qty * p.prod;
      cash -= cost;
      prodTot += cost;
      arrivals.push({ day: d + p.lead, qty });
      restocks.push({ orderDay: d, arriveDay: d + p.lead, qty, cost });
      reorderPlaced = true;
    }
    if (reorderPlaced && arrivals.every((a) => a.day <= d)) reorderPlaced = false;

    if (cash < minCash) {
      minCash = cash;
      minCashDay = d;
    }
    log.push({ d, ad, stock, cash, in: cashIn[d] });
  }
  // surplus a regime (budget al tetto)
  const capB = budgetAt(N - 1);
  const gO = capB / p.cpa,
    regIn = gO * p.cardRate * avgVal + gO * (1 - p.cardRate) * (1 - p.canc) * avgVal;
  const regFul = gO * p.cardRate * p.fc + gO * (1 - p.cardRate) * (1 - p.canc) * p.fcod;
  const surplus = regIn - capB - regFul;
  // margine per ordine COD consegnato
  const codMargin = p.p1 - p.cpa / (1 - p.canc) - p.prod - p.fcod;

  return {
    log,
    restocks,
    stockoutDay,
    minCash,
    minCashDay,
    surplus,
    codMargin,
    revenue,
    adTot,
    fulTot,
    prodTot,
    gp: revenue - adTot - fulTot - prodTot,
    finalCash: cash,
    finalStock: stock,
    avgPc,
    avgVal,
  };
}

type SimResult = ReturnType<typeof simulate>;

// ---------- config sliders ----------

type Slider = {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  disp: (v: number) => string;
};

const GROUPS: { title: string; sliders: Slider[] }[] = [
  {
    title: "Acquisizione",
    sliders: [
      { key: "ad", label: "Budget ADS iniziale", min: 30, max: 500, step: 5, disp: (v) => fmt(v) + " €/g" },
      { key: "cpa", label: "CPA media", min: 3, max: 15, step: 0.5, disp: (v) => fmt(v, 1) + " €" },
      { key: "card", label: "% pagamenti carta", min: 0, max: 30, step: 1, disp: (v) => v + " %" },
      { key: "canc", label: "% COD annullati", min: 0, max: 35, step: 1, disp: (v) => v + " %" },
      { key: "up", label: "% ordini con upsell (2pz)", min: 0, max: 40, step: 1, disp: (v) => v + " %" },
    ],
  },
  {
    title: "Margini",
    sliders: [
      { key: "p1", label: "Prezzo 1pz", min: 29.9, max: 69.9, step: 1, disp: (v) => fmt(v, 2) + " €" },
      { key: "p2", label: "Prezzo upsell 2pz", min: 49.9, max: 99.9, step: 0.05, disp: (v) => fmt(v, 2) + " €" },
      { key: "prod", label: "Costo prodotto /pz", min: 1, max: 8, step: 0.25, disp: (v) => fmt(v, 2) + " €" },
      { key: "fc", label: "Fulfillment carta", min: 3, max: 12, step: 0.1, disp: (v) => fmt(v, 2) + " €" },
      { key: "fcod", label: "Fulfillment COD", min: 4, max: 16, step: 0.1, disp: (v) => fmt(v, 2) + " €" },
    ],
  },
  {
    title: "Tempi & logistica",
    sliders: [
      { key: "tr", label: "Ordine → consegna (gg lav.)", min: 2, max: 8, step: 1, disp: (v) => v + " g" },
      { key: "rem", label: "Sblocco contrassegno (gg lav.)", min: 1, max: 6, step: 1, disp: (v) => v + " g" },
      { key: "lead", label: "Lead time restock", min: 7, max: 30, step: 1, disp: (v) => v + " g" },
    ],
  },
  {
    title: "Capitale & scaling",
    sliders: [
      { key: "stk", label: "Stock iniziale", min: 100, max: 1500, step: 20, disp: (v) => fmt(v) + " pz" },
      { key: "cash", label: "Cassa di partenza", min: 0, max: 6000, step: 100, disp: (v) => fmt(v) + " €" },
      { key: "step", label: "Scalino budget ogni 14g", min: 0, max: 120, step: 5, disp: (v) => "+" + v + " €/g" },
      { key: "cap", label: "Tetto budget ADS", min: 70, max: 800, step: 10, disp: (v) => fmt(v) + " €/g" },
    ],
  },
];

const DEFAULTS: Record<string, number> = {
  ad: 70, cpa: 8, card: 8, canc: 15, up: 10,
  p1: 44.9, p2: 67.35, prod: 2, fc: 6.7, fcod: 9.1,
  tr: 4, rem: 3, lead: 15,
  stk: 400, cash: 1000, step: 35, cap: 280,
};

function readParams(s: Record<string, number>): P {
  const ad = s.ad, step = s.step, cap = s.cap;
  const steps: Step[] = [];
  for (let i = 1; i <= 8; i++) {
    const day = i * 14;
    const b = Math.min(cap, ad + step * i);
    steps.push({ day, adSpend: b });
    if (b >= cap) break;
  }
  return {
    days: 90, startDow: 1,
    initialStock: s.stk, initialCash: s.cash,
    adSpend: ad, cpa: s.cpa, p1: s.p1, p2: s.p2,
    cardRate: s.card / 100, canc: s.canc / 100, upRate: s.up / 100,
    prod: s.prod, fc: s.fc, fcod: s.fcod,
    transit: s.tr, rem: s.rem, lead: s.lead,
    safety: 1.6, cover: 28, steps,
  };
}

// ---------- canvas ----------

function draw(cv: HTMLCanvasElement, r: SimResult, p: P) {
  const dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth,
    H = 300;
  cv.width = W * dpr;
  cv.height = H * dpr;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  const padL = 46, padR = 46, padT = 14, padB = 22, n = r.log.length;
  const x = (i: number) => padL + ((W - padL - padR) * i) / (n - 1);
  const cashVals = r.log.map((e) => e.cash),
    stkVals = r.log.map((e) => e.stock),
    adVals = r.log.map((e) => e.ad);
  const cMin = Math.min(0, ...cashVals),
    cMax = Math.max(...cashVals, 100);
  const yC = (v: number) => padT + (H - padT - padB) * (1 - (v - cMin) / (cMax - cMin));
  const sMax = Math.max(...stkVals, 10);
  const yS = (v: number) => padT + (H - padT - padB) * (1 - Math.max(0, v) / sMax);
  const aMax = Math.max(...adVals, 10);
  const yA = (v: number) => padT + (H - padT - padB) * (1 - v / aMax);

  ctx.strokeStyle = "#1c2740";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, yC(0));
  ctx.lineTo(W - padR, yC(0));
  ctx.stroke();
  ctx.fillStyle = "#62626f";
  ctx.font = "10px ui-sans-serif, system-ui";
  ctx.textAlign = "right";
  ctx.fillText("0€", padL - 6, yC(0) + 3);
  ctx.fillText(Math.round(cMax / 1000) + "k", padL - 6, yC(cMax) + 8);
  ctx.textAlign = "left";
  ctx.fillStyle = "#a78bfa";
  ctx.fillText(Math.round(sMax) + "pz", W - padR + 6, yS(sMax) + 8);
  ctx.fillStyle = "#62626f";
  ctx.textAlign = "center";
  for (let d = 0; d < n; d += 14) ctx.fillText("g" + d, x(d), H - 6);

  // ad line (step)
  ctx.strokeStyle = "#5b9bff";
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  r.log.forEach((e, i) => {
    const xx = x(i), yy = yA(e.ad);
    i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
  });
  ctx.stroke();
  ctx.globalAlpha = 1;
  // stock
  ctx.strokeStyle = "#a78bfa";
  ctx.lineWidth = 2;
  ctx.beginPath();
  r.log.forEach((e, i) => {
    const xx = x(i), yy = yS(e.stock);
    i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
  });
  ctx.stroke();
  // cash
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  r.log.forEach((e, i) => {
    const xx = x(i), yy = yC(e.cash);
    i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
  });
  ctx.stroke();
  // restock arrivals
  r.restocks.forEach((rs) => {
    if (rs.arriveDay < n) {
      const xx = x(rs.arriveDay);
      ctx.fillStyle = "#ffb454";
      ctx.beginPath();
      ctx.moveTo(xx, padT + 2);
      ctx.lineTo(xx - 4, padT + 10);
      ctx.lineTo(xx + 4, padT + 10);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,180,84,.25)";
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(xx, padT);
      ctx.lineTo(xx, H - padB);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  });
  // step markers
  p.steps.forEach((s) => {
    if (s.day < n) {
      const xx = x(s.day);
      ctx.fillStyle = "#34d399";
      ctx.fillRect(xx - 1, H - padB - 4, 2, 4);
    }
  });
  // stockout flag
  if (r.stockoutDay !== null) {
    const xx = x(r.stockoutDay);
    ctx.strokeStyle = "#fb7185";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(xx, padT);
    ctx.lineTo(xx, H - padB);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export default function Simulatore() {
  const [s, setS] = useState<Record<string, number>>(DEFAULTS);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const p = useMemo(() => readParams(s), [s]);
  const r = useMemo(() => simulate(p), [p]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const redraw = () => draw(cv, r, p);
    redraw();
    window.addEventListener("resize", redraw);
    return () => window.removeEventListener("resize", redraw);
  }, [r, p]);

  const set = (k: string, v: number) => setS((prev) => ({ ...prev, [k]: v }));

  const sustainable = r.stockoutDay === null && r.minCash >= 0;

  return (
    <div className="shell">
      <Sidebar active="Simulatore" />
      <main className="main sim">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>Strumenti</span>
            <span>/</span>
            <span className="cur">Simulatore</span>
          </div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">Analisi preventiva · orizzonte 90 giorni</div>
          <h1 style={{ fontSize: 26 }}>
            Quanto stock e quanta cassa servono per scalare senza rompersi
          </h1>
          <p className="sim-note" style={{ maxWidth: 720, marginTop: 8 }}>
            Simulazione giorno-per-giorno: ordini COD + carta, ritardo incasso
            contrassegno, spedizioni solo lun–ven, lead time restock. Muovi le
            leve e leggi runway, cassa minima e piano restock.
          </p>
        </div>

        <div className="sim-grid">
          {/* CONTROLLI */}
          <div className="panel sim-ctrl">
            {GROUPS.map((g) => (
              <div key={g.title}>
                <h4>{g.title}</h4>
                {g.sliders.map((sl) => (
                  <div key={sl.key} className="sim-field">
                    <label>
                      {sl.label}
                      <span className="val">{sl.disp(s[sl.key])}</span>
                    </label>
                    <input
                      type="range"
                      min={sl.min}
                      max={sl.max}
                      step={sl.step}
                      value={s[sl.key]}
                      onChange={(e) => set(sl.key, +e.target.value)}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* OUTPUT */}
          <div>
            <div className={`verdict ${sustainable ? "ok" : "bad"}`}>
              {sustainable ? (
                <>
                  <span className="ico">OK</span>
                  <div>
                    Sostenibile: non finisci mai lo stock e la cassa resta
                    positiva. A regime generi{" "}
                    <b className="sim-mono" style={{ color: "var(--good)" }}>
                      {eur(Math.round(r.surplus))}/giorno
                    </b>{" "}
                    da reinvestire in stock + budget.
                  </div>
                </>
              ) : r.stockoutDay !== null ? (
                <>
                  <span className="ico">STOP</span>
                  <div>
                    Finisci lo stock al{" "}
                    <b className="sim-mono" style={{ color: "var(--bad)" }}>
                      giorno {r.stockoutDay}
                    </b>
                    : lo scalino corre più veloce del lead time restock (
                    {p.lead}g). Riduci lo scalino, anticipa il riordino o parti
                    con più stock.
                  </div>
                </>
              ) : (
                <>
                  <span className="ico">!</span>
                  <div>
                    La cassa va sottozero ({eur(Math.round(r.minCash))} al giorno{" "}
                    {r.minCashDay}): servono{" "}
                    <b className="sim-mono" style={{ color: "var(--warn, #ffb454)" }}>
                      {eur(Math.ceil(-r.minCash / 100) * 100)}
                    </b>{" "}
                    di cuscinetto in più alla partenza.
                  </div>
                </>
              )}
            </div>

            <div className="sim-kpis">
              <div className="sim-kpi">
                <div className="lab">
                  <span className="dot" style={{ background: "var(--bad)" }} />
                  Stockout
                </div>
                <div
                  className="num"
                  style={{ color: r.stockoutDay === null ? "var(--good)" : "var(--bad)" }}
                >
                  {r.stockoutDay === null ? "mai" : "g" + r.stockoutDay}
                </div>
                <div className="note">
                  {r.stockoutDay === null ? "restock in tempo" : "stock finito!"}
                </div>
              </div>
              <div className="sim-kpi">
                <div className="lab">
                  <span className="dot" style={{ background: "#5b9bff" }} />
                  Cassa minima
                </div>
                <div
                  className="num"
                  style={{ color: r.minCash < 0 ? "#ffb454" : "var(--good)" }}
                >
                  {eur(Math.round(r.minCash))}
                </div>
                <div className="note">
                  {r.minCash < 0 ? "serve buffer giorno " + r.minCashDay : "mai sottozero"}
                </div>
              </div>
              <div className="sim-kpi">
                <div className="lab">
                  <span className="dot" style={{ background: "var(--good)" }} />
                  Surplus/giorno*
                </div>
                <div
                  className="num"
                  style={{ color: r.surplus > 0 ? "var(--good)" : "var(--bad)" }}
                >
                  +{eur(Math.round(r.surplus))}
                </div>
                <div className="note">a regime, budget pieno</div>
              </div>
              <div className="sim-kpi">
                <div className="lab">
                  <span className="dot" style={{ background: "var(--series-1)" }} />
                  Margine /ordine COD
                </div>
                <div
                  className="num"
                  style={{ color: r.codMargin > 0 ? "var(--good)" : "var(--bad)" }}
                >
                  {eur(r.codMargin, 1)}
                </div>
                <div className="note">netto, post-resi</div>
              </div>
            </div>

            <div className="panel" style={{ padding: "16px 16px 6px" }}>
              <div className="sim-legend">
                <span>
                  <i style={{ background: "var(--good)" }} />
                  Cassa €
                </span>
                <span>
                  <i style={{ background: "#a78bfa" }} />
                  Stock pz
                </span>
                <span>
                  <i style={{ background: "#5b9bff" }} />
                  Budget ADS €/g
                </span>
                <span style={{ color: "#ffb454" }}>▲ arrivo restock</span>
                <span style={{ color: "var(--good)" }}>↑ scalino budget</span>
              </div>
              <canvas ref={canvasRef} height={300} style={{ width: "100%", display: "block" }} />
            </div>

            <h2 style={{ marginTop: 22 }}>Piano restock (ordini automatici)</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Ordini il giorno</th>
                    <th>Arriva il giorno</th>
                    <th>Pezzi</th>
                    <th>Esborso</th>
                    <th>Copre fino a ~</th>
                  </tr>
                </thead>
                <tbody>
                  {r.restocks.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", color: "var(--ink-muted)" }}>
                        Nessun riordino nei 90g con questo stock iniziale
                      </td>
                    </tr>
                  ) : (
                    r.restocks.map((rs, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td>g{rs.orderDay}</td>
                        <td>g{rs.arriveDay}</td>
                        <td>{fmt(rs.qty)} pz</td>
                        <td>{eur(rs.cost)}</td>
                        <td>
                          {i < r.restocks.length - 1
                            ? "g" + r.restocks[i + 1].orderDay
                            : "oltre g90"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid-2" style={{ marginTop: 22 }}>
              <div className="panel">
                <h2 style={{ marginTop: 0 }}>Conto economico del periodo (90g)</h2>
                <table>
                  <tbody>
                    <PeRow l="Ricavi incassati" v={eur(Math.round(r.revenue))} c="var(--good)" />
                    <PeRow l="− ADS" v={"−" + eur(Math.round(r.adTot))} c="#5b9bff" />
                    <PeRow l="− Fulfillment (carta+COD)" v={"−" + eur(Math.round(r.fulTot))} c="var(--ink-secondary)" />
                    <PeRow l="− Acquisti stock" v={"−" + eur(Math.round(r.prodTot))} c="#a78bfa" />
                    <PeRow l="= Profitto lordo 90g" v={eur(Math.round(r.gp))} c={r.gp > 0 ? "var(--good)" : "var(--bad)"} bold />
                    <PeRow l="Cassa finale a g90" v={eur(Math.round(r.finalCash))} c="var(--ink)" />
                    <PeRow l="Stock finale a g90" v={fmt(Math.round(r.finalStock)) + " pz"} c="var(--ink)" />
                  </tbody>
                </table>
              </div>
              <div className="panel">
                <h2 style={{ marginTop: 0 }}>Come leggerlo</h2>
                <p className="sim-note">
                  Il <b>collo di bottiglia non è il margine</b> (ottimo:{" "}
                  {eur(r.codMargin, 1)}/ordine COD) ma due tempi: il{" "}
                  <b>contrassegno incassa ~{p.transit + p.rem}gg lavorativi dopo l&apos;ordine</b> e
                  lo <b>stock arriva {p.lead}gg dopo</b>. Per questo conviene scalare{" "}
                  <b>a scalino lineare</b> (+{s.step}€/g ogni 14g), non raddoppiare: il
                  raddoppio brucia lo stock prima che il restock arrivi. Alza lo
                  &quot;Scalino&quot; finché non vedi comparire lo stockout — quello è il
                  tuo ritmo massimo sicuro.
                </p>
              </div>
            </div>

            <p className="sim-foot">
              *Surplus/giorno = incasso medio giornaliero a regime − ADS −
              fulfillment, escluso esborso restock (lumpy). Il modello ignora le
              giacenze/resi a magazzino: i pezzi degli ordini annullati sono
              trattati come persi, quindi è la versione <b>prudente</b> sul
              consumo di stock. Regola di Venerdì: metà degli ordini slitta a
              lunedì.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

function PeRow({ l, v, c, bold }: { l: string; v: string; c: string; bold?: boolean }) {
  return (
    <tr>
      <td style={{ fontWeight: bold ? 700 : undefined }}>{l}</td>
      <td style={{ color: c, fontWeight: bold ? 700 : undefined }}>{v}</td>
    </tr>
  );
}
