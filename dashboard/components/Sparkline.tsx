// Sparkline statica (server component, nessuna interattività): linea + area
// a gradiente sotto, stile Quantix. Colore passato dalla card.

export default function Sparkline({
  data,
  color,
  id,
}: {
  data: number[];
  color: string;
  id: string;
}) {
  const W = 240;
  const H = 40;
  const P = 3;

  if (data.length < 2) {
    return <div className="spark" aria-hidden />;
  }

  const lo = Math.min(...data);
  const hi = Math.max(...data);
  const span = hi - lo || 1;

  const x = (i: number) => P + (i / (data.length - 1)) * (W - 2 * P);
  const y = (v: number) => P + (1 - (v - lo) / span) * (H - 2 * P);

  const pts = data.map((v, i) => [x(i), y(v)] as [number, number]);
  const line = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
    .join(" ");
  const area = `${line} L ${x(data.length - 1).toFixed(1)} ${H - P} L ${x(
    0
  ).toFixed(1)} ${H - P} Z`;

  return (
    <svg
      className="spark"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      style={{ width: "100%", display: "block" }}
      aria-hidden
    >
      <defs>
        <linearGradient id={`sg-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#sg-${id})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={x(data.length - 1)}
        cy={y(data[data.length - 1])}
        r={2.4}
        fill={color}
      />
    </svg>
  );
}
