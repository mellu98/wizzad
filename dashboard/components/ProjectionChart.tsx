"use client";

import { useRef, useState } from "react";

export type ProjPoint = {
  label: string; // "1", "2", ...
  revenue: number; // cumulato ricavi (incassato previsto)
  cost: number; // cumulato costi
  net: number; // revenue - cost
};

const eur0 = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });

const C_REV = "var(--good)";
const C_COST = "#fb7185";
const C_NET = "var(--series-1)";

function niceTicks(lo: number, hi: number, n = 4): number[] {
  const span = hi - lo || 1;
  const step = Math.pow(10, Math.floor(Math.log10(span / n)));
  const err = span / n / step;
  const mult = err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
  const s = mult * step;
  const start = Math.ceil(lo / s) * s;
  const out: number[] = [];
  for (let v = start; v <= hi + 1e-9; v += s) out.push(v);
  return out;
}

export default function ProjectionChart({
  data,
  todayIndex,
  breakevenIndex,
}: {
  data: ProjPoint[];
  todayIndex: number;
  breakevenIndex: number | null;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const W = 760;
  const H = 280;
  const P = { t: 16, r: 16, b: 30, l: 56 };

  const vals = data.flatMap((d) => [d.revenue, d.cost, d.net]);
  const lo = Math.min(0, ...vals);
  const hi = Math.max(10, ...vals);
  const pad = (hi - lo) * 0.08;
  const yLo = lo - (lo < 0 ? pad : 0);
  const yHi = hi + pad;

  const x = (i: number) => P.l + (i / Math.max(data.length - 1, 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - yLo) / (yHi - yLo)) * (H - P.t - P.b);
  const ticks = niceTicks(yLo, yHi);
  const labelEvery = Math.max(1, Math.ceil(data.length / 10));

  // path spezzato: solido fino a oggi, tratteggiato (proiezione) dopo
  const line = (sel: (d: ProjPoint) => number, from: number, to: number) => {
    let d = "";
    for (let i = from; i <= to; i++) {
      if (i < 0 || i >= data.length) continue;
      d += `${d ? " L" : "M"} ${x(i)} ${y(sel(data[i]))}`;
    }
    return d;
  };
  const ti = Math.min(Math.max(todayIndex, 0), data.length - 1);

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || data.length === 0) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - P.l) / (W - P.l - P.r)) * Math.max(data.length - 1, 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  }

  const h = hover !== null ? data[hover] : null;
  const hx = hover !== null ? x(hover) : 0;
  const y0 = y(0);

  return (
    <div className="chart-wrap">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto", display: "block" }}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label="Proiezione mensile di ricavi, costi e netto"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
            <text x={P.l - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--ink-muted)">
              {eur0.format(t)}
            </text>
          </g>
        ))}
        {/* linea zero marcata */}
        <line x1={P.l} x2={W - P.r} y1={y0} y2={y0} stroke="var(--ink-muted)" strokeWidth={1} strokeDasharray="2 3" opacity={0.5} />

        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--ink-muted)">
              {d.label}
            </text>
          ) : null
        )}

        {/* marker oggi */}
        <line x1={x(ti)} x2={x(ti)} y1={P.t + 2} y2={H - P.b} stroke="var(--ink-secondary)" strokeWidth={1} opacity={0.5} />
        <text
          x={Math.min(x(ti), W - P.r - 2)}
          y={H - P.b + 14}
          textAnchor="middle"
          fontSize={10}
          fill="var(--ink-secondary)"
        >
          oggi
        </text>

        {/* breakeven */}
        {breakevenIndex !== null && breakevenIndex >= 0 && breakevenIndex < data.length && (
          <g>
            <line x1={x(breakevenIndex)} x2={x(breakevenIndex)} y1={P.t + 2} y2={H - P.b} stroke="#ffb454" strokeWidth={1.2} strokeDasharray="4 3" />
            <text
              x={x(breakevenIndex)}
              y={P.t - 3}
              textAnchor={breakevenIndex < 2 ? "start" : breakevenIndex > data.length - 3 ? "end" : "middle"}
              fontSize={10}
              fill="#ffb454"
            >
              breakeven
            </text>
          </g>
        )}

        {/* actual (solido) */}
        <path d={line((d) => d.cost, 0, ti)} fill="none" stroke={C_COST} strokeWidth={2} />
        <path d={line((d) => d.revenue, 0, ti)} fill="none" stroke={C_REV} strokeWidth={2} />
        <path d={line((d) => d.net, 0, ti)} fill="none" stroke={C_NET} strokeWidth={2.4} />
        {/* proiezione (tratteggiato) */}
        <path d={line((d) => d.cost, ti, data.length - 1)} fill="none" stroke={C_COST} strokeWidth={2} strokeDasharray="5 4" opacity={0.85} />
        <path d={line((d) => d.revenue, ti, data.length - 1)} fill="none" stroke={C_REV} strokeWidth={2} strokeDasharray="5 4" opacity={0.85} />
        <path d={line((d) => d.net, ti, data.length - 1)} fill="none" stroke={C_NET} strokeWidth={2.4} strokeDasharray="5 4" opacity={0.85} />

        {hover !== null && (
          <line x1={hx} x2={hx} y1={P.t} y2={H - P.b} stroke="var(--ink-muted)" strokeWidth={1} strokeDasharray="4 4" />
        )}
      </svg>

      {hover !== null && h && (
        <div
          className="chart-tooltip"
          style={{
            left: `${(hx / W) * 100}%`,
            top: 0,
            transform: `translate(${hover > data.length / 2 ? "-108%" : "8%"}, 8px)`,
          }}
        >
          <div className="t-date">
            Giorno {h.label} {hover > todayIndex ? "· stima" : ""}
          </div>
          <div className="row"><span className="dot" style={{ background: C_REV }} />Ricavi <span className="v">{eur2.format(h.revenue)}</span></div>
          <div className="row"><span className="dot" style={{ background: C_COST }} />Costi <span className="v">{eur2.format(h.cost)}</span></div>
          <div className="row"><span className="dot" style={{ background: C_NET }} />Netto <span className="v">{eur2.format(h.net)}</span></div>
        </div>
      )}
    </div>
  );
}
