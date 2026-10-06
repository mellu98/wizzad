"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type WheelEvent,
} from "react";
import LiveRefresh from "./LiveRefresh";
import {
  GRAPHIFY_MAP,
  type GraphAreaId,
  type GraphNode,
} from "@/lib/graphify-map";

type Activity = {
  id: string;
  agent: string;
  status: string;
  summary: string;
  area: GraphAreaId;
  startedAt: string;
  finishedAt: string | null;
  active: boolean;
  displayName?: string;
  currentStep?: string | null;
};

type Agent = {
  id: string;
  display_name: string;
  area: GraphAreaId;
  status: string;
  enabled: boolean;
};

type Props = {
  activities: Activity[];
  agents: Agent[];
  mode?: "home" | "explore";
  /** Falso dove le aree del sistema sono chiuse dal perimetro: i link
   *  «Apri area» e «Controllo agenti» porterebbero a pagine che rimandano
   *  allo Studio, cioè a un clic che sembra rotto. */
  collegamenti?: boolean;
};

type Point3D = {
  node: GraphNode;
  x: number;
  y: number;
  z: number;
};

type Projected = {
  node: GraphNode;
  x: number;
  y: number;
  z: number;
  scale: number;
  visible: boolean;
};

const AREA_COLORS: Record<GraphAreaId, string> = {
  mission: "#e8edff",
  agents: "#76f7ff",
  planning: "#ffd38a",
  finance: "#74f8b5",
  commerce: "#71a8ff",
  fulfillment: "#6ee7ff",
  marketing: "#bd8cff",
  integrations: "#9e93ff",
  data: "#5df0cf",
  knowledge: "#f1edff",
  system: "#8994b7",
};

const AREA_HREF: Record<GraphAreaId, string> = {
  mission: "/",
  agents: "/ai",
  planning: "/piano/simulatore",
  finance: "/finance/pnl",
  commerce: "/vendite/ordini",
  fulfillment: "/fulfillment",
  marketing: "/marketing",
  integrations: "/integrazioni",
  data: "/graph",
  knowledge: "/graph",
  system: "/graph",
};

const TIME = new Intl.DateTimeFormat("it-IT", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Rome",
});

function hash(value: string) {
  let result = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    result ^= value.charCodeAt(i);
    result = Math.imul(result, 16777619);
  }
  return Math.abs(result >>> 0);
}

