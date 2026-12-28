import { memo, useCallback, useLayoutEffect, useRef, useState } from "react";
import { CITIES, cityLabel, ROUTES, RouteData } from "./map/europe";
import { routePoints } from "./scoring";
import { TTRState, TrainColor } from "./types";

// Track colors. Gray uses a mid-tone so it reads as a color, not as "missing".
export const ROUTE_FILL: Record<TrainColor | "gray", string> = {
  red: "#d8342c",
  orange: "#f08a1c",
  yellow: "#f4cf2e",
  green: "#3f9a4a",
  blue: "#2a7fd0",
  pink: "#d977c6",
  white: "#ffffff",
  black: "#2b2f36",
  gray: "#a8a396",
};

// Background colors for each player's routes and stations, by turn order.
export const PLAYER_COLORS = ["#c62828", "#1565c0", "#2e7d32", "#6a1b9a", "#ef6c00"];

const MAP_BACKGROUND = "#f3e8cd";

// The part of the board that holds the cities and their names.
const VIEW = { x: 0, y: 14, w: 1222, h: 784 };

const CITY_POS = Object.fromEntries(CITIES.map((c) => [c.id, { x: c.x, y: c.y }])) as Record<
  string,
  { x: number; y: number }
>;

const CITY_GAP = 11; // space between a city dot and the first track piece
const PIECE_GAP = 2.5; // space between the pieces of one route
const PARALLEL_OFFSET = 7.5; // distance from the center line for each track of a double
const TRACK_WIDTH = 9; // unclaimed track
const CAR_WIDTH = 13; // claimed train car: about twice as wide as a track
const CAR_STRIPES_ID = "ttr-car-stripes";

// City name placement for crowded spots. Default: up and to the right of the dot.
type LabelPos = { dx: number; dy: number; anchor: "start" | "end" };
const DEFAULT_LABEL: LabelPos = { dx: 10, dy: -10, anchor: "start" };
const LABEL_POS: Record<string, LabelPos> = {
  London: { dx: -11, dy: -8, anchor: "end" },
  Amsterdam: { dx: 14, dy: -14, anchor: "end" },
  Dieppe: { dx: -11, dy: -8, anchor: "end" },
  Paris: { dx: 12, dy: 26, anchor: "start" },
  Bruxelles: { dx: -11, dy: 4, anchor: "end" },
  Brest: { dx: -11, dy: -8, anchor: "end" },
  Essen: { dx: -4, dy: -13, anchor: "end" },
  Frankfurt: { dx: 14, dy: 5, anchor: "start" },
  Sofia: { dx: 14, dy: 5, anchor: "start" },
  Zurich: { dx: -11, dy: -8, anchor: "end" },
  Venezia: { dx: -11, dy: 20, anchor: "end" },
  Wien: { dx: -10, dy: -10, anchor: "end" },
  Zagrab: { dx: -11, dy: 4, anchor: "end" },
  Pamplona: { dx: -11, dy: -8, anchor: "end" },
  Madrid: { dx: -10, dy: -10, anchor: "end" },
  Lisboa: { dx: -30, dy: 27, anchor: "start" },
  Palermo: { dx: -11, dy: 4, anchor: "end" },
  Athina: { dx: -11, dy: -6, anchor: "end" },
  Smyrna: { dx: 0, dy: 24, anchor: "start" },
  Angora: { dx: 0, dy: 24, anchor: "start" },
  Erzurum: { dx: -10, dy: 24, anchor: "start" },
  Constantinople: { dx: 11, dy: 16, anchor: "start" },
  Smolensk: { dx: 0, dy: 24, anchor: "start" },
  Berlin: { dx: -4, dy: -13, anchor: "end" },
  Moskva: { dx: 4, dy: -14, anchor: "start" },
  Riga: { dx: -11, dy: -6, anchor: "end" },
};

// Route geometry never changes, so it is computed once for the whole map.
interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
interface Piece extends Segment {
  // Center, length and angle (degrees), for drawing a rotated train car.
  cx: number;
  cy: number;
  len: number;
}
interface RouteGeometry {
  pieces: Piece[];
  hit: Segment; // the full center line, offset for doubles
  span: Segment; // from the first piece's start to the last piece's end
  angle: number;
}

