"use client";

import { useState } from "react";

export type ShipmentPoint = {
  date: string;
  delivered: number;
  shipped: number;
  pending: number;
  giacenza: number;
  returned: number;
  cancelled: number;
};

// ordine di impilamento dal basso verso l'alto: i "persi" in basso, i "buoni" in alto
const SEGMENTS = [
  { key: "cancelled", label: "Annullato", color: "var(--bad)" },
  { key: "returned", label: "Reso", color: "#fb923c" },
  { key: "giacenza", label: "Giacenza", color: "#ffb454" },
  { key: "pending", label: "In attesa", color: "#7c8aa5" },
  { key: "shipped", label: "In spedizione", color: "#38bdf8" },
  { key: "delivered", label: "Consegnato", color: "var(--good)" },
] as const;

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });

function dayShort(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" });
}

function niceMax(v: number) {
  if (v <= 0) return 100;
  const step = Math.pow(10, Math.floor(Math.log10(v)));
  return Math.ceil(v / step) * step;
}

export default function ShipmentChart({ data }: { data: ShipmentPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);

  const W = 560;
  const H = 280;
  const P = { t: 14, r: 10, b: 30, l: 46 };

  const totals = data.map((d) => SEGMENTS.reduce((a, s) => a + (d[s.key] as number), 0));
  const maxTot = niceMax(Math.max(1, ...totals));
  const plotW = W - P.l - P.r;
  const plotH = H - P.t - P.b;
  const slot = plotW / Math.max(data.length, 1);
  const barW = Math.max(4, Math.min(22, slot * 0.55));

  const yv = (v: number) => (v / maxTot) * plotH;
  const ticks = Array.from({ length: 4 }, (_, i) => (maxTot / 4) * (i + 1));
  const labelEvery = Math.max(1, Math.ceil(data.length / 7));
  const h = hover !== null ? data[hover] : null;

  return (
    <div className="chart-wrap">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto", display: "block" }}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label="Valore per stato spedizione, per giorno"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={P.t + plotH - yv(t)} y2={P.t + plotH - yv(t)} stroke="var(--border)" strokeWidth={1} />
            <text x={P.l - 8} y={P.t + plotH - yv(t) + 4} textAnchor="end" fontSize={11} fill="var(--ink-muted)">
              {eur.format(t)}
            </text>
          </g>
        ))}
        <line x1={P.l} x2={W - P.r} y1={P.t + plotH} y2={P.t + plotH} stroke="var(--border)" strokeWidth={1} />

        {data.map((d, i) => {
          const cx = P.l + slot * i + slot / 2;
          const x0 = cx - barW / 2;
          let cursorY = P.t + plotH; // parte dal basso
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)} opacity={hover === null || hover === i ? 1 : 0.45}>
              <rect x={P.l + slot * i} y={P.t} width={slot} height={plotH} fill="transparent" />
              {SEGMENTS.map((s) => {
                const v = d[s.key] as number;
                if (v <= 0) return null;
                const hh = yv(v);
                cursorY -= hh;
                return <rect key={s.key} x={x0} y={cursorY} width={barW} height={hh} fill={s.color} />;
              })}
              {i % labelEvery === 0 && (
                <text x={cx} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--ink-muted)">
                  {dayShort(d.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hover !== null && h && (
        <div
          className="chart-tooltip"
          style={{
            left: `${((P.l + slot * hover + slot / 2) / W) * 100}%`,
            top: 0,
            transform: `translate(${hover > data.length / 2 ? "-108%" : "8%"}, 8px)`,
          }}
        >
          <div className="t-date">
            {new Date(h.date + "T00:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}
          </div>
          {[...SEGMENTS].reverse().map((s) => {
            const v = h[s.key] as number;
            if (v <= 0) return null;
            return (
              <div className="row" key={s.key}>
                <span className="dot" style={{ background: s.color }} />
                {s.label} <span className="v">{eur2.format(v)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