function hexToRgb(hex: string) {
  const value = hex.replace("#", "");
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

function alpha(hex: string, opacity: number) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

function makePoints(): Point3D[] {
  return GRAPHIFY_MAP.nodes.map((node) => {
    const seed = hash(node.id);
    const radiusBias = Math.min(1.2, 0.7 + node.degree / 28);
    return {
      node,
      x: (node.x - 500) * 0.82 * radiusBias,
      y: (node.y - 315) * 0.76 * radiusBias,
      z: ((seed % 401) - 200) * (0.52 + ((seed >> 8) % 48) / 100),
    };
  });
}

const POINTS = makePoints();

export default function SystemGraph3D({
  activities,
  agents,
  mode = "home",
  collegamenti = true,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const projectedRef = useRef<Projected[]>([]);
  const selectedRef = useRef<string | null>(null);
  const searchRef = useRef("");
  const cameraRef = useRef({ yaw: -0.22, pitch: -0.08, zoom: 1.08 });
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    x: 0,
    y: 0,
    distance: 0,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    searchRef.current = search.trim().toLowerCase();
  }, [search]);

  const selected = useMemo(
    () => GRAPHIFY_MAP.nodes.find((node) => node.id === selectedId) ?? null,
    [selectedId]
  );

  const neighbours = useMemo(() => {
    if (!selected) return [];
    const ids = new Set<string>();
    for (const edge of GRAPHIFY_MAP.edges) {
      if (edge.source === selected.id) ids.add(edge.target);
      if (edge.target === selected.id) ids.add(edge.source);
    }
    return [...ids]
      .map((id) => GRAPHIFY_MAP.nodes.find((node) => node.id === id))
      .filter((node): node is GraphNode => Boolean(node))
      .slice(0, 6);
  }, [selected]);

  const areaLabels = useMemo(
    () => new Map(GRAPHIFY_MAP.areas.map((area) => [area.id, area.label])),
    []
  );

  const displayActivities = useMemo(() => {
    const active = activities.filter((activity) => activity.active);
    return (active.length > 0 ? active : activities).slice(0, 4);
  }, [activities]);

  const liveAgents = agents.filter(
    (agent) => agent.enabled && agent.status === "live"
  ).length;

  useEffect(() => {
    const canvasElement = canvasRef.current;
    if (!canvasElement) return;

    const contextElement = canvasElement.getContext("2d");
    if (!contextElement) return;
    const canvas: HTMLCanvasElement = canvasElement;
    const context: CanvasRenderingContext2D = contextElement;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    let width = 1;
    let height = 1;
    let frame = 0;
    let previousTime = performance.now();

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function project(point: { x: number; y: number; z: number }) {
      const camera = cameraRef.current;
      const cosY = Math.cos(camera.yaw);
      const sinY = Math.sin(camera.yaw);
      const cosP = Math.cos(camera.pitch);
      const sinP = Math.sin(camera.pitch);
      const x1 = point.x * cosY - point.z * sinY;
      const z1 = point.x * sinY + point.z * cosY;
      const y1 = point.y * cosP - z1 * sinP;
      const z2 = point.y * sinP + z1 * cosP;
      const distance = 780;
      const depth = Math.max(260, distance + z2);
      const scale = (camera.zoom * distance) / depth;
      return {
        x: width * 0.5 + x1 * scale,
        y: height * 0.49 + y1 * scale,
        z: z2,
        scale,
        visible: depth > 270,
      };
    }

    function line(
      from: { x: number; y: number },
      to: { x: number; y: number },
      color: string,
      lineWidth = 1
    ) {
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.strokeStyle = color;
      context.lineWidth = lineWidth;
      context.stroke();
    }

    function drawGrid() {
      const floorY = 285;
      for (let z = -420; z <= 520; z += 70) {
        const left = project({ x: -620, y: floorY, z });
        const right = project({ x: 620, y: floorY, z });
        if (left.visible && right.visible) {
          line(left, right, "rgba(111, 143, 205, 0.09)");
        }
      }
      for (let x = -630; x <= 630; x += 70) {
        const near = project({ x, y: floorY, z: -420 });
        const far = project({ x, y: floorY, z: 520 });
        if (near.visible && far.visible) {
          line(near, far, "rgba(111, 143, 205, 0.08)");
        }
      }
    }

    function drawOrb(time: number) {
      const center = project({ x: 0, y: 0, z: -15 });
      const pulse = reducedMotion ? 0 : Math.sin(time / 720) * 4;
      const glow = context.createRadialGradient(
        center.x,
        center.y,
        0,
        center.x,
        center.y,
        82 + pulse
      );
      glow.addColorStop(0, "rgba(227, 252, 255, 0.88)");
      glow.addColorStop(0.12, "rgba(112, 247, 255, 0.36)");
      glow.addColorStop(0.45, "rgba(139, 116, 255, 0.12)");
      glow.addColorStop(1, "rgba(91, 93, 255, 0)");
      context.fillStyle = glow;
      context.beginPath();
      context.arc(center.x, center.y, 84 + pulse, 0, Math.PI * 2);
      context.fill();
    }

    function drawActivityPulse(time: number, projected: Projected[]) {
      const active = activities.filter((activity) => activity.active).slice(0, 5);
      active.forEach((activity, index) => {
        const target = projected
          .filter((point) => point.node.area === activity.area)
          .sort((a, b) => b.node.degree - a.node.degree)[0];
        const origin = projected
          .filter((point) => point.node.area === "agents")
          .sort((a, b) => b.node.degree - a.node.degree)[0];
        if (!target || !origin) return;
        const progress = reducedMotion
          ? 0.72
          : ((time / 1800 + index * 0.23) % 1);
        const x = origin.x + (target.x - origin.x) * progress;
        const y = origin.y + (target.y - origin.y) * progress;
        line(origin, target, "rgba(118, 247, 255, 0.19)", 1.2);
        const gradient = context.createRadialGradient(x, y, 0, x, y, 21);
        gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
        gradient.addColorStop(0.2, "rgba(118, 247, 255, 0.95)");
        gradient.addColorStop(1, "rgba(118, 247, 255, 0)");
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(x, y, 22, 0, Math.PI * 2);
        context.fill();
      });
    }

    function draw(time: number) {
      const delta = Math.min(40, time - previousTime);
      previousTime = time;
      if (!reducedMotion && !dragRef.current.active) {
        cameraRef.current.yaw += delta * 0.000018;
      }

      context.clearRect(0, 0, width, height);
      const background = context.createRadialGradient(
        width * 0.52,
        height * 0.47,
        0,
        width * 0.52,
        height * 0.47,
        Math.max(width, height) * 0.72
      );
      background.addColorStop(0, "#101126");
      background.addColorStop(0.34, "#080b18");
      background.addColorStop(1, "#03050a");
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);

      drawGrid();
      drawOrb(time);

      const projected = POINTS.map((point) => ({
        node: point.node,
        ...project(point),
      })).sort((a, b) => b.z - a.z);
      projectedRef.current = projected;

      const byId = new Map(projected.map((point) => [point.node.id, point]));
      const query = searchRef.current;

      for (const edge of GRAPHIFY_MAP.edges) {
        const source = byId.get(edge.source);
        const target = byId.get(edge.target);
        if (!source?.visible || !target?.visible) continue;
        const emphasized =
          selectedRef.current === edge.source ||
          selectedRef.current === edge.target;
        const queryMatch =
          query &&
          (source.node.label.toLowerCase().includes(query) ||
            target.node.label.toLowerCase().includes(query) ||
            source.node.sourceFile.toLowerCase().includes(query) ||
            target.node.sourceFile.toLowerCase().includes(query));
        line(
          source,
          target,
          emphasized || queryMatch
            ? "rgba(158, 231, 255, 0.55)"
            : "rgba(131, 159, 222, 0.14)",
          emphasized || queryMatch ? 1.25 : 0.65
        );
      }

      drawActivityPulse(time, projected);

      for (const point of projected) {
        if (!point.visible) continue;
        const node = point.node;
        const color = AREA_COLORS[node.area];
        const isSelected = selectedRef.current === node.id;
        const matches =
          query &&
          (node.label.toLowerCase().includes(query) ||
            node.sourceFile.toLowerCase().includes(query));
        const radius =
          (2.2 + Math.min(6.4, Math.sqrt(node.degree) * 0.8)) *
          Math.max(0.68, point.scale);
        const glowRadius = radius * (isSelected || matches ? 5.2 : 3.2);
        const glow = context.createRadialGradient(
          point.x,
          point.y,
          0,
          point.x,
          point.y,
          glowRadius
        );
        glow.addColorStop(0, alpha(color, isSelected || matches ? 1 : 0.92));
        glow.addColorStop(0.22, alpha(color, isSelected || matches ? 0.65 : 0.34));
        glow.addColorStop(1, alpha(color, 0));
        context.fillStyle = glow;
        context.beginPath();
        context.arc(point.x, point.y, glowRadius, 0, Math.PI * 2);
        context.fill();

        context.fillStyle = isSelected ? "#ffffff" : color;
        context.beginPath();
        context.arc(point.x, point.y, radius, 0, Math.PI * 2);
        context.fill();

        if (
          isSelected ||
          matches ||
          (mode === "explore" && node.degree >= 10 && point.scale > 0.8)
        ) {
          context.font = `${isSelected ? 600 : 500} 10px ui-monospace, SFMono-Regular, Menlo, monospace`;
          context.fillStyle = isSelected ? "#ffffff" : alpha(color, 0.78);
          context.fillText(node.label, point.x + radius + 6, point.y - 5);
        }
      }

      frame = requestAnimationFrame(draw);
    }

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [activities, mode]);

  function pickNode(clientX: number, clientY: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const picked = projectedRef.current
      .map((point) => ({
        point,
        distance: Math.hypot(point.x - x, point.y - y),
      }))
      .filter(({ point, distance }) => point.visible && distance < 22)
      .sort((a, b) => a.distance - b.distance)[0];
    if (picked) setSelectedId(picked.point.node.id);
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      distance: 0,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.distance += Math.abs(dx) + Math.abs(dy);
    cameraRef.current.yaw += dx * 0.006;
    cameraRef.current.pitch = Math.max(
      -1.05,
      Math.min(1.05, cameraRef.current.pitch + dy * 0.005)
    );
  }

  function onPointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const wasClick = dragRef.current.distance < 7;
    dragRef.current.active = false;
    if (wasClick) pickNode(event.clientX, event.clientY);
  }

  function onWheel(event: WheelEvent<HTMLCanvasElement>) {
    event.preventDefault();
    cameraRef.current.zoom = Math.max(
      0.55,
      Math.min(2.25, cameraRef.current.zoom * Math.exp(-event.deltaY * 0.001))
    );
  }

  function onKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    const camera = cameraRef.current;
    if (event.key === "ArrowLeft") camera.yaw -= 0.08;
    else if (event.key === "ArrowRight") camera.yaw += 0.08;
    else if (event.key === "ArrowUp") camera.pitch -= 0.08;
    else if (event.key === "ArrowDown") camera.pitch += 0.08;
    else if (event.key === "+" || event.key === "=") camera.zoom = Math.min(2.25, camera.zoom + 0.1);
    else if (event.key === "-") camera.zoom = Math.max(0.55, camera.zoom - 0.1);
    else if (event.key === "Escape") setSelectedId(null);
    else if (event.key === "0") cameraRef.current = { yaw: -0.22, pitch: -0.08, zoom: 1.08 };
    else return;
    event.preventDefault();
  }

  function selectFromSearch(value: string) {
    setSearch(value);
    const query = value.trim().toLowerCase();
    if (!query) return;
    const match = GRAPHIFY_MAP.nodes.find(
      (node) =>
        node.label.toLowerCase().includes(query) ||
        node.sourceFile.toLowerCase().includes(query)
    );
    if (match) setSelectedId(match.id);
  }

  return (
    <section className="g3-scene" aria-label="Graphify 3D live system map">
      <canvas
        ref={canvasRef}
        className="g3-canvas"
        tabIndex={0}
        aria-label="Grafo 3D interattivo. Trascina per ruotare, usa la rotella per zoomare e clicca un nodo per aprirlo."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
      />

      <div className="g3-brand" aria-hidden="true">
        <span className="g3-brand-mark">◈</span>
        <span>
          <b>WIZZADD.AI</b>
          <small>LIVE GRAPH / GRAPHIFY</small>
        </span>
      </div>

      <div className="g3-live">
        <span className={activities.some((item) => item.active) ? "is-working" : ""} />
        {activities.some((item) => item.active) ? "WORKING" : "LISTENING"}
      </div>

      {mode === "explore" && (
        <label className="g3-search">
          <span>CERCA NEL SISTEMA</span>
          <input
            value={search}
            onChange={(event) => selectFromSearch(event.target.value)}
            placeholder="file, funzione, area…"
          />
        </label>
      )}

      <aside className="g3-activity-dock" aria-label="Attività agenti">
        <div className="g3-dock-head">
          <span>COSA STA SUCCEDENDO</span>
          <LiveRefresh intervalMs={12000} />
        </div>
        <div className="g3-dock-signal">
          <strong>{activities.filter((item) => item.active).length.toString().padStart(2, "0")}</strong>
          <span>run reali attive</span>
        </div>
        <div className="g3-event-list">
          {displayActivities.length === 0 ? (
            <div className="g3-event-empty">
              <span className="g3-event-orb" />
              <div>
                <strong>Tutto quieto</strong>
                <small>Nessuna run registrata. Il sistema resta in ascolto.</small>
              </div>
            </div>
          ) : (
            displayActivities.map((activity) => (
              <article className="g3-event" key={activity.id}>
                <span className={activity.active ? "active" : ""} />
                <div>
                  <div>
                    <b>{activity.displayName ?? activity.agent}</b>
                    <time>{TIME.format(new Date(activity.startedAt))}</time>
                  </div>
                  <p>{activity.currentStep || activity.summary}</p>
                  <small>{areaLabels.get(activity.area)} · {activity.status}</small>
                </div>
              </article>
            ))
          )}
        </div>
        {collegamenti && (
          <Link className="g3-dock-link" href="/ai">
            APRI CONTROLLO AGENTI <span>↗</span>
          </Link>
        )}
      </aside>

      {selected && (
        <aside className="g3-inspector" aria-label="Dettaglio nodo selezionato">
          <button
            className="g3-inspector-close"
            onClick={() => setSelectedId(null)}
            aria-label="Chiudi dettaglio"
          >
            ×
          </button>
          <div className="g3-inspector-kicker">
            <span style={{ background: AREA_COLORS[selected.area] }} />
            {areaLabels.get(selected.area)}
          </div>
          <h2>{selected.label}</h2>
          <code>{selected.sourceFile}:{selected.sourceLocation}</code>
          <div className="g3-node-meta">
            <span><b>{selected.degree}</b> relazioni</span>
            <span><b>EXTRACTED</b> Graphify</span>
          </div>
          {neighbours.length > 0 && (
            <div className="g3-neighbours">
              <small>COLLEGATO A</small>
              <div>
                {neighbours.map((node) => (
                  <button key={node.id} onClick={() => setSelectedId(node.id)}>
                    {node.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {collegamenti && (
            <Link className="g3-open-area" href={AREA_HREF[selected.area]}>
              Apri area <span>↗</span>
            </Link>
          )}
        </aside>
      )}

      <div className="g3-controls">
        <span><i>↔</i> trascina / orbita</span>
        <span><i>⊕</i> rotella / zoom</span>
        <span><i>◎</i> click / apri</span>
      </div>

      <div className="g3-telemetry">
        <span><b>{GRAPHIFY_MAP.snapshot.nodes}</b> nodi</span>
        <span><b>{GRAPHIFY_MAP.snapshot.edges}</b> relazioni</span>
        <span><b>{liveAgents}</b> live / {agents.length} agenti</span>
      </div>
    </section>
  );
}