function buildGeometry(route: RouteData, parallel: RouteData[]): RouteGeometry {
  const a = CITY_POS[route.from];
  const b = CITY_POS[route.to];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;

  // Doubles are drawn side by side, offset along the perpendicular.
  const index = parallel.findIndex((r) => r.id === route.id);
  const offset = parallel.length > 1 ? (index === 0 ? -PARALLEL_OFFSET : PARALLEL_OFFSET) : 0;
  const ox = -uy * offset;
  const oy = ux * offset;

  // One piece per train, spread evenly between the two city dots.
  const span = Math.max(len - CITY_GAP * 2, route.length * 6);
  const start = (len - span) / 2;
  const step = span / route.length;
  const pieces = Array.from({ length: route.length }, (_, i) => {
    const s0 = start + i * step + PIECE_GAP / 2;
    const s1 = start + (i + 1) * step - PIECE_GAP / 2;
    const x1 = a.x + ux * s0 + ox;
    const y1 = a.y + uy * s0 + oy;
    const x2 = a.x + ux * s1 + ox;
    const y2 = a.y + uy * s1 + oy;
    return { x1, y1, x2, y2, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, len: s1 - s0 };
  });
  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  return {
    pieces,
    hit: { x1: a.x + ox, y1: a.y + oy, x2: b.x + ox, y2: b.y + oy },
    span: { x1: first.x1, y1: first.y1, x2: last.x2, y2: last.y2 },
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

const GEOMETRY: Record<string, RouteGeometry> = (() => {
  const groups = new Map<string, RouteData[]>();
  for (const r of ROUTES) groups.set(r.group, [...(groups.get(r.group) ?? []), r]);
  return Object.fromEntries(ROUTES.map((r) => [r.id, buildGeometry(r, groups.get(r.group)!)]));
})();

// Where a city's name goes for a given text size. Bigger text needs more room below the dot.
function labelAt(city: string, size: number) {
  const l = LABEL_POS[city] ?? DEFAULT_LABEL;
  const grow = size - 14;
  const dy = l.dy + (l.dy > 10 ? grow * 0.75 : l.dy > 0 ? grow * 0.35 : 0);
  return { x: CITY_POS[city].x + l.dx, y: CITY_POS[city].y + dy, anchor: l.anchor };
}

type Hover = { kind: "route"; route: RouteData } | { kind: "city"; city: string } | null;
export type CityMark = "open" | "done" | "offer";

interface BoardProps {
  state: TTRState;
  names: Record<string, string>;
  // Returns "Buildable" or the reason this route can't be built by the viewer right now.
  buildStatus: (route: RouteData) => string;
  // Open routes the viewer could claim this second (they glow while the key under the map is
  // hovered) and can never claim (they fade).
  claimable: Set<string>;
  closed: Set<string>;
  selectedRouteId: string | null;
  onSelectRoute: (routeId: string) => void;
  // When set, cities without a station can be clicked to pick a station location.
  stationMode: boolean;
  selectedCity: string | null;
  onSelectCity: (city: string) => void;
  // Cities on the viewer's tickets.
  marks: Record<string, CityMark>;
  // Start and end cities of a ticket being hovered in the ticket list.
  highlightTicket: { from: string; to: string } | null;
  // A player whose trains and stations stand out (everything else is faded).
  highlightPlayer?: string | null;
  // The most recent claim or station, briefly highlighted. `key` restarts the animation.
  recent?: { routeId?: string; city?: string; key: number } | null;
}

export function TicketToRideBoard({
  state,
  names,
  buildStatus,
  claimable,
  closed,
  selectedRouteId,
  onSelectRoute,
  stationMode,
  selectedCity,
  onSelectCity,
  marks,
  highlightTicket,
  highlightPlayer = null,
  recent,
}: BoardProps) {
  // While a player is highlighted, everything that isn't theirs fades back.
  const focusOn = !!highlightPlayer && state.order.includes(highlightPlayer);
  const fadeOf = (owner: string | undefined) => (focusOn && owner !== highlightPlayer ? 0.2 : 1);
  const fadeStyle = (opacity: number) => ({ opacity, transition: "opacity 120ms" });
  const [hover, setHover] = useState<Hover>(null);
  const [showClaimable, setShowClaimable] = useState(false);
  const hoverRoute = useCallback((route: RouteData) => setHover({ kind: "route", route }), []);
  const clearHover = useCallback(() => setHover(null), []);

  // The drawn size, so names stay readable however small the map gets.
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fit = Math.min(size.w / VIEW.w, size.h / VIEW.h);
  const nameSize = fit ? Math.min(21, Math.max(15, 13.5 / fit)) : 17;

  const playerIndex = (playerId: string | undefined) => (playerId ? state.order.indexOf(playerId) : -1);
  const colorOf = (playerId: string | undefined) => {
    const i = playerIndex(playerId);
    return i === -1 ? "#999" : PLAYER_COLORS[i % PLAYER_COLORS.length];
  };
  const initialOf = (playerId: string) => (names[playerId] ?? playerId).trim().charAt(0).toUpperCase() || "?";

  // Unclaimed tracks first, so claimed train cars are drawn on top of everything.
  const open = ROUTES.filter((r) => !state.owners[r.id]);
  const claimed = ROUTES.filter((r) => state.owners[r.id]);
  const recentGeo = recent?.routeId ? GEOMETRY[recent.routeId] : null;
  const recentCity = recent?.city ? CITY_POS[recent.city] : null;

  // The tooltip sits beside what is hovered; the selected route is described in its own panel.
  const tipFor = hover?.kind === "route" && hover.route.id === selectedRouteId ? null : hover;
  const tipAt = () => {
    if (!tipFor || !fit) return null;
    const p =
      tipFor.kind === "city"
        ? CITY_POS[tipFor.city]
        : {
            x: (CITY_POS[tipFor.route.from].x + CITY_POS[tipFor.route.to].x) / 2,
            y: (CITY_POS[tipFor.route.from].y + CITY_POS[tipFor.route.to].y) / 2,
          };
    const x = (size.w - VIEW.w * fit) / 2 + (p.x - VIEW.x) * fit;
    const y = (size.h - VIEW.h * fit) / 2 + (p.y - VIEW.y) * fit;
    const above = y > size.h * 0.4;
    return {
      left: Math.min(size.w - 140, Math.max(140, x)),
      top: above ? y - 26 : y + 26,
      transform: `translate(-50%, ${above ? "-100%" : "0"})`,
    };
  };
  const tipStyle = tipAt();

  return (
    <div className="ttr-board">
      <div className="ttr-board-box" ref={box}>
        <svg
          className="ttr-board-svg"
          viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
          role="img"
          aria-label="Map of Europe with train routes"
        >
          <defs>
            {/* Diagonal hatching laid over claimed train cars so they never read as open track. */}
            <pattern id={CAR_STRIPES_ID} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={2} height={5} fill="#000" opacity={0.38} />
            </pattern>
          </defs>
          <g style={fadeStyle(focusOn ? 0.3 : 1)}>
            {open.map((route) => (
              <OpenTrack
                key={route.id}
                route={route}
                selected={route.id === selectedRouteId}
                hovered={hover?.kind === "route" && hover.route.id === route.id}
                claimable={showClaimable && claimable.has(route.id)}
                closed={closed.has(route.id)}
                onHover={hoverRoute}
                onLeave={clearHover}
                onSelect={onSelectRoute}
              />
            ))}
          </g>

          {/* Bright glow under every train of the highlighted player. */}
          {focusOn &&
            claimed
              .filter((r) => state.owners[r.id] === highlightPlayer)
              .map((r) => (
                <line
                  key={`focus-${r.id}`}
                  {...GEOMETRY[r.id].span}
                  stroke="#ffd54f"
                  strokeWidth={CAR_WIDTH + 16}
                  strokeLinecap="round"
                  opacity={0.9}
                  style={{ pointerEvents: "none" }}
                />
              ))}

          {recentGeo && (
            <line
              key={`recent-${recent!.key}`}
              className="ttr-recent"
              {...recentGeo.span}
              stroke="#ffb300"
              strokeWidth={CAR_WIDTH + 20}
              strokeLinecap="round"
              style={{ pointerEvents: "none" }}
            />
          )}

          {claimed.map((route) => {
            const owner = state.owners[route.id];
            return (
              <g key={route.id} style={fadeStyle(fadeOf(owner))}>
                <ClaimedTrain
                  route={route}
                  color={colorOf(owner)}
                  initial={initialOf(owner)}
                  hovered={hover?.kind === "route" && hover.route.id === route.id}
                  onHover={hoverRoute}
                  onLeave={clearHover}
                />
              </g>
            );
          })}

          {recentCity && (
            <circle
              key={`recent-city-${recent!.key}`}
              className="ttr-recent"
              cx={recentCity.x}
              cy={recentCity.y}
              r={24}
              fill="#ffb300"
              style={{ pointerEvents: "none" }}
            />
          )}

          {CITIES.map((city) => {
            const p = CITY_POS[city.id];
            const owner = state.stations[city.id];
            const pickable = stationMode && !owner;
            const isSelected = selectedCity === city.id;
            const mark = marks[city.id];
            const label = labelAt(city.id, nameSize);
            return (
              <g
                key={city.id}
                onMouseEnter={() => setHover({ kind: "city", city: city.id })}
                onMouseLeave={clearHover}
                onClick={() => {
                  if (pickable) onSelectCity(city.id);
                }}
                onKeyDown={(e) => {
                  if (pickable && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onSelectCity(city.id);
                  }
                }}
                tabIndex={pickable ? 0 : undefined}
                role={pickable ? "button" : undefined}
                aria-label={pickable ? `Build a station in ${cityLabel(city.id)}` : undefined}
                style={{ cursor: pickable ? "pointer" : "default", outline: "none" }}
                className={pickable ? "ttr-city-pick" : undefined}
              >
                {pickable && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isSelected ? 20 : 17}
                    fill={isSelected ? "#ffc94d" : "rgba(255,255,255,0.75)"}
                    stroke={isSelected ? "#7a1f2b" : "#6d5b3f"}
                    strokeWidth={isSelected ? 4 : 2}
                    strokeDasharray={isSelected ? undefined : "4 3"}
                  />
                )}
                {owner ? (
                  <g style={fadeStyle(fadeOf(owner))}>
                    {mark && <circle cx={p.x} cy={p.y} r={17} fill="#fff" stroke={MARK_FILL[mark]} strokeWidth={4} />}
                    {focusOn && owner === highlightPlayer && (
                      <circle cx={p.x} cy={p.y} r={16} fill="#ffd54f" opacity={0.9} />
                    )}
                    <StationMarker x={p.x} y={p.y} color={colorOf(owner)} />
                  </g>
                ) : mark ? (
                  <MarkedCity x={p.x} y={p.y} mark={mark} />
                ) : (
                  <circle cx={p.x} cy={p.y} r={7.5} fill="#fff" stroke="#3a3026" strokeWidth={3} />
                )}
                <text
                  x={label.x}
                  y={label.y}
                  textAnchor={label.anchor}
                  fontSize={nameSize}
                  fontWeight={mark ? 800 : 600}
                  fill={mark ? MARK_FILL[mark] : "#2a2119"}
                  stroke={MAP_BACKGROUND}
                  strokeWidth={5}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  style={{ userSelect: "none", pointerEvents: "none" }}
                >
                  {cityLabel(city.id)}
                </text>
              </g>
            );
          })}

          {/* Hovered route: its two cities, drawn above everything. */}
          {!highlightTicket && hover?.kind === "route" && (
            <g style={{ pointerEvents: "none" }}>
              {[hover.route.from, hover.route.to].map((city) => (
                <CityCallout key={city} city={city} strong={false} size={nameSize} />
              ))}
            </g>
          )}

          {/* Hovered ticket: the rest of the map dims and both cities stand out on top. */}
          {highlightTicket && CITY_POS[highlightTicket.from] && CITY_POS[highlightTicket.to] && (
            <g style={{ pointerEvents: "none" }}>
              <rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} fill={MAP_BACKGROUND} opacity={0.55} />
              <line
                x1={CITY_POS[highlightTicket.from].x}
                y1={CITY_POS[highlightTicket.from].y}
                x2={CITY_POS[highlightTicket.to].x}
                y2={CITY_POS[highlightTicket.to].y}
                stroke="#7a1f2b"
                strokeWidth={4}
                strokeDasharray="10 8"
                strokeLinecap="round"
                opacity={0.75}
              />
              {[highlightTicket.from, highlightTicket.to].map((city) => (
                <CityCallout key={city} city={city} strong size={nameSize} />
              ))}
            </g>
          )}
        </svg>
        {tipFor && tipStyle && (
          <div className="ttr-tip" style={tipStyle}>
            <HoverInfo hover={tipFor} state={state} names={names} buildStatus={buildStatus} />
          </div>
        )}
      </div>
      <Legend claimable={claimable.size} on={showClaimable && claimable.size > 0} onShow={setShowClaimable} />
    </div>
  );
}

