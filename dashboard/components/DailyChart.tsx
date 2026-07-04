"use client";

import { useRef, useState } from "react";

export type DailyPoint = {
  date: string;
  revenue: number;
  net: number;
};

const eur = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const eur2 = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
});

const C1 = "var(--series-1)"; // fatturato
const C2 = "var(--series-2)"; // netto

function dayShort(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", {
    day: "numeric",
    month: "short",
  });
}

// Interpolazione cubica monotona (Fritsch–Carlson): curva morbida che non
// supera mai i valori reali (niente falsi picchi o minimi inventati).
function smoothPath(pts: [number, number][]) {
  const n = pts.length;
  if (n < 2) return "";
  if (n === 2) return `M ${pts[0][0]} ${pts[0][1]} L ${pts[1][0]} ${pts[1][1]}`;

  const dx: number[] = [];
  const dy: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    dy.push(pts[i + 1][1] - pts[i][1]);
    slope.push(dy[i] / (dx[i] || 1));
  }

  const m: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      m.push(0);
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      m.push((w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]));
    }
  }
  m.push(slope[n - 2]);

  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i];
    d += ` C ${pts[i][0] + h / 3} ${pts[i][1] + (m[i] * h) / 3}, ${
      pts[i + 1][0] - h / 3
    } ${pts[i + 1][1] - (m[i + 1] * h) / 3}, ${pts[i + 1][0]} ${pts[i + 1][1]}`;
  }
  return d;
}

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

export default function DailyChart({ data }: { data: DailyPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const W = 760;
  const H = 280;
  const P = { t: 14, r: 14, b: 30, l: 52 };

  const lo = Math.min(0, ...data.map((d) => d.net));
  const hi = Math.max(10, ...data.map((d) => Math.max(d.revenue, d.net)));
  const pad = (hi - lo) * 0.08;
  const yLo = lo - (lo < 0 ? pad : 0);
  const yHi = hi + pad;

  const x = (i: number) =>
    P.l + (i / Math.max(data.length - 1, 1)) * (W - P.l - P.r);
  const y = (v: number) =>
    P.t + (1 - (v - yLo) / (yHi - yLo)) * (H - P.t - P.b);

  const ticks = niceTicks(yLo, yHi);
  const labelEvery = Math.max(1, Math.ceil(data.length / 7));

  const revPts: [number, number][] = data.map((d, i) => [x(i), y(d.revenue)]);
  const netPts: [number, number][] = data.map((d, i) => [x(i), y(d.net)]);

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || data.length === 0) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(
      ((px - P.l) / (W - P.l - P.r)) * Math.max(data.length - 1, 1)
    );
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  }

  const h = hover !== null ? data[hover] : null;
  const hx = hover !== null ? x(hover) : 0;

  return (
    <div className="chart-wrap">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto", display: "block" }}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label="Andamento giornaliero di fatturato e netto"
      >
        <defs>
          <linearGradient id="area-rev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C1} stopOpacity="0.22" />
            <stop offset="100%" stopColor={C1} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={P.l}
              x2={W - P.r}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--border)"
              strokeWidth={1}
            />
            <text
              x={P.l - 8}
              y={y(t) + 4}
              textAnchor="end"
              fontSize={11}
              fill="var(--ink-muted)"
            >
              {eur.format(t)}
            </text>
          </g>
        ))}

        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text
              key={d.date}
              x={x(i)}
              y={H - 8}
              textAnchor="middle"
              fontSize={11}
              fill="var(--ink-muted)"
            >
              {dayShort(d.date)}
            </text>
          ) : null
        )}

        {hover !== null && (
          <line
            x1={hx}
            x2={hx}
            y1={P.t}
            y2={H - P.b}
            stroke="var(--ink-muted)"
            strokeWidth={1}
            strokeDasharray="4 4"
          />
        )}

        <path
          d={`${smoothPath(revPts)} L ${x(data.length - 1)} ${H - P.b} L ${x(
            0
          )} ${H - P.b} Z`}
          fill="url(#area-rev)"
          stroke="none"
        />
        <path d={smoothPath(revPts)} fill="none" stroke={C1} strokeWidth={2} />
        <path d={smoothPath(netPts)} fill="none" stroke={C2} strokeWidth={2} />

        {hover !== null && h && (
          <>
            <circle
              cx={hx}
              cy={y(h.revenue)}
              r={5}
              fill={C1}
              stroke="var(--surface)"
              strokeWidth={2}
            />
            <circle
              cx={hx}
              cy={y(h.net)}
              r={5}
              fill={C2}
              stroke="var(--surface)"
              strokeWidth={2}
            />
          </>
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
            {new Date(h.date + "T00:00:00").toLocaleDateString("it-IT", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </div>
          <div className="row">
            <span className="dot" style={{ background: C1 }} />
            Fatturato <span className="v">{eur2.format(h.revenue)}</span>
          </div>
          <div className="row">
            <span className="dot" style={{ background: C2 }} />
            Netto <span className="v">{eur2.format(h.net)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
