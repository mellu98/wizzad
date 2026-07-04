"use client";

import { useState } from "react";

export type OrdersPoint = {
  date: string;
  card: number;
  cod: number;
};

const C_COD = "var(--series-1)"; // arancio
const C_CARD = "var(--series-2)"; // indaco
const GAP = 2; // spazio tra segmenti impilati (colore superficie)

function dayShort(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", {
    day: "numeric",
    month: "short",
  });
}

// rettangolo con soli angoli superiori arrotondati (estremità del dato)
function topRounded(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h / 2, w / 2);
  return `M ${x} ${y + h} L ${x} ${y + rr} Q ${x} ${y} ${x + rr} ${y} L ${
    x + w - rr
  } ${y} Q ${x + w} ${y} ${x + w} ${y + rr} L ${x + w} ${y + h} Z`;
}

export default function OrdersChart({ data }: { data: OrdersPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);

  const W = 560;
  const H = 280;
  const P = { t: 14, r: 10, b: 30, l: 34 };

  const maxTot = Math.max(4, ...data.map((d) => d.card + d.cod));
  const plotW = W - P.l - P.r;
  const plotH = H - P.t - P.b;
  const slot = plotW / Math.max(data.length, 1);
  const barW = Math.max(4, Math.min(22, slot * 0.55));

  const yv = (v: number) => (v / maxTot) * plotH;
  const ticks = Array.from(
    { length: 4 },
    (_, i) => Math.ceil((maxTot / 4) * (i + 1))
  ).filter((v, i, a) => a.indexOf(v) === i);

  const labelEvery = Math.max(1, Math.ceil(data.length / 7));
  const h = hover !== null ? data[hover] : null;

  return (
    <div className="chart-wrap">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto", display: "block" }}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label="Ordini per giorno, carta e contrassegno"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={P.l}
              x2={W - P.r}
              y1={P.t + plotH - yv(t)}
              y2={P.t + plotH - yv(t)}
              stroke="var(--border)"
              strokeWidth={1}
            />
            <text
              x={P.l - 8}
              y={P.t + plotH - yv(t) + 4}
              textAnchor="end"
              fontSize={11}
              fill="var(--ink-muted)"
            >
              {t}
            </text>
          </g>
        ))}
        <line
          x1={P.l}
          x2={W - P.r}
          y1={P.t + plotH}
          y2={P.t + plotH}
          stroke="var(--border)"
          strokeWidth={1}
        />

        {data.map((d, i) => {
          const cx = P.l + slot * i + slot / 2;
          const x0 = cx - barW / 2;
          const hCard = yv(d.card);
          const hCod = yv(d.cod);
          const yCard = P.t + plotH - hCard;
          const yCod = yCard - (hCod > 0 ? GAP : 0) - hCod;
          return (
            <g
              key={d.date}
              onMouseEnter={() => setHover(i)}
              opacity={hover === null || hover === i ? 1 : 0.45}
            >
              {/* zona hover più larga della barra */}
              <rect
                x={P.l + slot * i}
                y={P.t}
                width={slot}
                height={plotH}
                fill="transparent"
              />
              {d.card > 0 &&
                (d.cod > 0 ? (
                  <rect x={x0} y={yCard} width={barW} height={hCard} fill={C_CARD} />
                ) : (
                  <path d={topRounded(x0, yCard, barW, hCard, 4)} fill={C_CARD} />
                ))}
              {d.cod > 0 && (
                <path d={topRounded(x0, yCod, barW, hCod, 4)} fill={C_COD} />
              )}
              {i % labelEvery === 0 && (
                <text
                  x={cx}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize={11}
                  fill="var(--ink-muted)"
                >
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
            transform: `translate(${
              hover > data.length / 2 ? "-108%" : "8%"
            }, 8px)`,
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
            <span className="dot" style={{ background: C_COD }} />
            COD <span className="v">{h.cod}</span>
          </div>
          <div className="row">
            <span className="dot" style={{ background: C_CARD }} />
            Carta <span className="v">{h.card}</span>
          </div>
        </div>
      )}
    </div>
  );
}