const MARK_FILL: Record<CityMark, string> = { open: "#7a1f2b", done: "#1f6b3a", offer: "#7a1f2b" };

const STAR = "M5 0.3 6.4 3.5 9.8 3.8 7.2 6.1 8 9.5 5 7.7 2 9.5 2.8 6.1 0.2 3.8 3.6 3.5Z";

// A city on one of your tickets: a solid disc with a star, or a tick once it's connected.
function MarkedCity({ x, y, mark }: { x: number; y: number; mark: CityMark }) {
  return (
    <g>
      <circle cx={x} cy={y} r={13} fill={MARK_FILL[mark]} stroke="#fff" strokeWidth={2.5} />
      {mark === "done" ? (
        <path
          d={`M${x - 6} ${y} l4.5 5 l8 -9.5`}
          fill="none"
          stroke="#fff"
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path d={STAR} fill="#ffd97a" transform={`translate(${x - 8.5} ${y - 8.5}) scale(1.7)`} />
      )}
    </g>
  );
}

// A highlighted city drawn on top of the map: a ring (pulsing when `strong`), the dot,
// and its name on a dark red tag.
function CityCallout({ city, strong, size }: { city: string; strong: boolean; size: number }) {
  const p = CITY_POS[city];
  if (!p) return null;
  const label = labelAt(city, size);
  const text = cityLabel(city);
  const color = strong ? "#7a1f2b" : "#a8741a";
  return (
    <g>
      {strong && (
        <circle className="ttr-ticket-pulse" cx={p.x} cy={p.y} r={18} fill="none" stroke={color} strokeWidth={4} />
      )}
      <circle
        cx={p.x}
        cy={p.y}
        r={strong ? 17 : 13}
        fill={strong ? "rgba(255, 201, 77, 0.6)" : "rgba(255, 213, 79, 0.45)"}
        stroke={color}
        strokeWidth={strong ? 4 : 2.5}
      />
      <circle cx={p.x} cy={p.y} r={7} fill="#fff" stroke="#1f1f1f" strokeWidth={2.5} />
      <text
        x={label.x}
        y={label.y}
        textAnchor={label.anchor}
        fontSize={strong ? size + 3 : size}
        fontWeight={800}
        fill={strong ? "#fff" : "#1f1f1f"}
        stroke={strong ? color : "#fff3c4"}
        strokeWidth={strong ? 7 : 5}
        strokeLinejoin="round"
        paintOrder="stroke"
        style={{ userSelect: "none" }}
      >
        {text}
      </text>
    </g>
  );
}

