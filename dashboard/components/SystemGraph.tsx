"use client";

import { useId, useMemo, useState } from "react";
import {
  GRAPHIFY_MAP,
  type GraphAreaId,
  type GraphNode,
} from "../lib/graphify-map";

export type GraphActivity = {
  id: string;
  agent: string;
  status: string;
  summary: string;
  area: GraphAreaId;
  startedAt: string;
  finishedAt: string | null;
  active: boolean;
};

type SystemGraphProps = {
  activities: GraphActivity[];
  variant?: "overview" | "full";
};

function shortLabel(value: string, limit = 18) {
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
}

function formatTime(value: string) {
  try {
    return new Intl.DateTimeFormat("it-IT", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export default function SystemGraph({
  activities,
  variant = "full",
}: SystemGraphProps) {
  const uid = useId().replaceAll(":", "");
  const [query, setQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState<GraphAreaId | "all">("all");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const areaById = useMemo(
    () => new Map(GRAPHIFY_MAP.areas.map((area) => [area.id, area])),
    []
  );
  const allNodeById = useMemo(
    () => new Map(GRAPHIFY_MAP.nodes.map((node) => [node.id, node])),
    []
  );

  const baseNodes = useMemo(() => {
    if (variant === "full") return GRAPHIFY_MAP.nodes;
    const strongest = [...GRAPHIFY_MAP.nodes]
      .sort((a, b) => b.degree - a.degree)
      .slice(0, 34);
    const areaAnchors = GRAPHIFY_MAP.areas
      .map((area) =>
        GRAPHIFY_MAP.nodes
          .filter((node) => node.area === area.id)
          .sort((a, b) => b.degree - a.degree)[0]
      )
      .filter((node): node is GraphNode => Boolean(node));
    return Array.from(
      new Map([...strongest, ...areaAnchors].map((node) => [node.id, node])).values()
    );
  }, [variant]);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleNodes = useMemo(
    () =>
      baseNodes.filter((node) => {
        const areaMatch = selectedArea === "all" || node.area === selectedArea;
        const queryMatch =
          !normalizedQuery ||
          node.label.toLowerCase().includes(normalizedQuery) ||
          node.sourceFile.toLowerCase().includes(normalizedQuery);
        return areaMatch && queryMatch;
      }),
    [baseNodes, normalizedQuery, selectedArea]
  );
  const visibleIds = useMemo(
    () => new Set(visibleNodes.map((node) => node.id)),
    [visibleNodes]
  );
  const visibleEdges = useMemo(
    () =>
      GRAPHIFY_MAP.edges.filter(
        (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target)
      ),
    [visibleIds]
  );

  const activeActivities = activities.filter((activity) => activity.active).slice(0, 4);
  const agentSource =
    [...GRAPHIFY_MAP.nodes]
      .filter((node) => node.area === "agents")
      .sort((a, b) => b.degree - a.degree)[0] ?? GRAPHIFY_MAP.nodes[0];

  const motionPaths = activeActivities
    .map((activity, index) => {
      const target = [...GRAPHIFY_MAP.nodes]
        .filter((node) => node.area === activity.area)
        .sort((a, b) => b.degree - a.degree)[index % 3];
      if (!target || !agentSource) return null;
      const bend = 70 + index * 28;
      return {
        ...activity,
        target,
        path: `M ${agentSource.x} ${agentSource.y} C ${agentSource.x + bend} ${agentSource.y + 55}, ${target.x - bend} ${target.y - 55}, ${target.x} ${target.y}`,
      };
    })
    .filter(
      (
        path
      ): path is GraphActivity & {
        target: GraphNode;
        path: string;
      } => Boolean(path)
    );

  const selectedNode = selectedNodeId
    ? allNodeById.get(selectedNodeId) ?? null
    : null;
  const selectedAreaData = selectedNode
    ? areaById.get(selectedNode.area)
    : null;
  const selectedRelations = selectedNode
    ? GRAPHIFY_MAP.edges.filter(
        (edge) =>
          edge.source === selectedNode.id || edge.target === selectedNode.id
      )
    : [];

  const graphScale = Math.min(1.32, Math.max(0.72, zoom));
  const transform = `translate(${500 - 500 * graphScale} ${340 - 340 * graphScale}) scale(${graphScale})`;

  return (
    <section
      className={`sg-shell ${variant === "overview" ? "sg-overview" : "sg-full"}`}
      aria-label="Mappa del sistema Graphify"
    >
      {variant === "full" ? (
        <div className="sg-toolbar">
          <label className="sg-search">
            <span>⌕</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cerca funzione, file o area…"
              aria-label="Cerca nel grafo"
            />
          </label>
          <div className="sg-zoom" aria-label="Controlli zoom">
            <button
              type="button"
              onClick={() => setZoom((value) => Math.max(0.72, value - 0.12))}
              aria-label="Riduci zoom"
            >
              −
            </button>
            <span>{Math.round(graphScale * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((value) => Math.min(1.32, value + 0.12))}
              aria-label="Aumenta zoom"
            >
              +
            </button>
          </div>
        </div>
      ) : null}

      <div className="sg-stage-wrap">
        <div className="sg-stage">
          <div className="sg-scanline" aria-hidden="true" />
          <svg
            viewBox="0 0 1000 680"
            role="img"
            aria-labelledby={`sg-title-${uid} sg-desc-${uid}`}
            preserveAspectRatio="xMidYMid meet"
          >
            <title id={`sg-title-${uid}`}>Graphify live operating map</title>
            <desc id={`sg-desc-${uid}`}>
              Architettura dell&apos;app e movimenti reali degli agenti tra le aree.
            </desc>
            <defs>
              <filter id={`sg-glow-${uid}`} x="-300%" y="-300%" width="600%" height="600%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id={`sg-soft-${uid}`} x="-100%" y="-100%" width="300%" height="300%">
                <feGaussianBlur stdDeviation="22" />
              </filter>
              <radialGradient id={`sg-orb-${uid}`}>
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="28%" stopColor="#a9fbff" />
                <stop offset="62%" stopColor="#6a8dff" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
              </radialGradient>
            </defs>

            <g transform={transform}>
              {GRAPHIFY_MAP.areas.map((area) => (
                <g
                  key={area.id}
                  className={`sg-area ${selectedArea !== "all" && selectedArea !== area.id ? "is-muted" : ""}`}
                >
                  <circle
                    cx={area.x}
                    cy={area.y}
                    r={variant === "overview" ? 92 : 105}
                    fill={area.color}
                    opacity="0.035"
                    stroke={area.color}
                    strokeOpacity="0.13"
                    strokeDasharray="3 12"
                  />
                  <text
                    x={area.x}
                    y={area.y - (variant === "overview" ? 78 : 92)}
                    textAnchor="middle"
                    fill={area.color}
                    className="sg-area-label"
                  >
                    {area.label.toUpperCase()}
                  </text>
                </g>
              ))}

              <g className="sg-edges" aria-hidden="true">
                {visibleEdges.map((edge) => {
                  const source = allNodeById.get(edge.source);
                  const target = allNodeById.get(edge.target);
                  if (!source || !target) return null;
                  const connected =
                    selectedNodeId === edge.source || selectedNodeId === edge.target;
                  return (
                    <line
                      key={edge.id}
                      x1={source.x}
                      y1={source.y}
                      x2={target.x}
                      y2={target.y}
                      className={connected ? "is-connected" : ""}
                    />
                  );
                })}
              </g>

              {motionPaths.map((motion, index) => {
                const area = areaById.get(motion.area);
                const color = area?.color ?? "#80f7ff";
                return (
                  <g key={motion.id} className="sg-motion" aria-hidden="true">
                    <path d={motion.path} stroke={color} className="sg-motion-path" />
                    <circle
                      r="15"
                      fill={color}
                      opacity="0.22"
                      filter={`url(#sg-soft-${uid})`}
                    >
                      <animateMotion
                        dur={`${4.8 + index * 0.9}s`}
                        path={motion.path}
                        repeatCount="indefinite"
                      />
                    </circle>
                    <circle
                      r="5.5"
                      fill="#fff"
                      stroke={color}
                      strokeWidth="3"
                      filter={`url(#sg-glow-${uid})`}
                    >
                      <animateMotion
                        dur={`${4.8 + index * 0.9}s`}
                        path={motion.path}
                        repeatCount="indefinite"
                      />
                    </circle>
                    <circle
                      cx={motion.target.x}
                      cy={motion.target.y}
                      r="18"
                      fill="none"
                      stroke={color}
                      className="sg-target-pulse"
                    />
                  </g>
                );
              })}

              {motionPaths.length === 0 ? (
                <g className="sg-idle" aria-hidden="true">
                  <circle
                    cx="500"
                    cy="330"
                    r="48"
                    fill={`url(#sg-orb-${uid})`}
                    opacity="0.18"
                    filter={`url(#sg-soft-${uid})`}
                  />
                  <circle
                    cx="500"
                    cy="330"
                    r="8"
                    fill={`url(#sg-orb-${uid})`}
                    filter={`url(#sg-glow-${uid})`}
                  />
                  <circle
                    cx="500"
                    cy="330"
                    r="27"
                    fill="none"
                    stroke="#80f7ff"
                    className="sg-idle-ring"
                  />
                </g>
              ) : null}

              <g className="sg-nodes">
                {visibleNodes.map((node) => {
                  const area = areaById.get(node.area);
                  const color = area?.color ?? "#9aa3b8";
                  const selected = selectedNodeId === node.id;
                  const radius = Math.min(11, 4.8 + node.degree * 0.24);
                  const showLabel =
                    variant === "full"
                      ? node.degree >= 5 || selected || Boolean(normalizedQuery)
                      : node.degree >= 10;
                  return (
                    <g
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.label}, ${area?.label ?? node.area}`}
                      className={`sg-node ${selected ? "is-selected" : ""}`}
                      onClick={() =>
                        setSelectedNodeId((current) =>
                          current === node.id ? null : node.id
                        )
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedNodeId((current) =>
                            current === node.id ? null : node.id
                          );
                        }
                      }}
                    >
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={radius + 9}
                        fill={color}
                        opacity={selected ? "0.22" : "0.065"}
                        className="sg-node-aura"
                      />
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={radius}
                        fill="#060910"
                        stroke={color}
                        strokeWidth={selected ? 3 : 1.4}
                        filter={node.degree >= 12 ? `url(#sg-glow-${uid})` : undefined}
                      />
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={Math.max(1.8, radius * 0.34)}
                        fill={color}
                      />
                      {showLabel ? (
                        <text
                          x={node.x}
                          y={node.y + radius + 14}
                          textAnchor="middle"
                          className="sg-node-label"
                        >
                          {shortLabel(node.label, variant === "overview" ? 15 : 22)}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
              </g>
            </g>
          </svg>

          <div className="sg-live-badge">
            <span className={motionPaths.length ? "is-live" : "is-idle"} />
            {motionPaths.length
              ? `${motionPaths.length} MOVIMENT${motionPaths.length === 1 ? "O" : "I"} LIVE`
              : "SISTEMA IN ASCOLTO"}
          </div>
          <div className="sg-coordinates">GRAPHIFY / SYSTEM MAP / LIVE</div>
        </div>

        {variant === "full" ? (
          <aside className="sg-inspector">
            {selectedNode && selectedAreaData ? (
              <>
                <div className="sg-inspector-kicker">
                  <span style={{ background: selectedAreaData.color }} />
                  {selectedAreaData.label}
                </div>
                <h2>{selectedNode.label}</h2>
                <p className="sg-file">{selectedNode.sourceFile}</p>
                <div className="sg-inspector-stats">
                  <div>
                    <strong>{selectedRelations.length}</strong>
                    <span>relazioni</span>
                  </div>
                  <div>
                    <strong>{selectedNode.degree}</strong>
                    <span>grado</span>
                  </div>
                  <div>
                    <strong>100%</strong>
                    <span>estratto</span>
                  </div>
                </div>
                <div className="sg-relations">
                  <p>Connessioni dirette</p>
                  {selectedRelations.slice(0, 8).map((edge) => {
                    const neighborId =
                      edge.source === selectedNode.id ? edge.target : edge.source;
                    const neighbor = allNodeById.get(neighborId);
                    return (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => setSelectedNodeId(neighborId)}
                      >
                        <span>{edge.relation}</span>
                        {neighbor?.label ?? neighborId}
                      </button>
                    );
                  })}
                  {selectedRelations.length === 0 ? (
                    <small>Nessuna relazione nella proiezione visibile.</small>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="sg-inspector-empty">
                <span className="sg-inspector-orb" />
                <p>Seleziona un nodo</p>
                <small>
                  Apri funzioni, file e relazioni estratte realmente da Graphify.
                </small>
              </div>
            )}
          </aside>
        ) : null}
      </div>

      {variant === "full" ? (
        <div className="sg-area-filter" aria-label="Filtra per area">
          <button
            type="button"
            className={selectedArea === "all" ? "is-active" : ""}
            onClick={() => setSelectedArea("all")}
          >
            Tutto <span>{GRAPHIFY_MAP.nodes.length}</span>
          </button>
          {GRAPHIFY_MAP.areas.map((area) => {
            const count = GRAPHIFY_MAP.nodes.filter(
              (node) => node.area === area.id
            ).length;
            return (
              <button
                type="button"
                key={area.id}
                className={selectedArea === area.id ? "is-active" : ""}
                onClick={() => setSelectedArea(area.id)}
              >
                <i style={{ background: area.color }} />
                {area.label} <span>{count}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="sg-overview-foot">
          <span>
            {GRAPHIFY_MAP.snapshot.nodes} concetti / {GRAPHIFY_MAP.snapshot.edges} relazioni
          </span>
          <span>
            {activities[0] ? `Ultimo evento · ${formatTime(activities[0].startedAt)}` : "Nessuna run registrata"}
          </span>
        </div>
      )}
    </section>
  );
}