// A station: a small house shape in the owner's color with a dark outline.
function StationMarker({ x, y, color }: { x: number; y: number; color: string }) {
  const d = `M ${x - 10} ${y + 9} L ${x - 10} ${y - 3} L ${x} ${y - 13} L ${x + 10} ${y - 3} L ${x + 10} ${y + 9} Z`;
  return (
    <g>
      <path d={d} fill="none" stroke="#fff" strokeWidth={5} strokeLinejoin="round" />
      <path d={d} fill={color} stroke="#111" strokeWidth={2} strokeLinejoin="round" />
    </g>
  );
}

// An unclaimed route: thin colored track pieces with a dark border (heavy for tunnels).
const OpenTrack = memo(function OpenTrack({
  route,
  selected,
  hovered,
  claimable,
  closed,
  onHover,
  onLeave,
  onSelect,
}: {
  route: RouteData;
  selected: boolean;
  hovered: boolean;
  claimable: boolean;
  closed: boolean;
  onHover: (route: RouteData) => void;
  onLeave: () => void;
  onSelect: (routeId: string) => void;
}) {
  const g = GEOMETRY[route.id];
  const fill = ROUTE_FILL[route.color];
  const borderColor = route.tunnel ? "#1c1712" : "#6b5f4e";
  const borderWidth = route.tunnel ? TRACK_WIDTH + 5 : TRACK_WIDTH + 2.4;

  return (
    <g
      data-route={route.id}
      onMouseEnter={() => onHover(route)}
      onMouseLeave={onLeave}
      onClick={() => onSelect(route.id)}
      style={{ cursor: "pointer" }}
      opacity={closed && !selected && !hovered ? 0.3 : undefined}
    >
      {claimable && !selected && (
        <line
          className="ttr-claimable"
          {...g.span}
          stroke="#ffb300"
          strokeWidth={TRACK_WIDTH + 13}
          strokeLinecap="round"
        />
      )}
      {/* Wide invisible hit area so thin routes are easy to hover and tap. */}
      <line {...g.hit} stroke="transparent" strokeWidth={16} />
      {(selected || hovered) && (
        <line
          {...g.span}
          stroke={selected ? "#7a1f2b" : "#ffd97a"}
          strokeWidth={TRACK_WIDTH + 15}
          strokeLinecap="round"
          opacity={0.9}
        />
      )}
      {g.pieces.map((p, i) => (
        <g key={i}>
          <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={borderColor} strokeWidth={borderWidth} />
          <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={fill} strokeWidth={TRACK_WIDTH} />
          {/* Ferry: the first pieces carry a dot, one per required rainbow card. */}
          {i < route.locos && (
            <circle cx={p.cx} cy={p.cy} r={3.6} fill="#fff" stroke="#1c1712" strokeWidth={1.6} />
          )}
        </g>
      ))}
    </g>
  );
});

// A claimed route: one train car per piece, about twice as wide as an open track, with a
// white-and-black outline, windows, and the owner's initial on the middle car. This
// reads as "owned" even when the player's color matches the route color.
const ClaimedTrain = memo(function ClaimedTrain({
  route,
  color,
  initial,
  hovered,
  onHover,
  onLeave,
}: {
  route: RouteData;
  color: string;
  initial: string;
  hovered: boolean;
  onHover: (route: RouteData) => void;
  onLeave: () => void;
}) {
  const g = GEOMETRY[route.id];
  const middle = Math.floor((g.pieces.length - 1) / 2);
  // Keep text upright whatever direction the route runs.
  const textAngle = g.angle > 90 || g.angle < -90 ? g.angle + 180 : g.angle;

  return (
    <g onMouseEnter={() => onHover(route)} onMouseLeave={onLeave}>
      <line {...g.hit} stroke="transparent" strokeWidth={18} />
      {/* Soft halo in the player's color along the whole route. */}
      <line
        {...g.span}
        stroke={color}
        strokeWidth={CAR_WIDTH + (hovered ? 14 : 9)}
        strokeLinecap="round"
        opacity={hovered ? 0.45 : 0.28}
      />
      {g.pieces.map((p, i) => {
        const w = p.len + 1; // cars nearly touch, like a coupled train
        const transform = `translate(${p.cx} ${p.cy}) rotate(${g.angle})`;
        return (
          <g key={i} transform={transform}>
            <rect
              x={-w / 2}
              y={-CAR_WIDTH / 2}
              width={w}
              height={CAR_WIDTH}
              rx={3.5}
              fill={color}
              stroke="#fff"
              strokeWidth={4.5}
            />
            <rect
              x={-w / 2}
              y={-CAR_WIDTH / 2}
              width={w}
              height={CAR_WIDTH}
              rx={3.5}
              fill={color}
              stroke="#111"
              strokeWidth={1.8}
            />
            <rect
              x={-w / 2}
              y={-CAR_WIDTH / 2}
              width={w}
              height={CAR_WIDTH}
              rx={3.5}
              fill={`url(#${CAR_STRIPES_ID})`}
            />
            {i === middle ? null : (
              <>
                <rect x={-w / 2 + w * 0.2} y={-2.2} width={Math.min(5, w * 0.22)} height={4.4} rx={1} fill="#fff" opacity={0.9} />
                <rect x={w / 2 - w * 0.2 - Math.min(5, w * 0.22)} y={-2.2} width={Math.min(5, w * 0.22)} height={4.4} rx={1} fill="#fff" opacity={0.9} />
              </>
            )}
          </g>
        );
      })}
      <text
        x={g.pieces[middle].cx}
        y={g.pieces[middle].cy}
        transform={`rotate(${textAngle} ${g.pieces[middle].cx} ${g.pieces[middle].cy})`}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={13}
        fontWeight={800}
        fill="#fff"
        stroke="#111"
        strokeWidth={2}
        paintOrder="stroke"
        style={{ pointerEvents: "none", userSelect: "none", fontFamily: "Source Sans 3, system-ui, sans-serif" }}
      >
        {initial}
      </text>
    </g>
  );
});

function HoverInfo({
  hover,
  state,
  names,
  buildStatus,
}: {
  hover: NonNullable<Hover>;
  state: TTRState;
  names: Record<string, string>;
  buildStatus: (route: RouteData) => string;
}) {
  if (hover.kind === "city") {
    const owner = state.stations[hover.city];
    return (
      <>
        <strong>{cityLabel(hover.city)}</strong>
        <span>{owner ? `${names[owner] ?? owner}'s station` : "No station here"}</span>
      </>
    );
  }
  const r = hover.route;
  const owner = state.owners[r.id];
  const status = buildStatus(r);
  const ok = status.startsWith("Buildable");
  return (
    <>
      <strong>
        {cityLabel(r.from)} – {cityLabel(r.to)}
      </strong>
      <span className="ttr-tip-what">
        {r.color !== "gray" && <i style={{ background: ROUTE_FILL[r.color] }} />}
        {routeNeeds(r)} · {routePoints(r.length)} {routePoints(r.length) === 1 ? "point" : "points"}
      </span>
      {owner ? (
        <span>Claimed by {names[owner] ?? owner}</span>
      ) : (
        <span className={ok ? "ttr-ok" : "ttr-bad"}>{status}</span>
      )}
    </>
  );
}

// What a route takes, in words: "4 blue", "3 of any one color, 1 must be a rainbow".
export function routeNeeds(r: RouteData): string {
  const base = r.color === "gray" ? `${r.length} of any one color` : `${r.length} ${r.color}`;
  const ferry = r.locos > 0 ? `, ${r.locos} must be ${r.locos > 1 ? "rainbows" : "a rainbow"}` : "";
  return base + ferry + (r.tunnel ? ", tunnel" : "");
}

// What the marks on the map mean. Hovering (or tapping) the first entry lights up every route
// you can claim right now, so the map stays calm the rest of the time.
function Legend({ claimable, on, onShow }: { claimable: number; on: boolean; onShow: (on: boolean) => void }) {
  const sample = (border: string, borderWidth: number, dot: boolean) => (
    <svg width={36} height={20} aria-hidden="true">
      <line x1={4} y1={10} x2={32} y2={10} stroke={border} strokeWidth={borderWidth} />
      <line x1={4} y1={10} x2={32} y2={10} stroke={ROUTE_FILL.gray} strokeWidth={TRACK_WIDTH} />
      {dot && <circle cx={18} cy={10} r={3.6} fill="#fff" stroke="#1c1712" strokeWidth={1.6} />}
    </svg>
  );
  return (
    <div className="ttr-legend">
      {claimable > 0 && (
        <button
          type="button"
          aria-pressed={on}
          onPointerEnter={(e) => e.pointerType === "mouse" && onShow(true)}
          onPointerLeave={(e) => e.pointerType === "mouse" && onShow(false)}
          onPointerUp={(e) => e.pointerType !== "mouse" && onShow(!on)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") onShow(!on);
          }}
        >
          Show the {claimable === 1 ? "route" : `${claimable} routes`} you can claim
        </button>
      )}
      <span>{sample("#1c1712", TRACK_WIDTH + 5, false)} tunnel, may cost extra</span>
      <span>{sample("#6b5f4e", TRACK_WIDTH + 2.4, true)} ferry, a rainbow per dot</span>
      <span>
        <svg width={24} height={24} viewBox="0 0 28 28" aria-hidden="true">
          <MarkedCity x={14} y={14} mark="open" />
        </svg>
        on your tickets
      </span>
    </div>
  );
}
