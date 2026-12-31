import { TraitKey } from "./types";

const shade = (c: string, p: number) => `color-mix(in srgb, ${c} ${100 - p}%, #1b1208)`;
const tint = (c: string, p: number) => `color-mix(in srgb, ${c} ${100 - p}%, #ffffff)`;

// A drawing of a species that grows with its Body Size and shows some of its traits:
// a long neck, horns, a shell, teeth, a fat belly, a curled tail, fur, frills and so on.
// `traits` should only list the traits the viewer is allowed to see.
export function Creature({ body, traits, color, name }: { body: number; traits: TraitKey[]; color: string; name: string }) {
  const has = (k: TraitKey) => traits.includes(k);
  const scale = 0.62 + body * 0.075;
  const fat = has("fat");
  const rx = 30 * (fat ? 1.15 : 1);
  const ry = 16 * (fat ? 1.2 : 1);
  const cx = 52;
  const cy = 52;
  const neck = has("longneck");
  const hx = neck ? 90 : 84;
  const hy = neck ? 14 : 40;
  const dk = shade(color, 35);
  const lt = tint(color, 45);
  const legTop = cy + ry - 8;
  const round = { strokeLinecap: "round" as const, fill: "none" };

  return (
    <svg viewBox="0 0 124 84" role={name ? "img" : undefined} aria-label={name || undefined} aria-hidden={name ? undefined : true} className="aop-creature">
      <g transform={`translate(58 77) scale(${scale}) translate(-58 -77)`}>
        {has("burrowing") && <path d="M70 77 q14 -14 30 0 Z" style={{ fill: "#8a5a2e" }} />}
        {has("migratory") && (
          <path
            d={`M${cx - rx - 26} ${cy - 6} h16 M${cx - rx - 32} ${cy + 4} h20 M${cx - rx - 24} ${cy + 14} h14`}
            style={{ ...round, stroke: "var(--ink)", strokeWidth: 2.2, opacity: 0.45 }}
          />
        )}
        <ellipse cx="58" cy="77" rx="40" ry="4.5" style={{ fill: "#00000030" }} />
        {[cx - 20, cx - 8, cx + 8, cx + 20].map((x, i) => (
          <rect key={x} x={x - 3.5} y={legTop} width="7.5" height={77 - legTop} rx="3.5" style={{ fill: i % 2 ? color : dk }} />
        ))}
        <path
          d={
            has("climbing")
              ? `M${cx - rx + 3} ${cy - 2} q-16 -2 -15 -16 q1 -8 8 -6 q4 2 1 6`
              : `M${cx - rx + 3} ${cy - 2} q-12 -4 -16 -15`
          }
          style={{ ...round, stroke: dk, strokeWidth: 4 }}
        />
        <path
          d={
            neck
              ? `M${cx + rx * 0.55} ${cy - 6} Q${cx + rx + 4} ${cy - 22} ${hx - 4} ${hy + 6}`
              : `M${cx + rx * 0.6} ${cy - 4} L${hx - 4} ${hy + 2}`
          }
          style={{ ...round, stroke: color, strokeWidth: neck ? 10 : 12 }}
        />
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} style={{ fill: color }} />
        <path
          d={`M${cx - rx * 0.9} ${cy + 4} Q${cx} ${cy + ry * 1.5} ${cx + rx * 0.9} ${cy + 4} Q${cx} ${cy + ry * 0.7} ${cx - rx * 0.9} ${cy + 4}`}
          style={{ fill: dk, opacity: 0.55 }}
        />
        <path
          d={`M${cx - rx * 0.6} ${cy - ry * 0.55} Q${cx} ${cy - ry * 1.05} ${cx + rx * 0.6} ${cy - ry * 0.55}`}
          style={{ ...round, stroke: lt, strokeWidth: 3, opacity: 0.8 }}
        />
        {has("hardshell") && (
          <>
            <path
              d={`M${cx - rx - 2} ${cy + 1} A${rx + 2} ${ry * 1.55} 0 0 1 ${cx + rx + 2} ${cy + 1} Z`}
              style={{ fill: "#8b8f5a", stroke: "#4f5230", strokeWidth: 2 }}
            />
            <path
              d={`M${cx - 12} ${cy + 1} L${cx - 7} ${cy - ry} M${cx + 12} ${cy + 1} L${cx + 7} ${cy - ry} M${cx - rx + 6} ${cy - 8} H${cx + rx - 6}`}
              style={{ fill: "none", stroke: "#4f5230", strokeWidth: 2 }}
            />
          </>
        )}
        {has("fur") && (
          <path
            d={`M${cx - rx * 0.85} ${cy - ry * 0.45} ${Array.from({ length: 9 }, (_, i) => {
              const x = cx - rx * 0.85 + ((i + 0.5) * rx * 1.7) / 9;
              return `L${x.toFixed(1)} ${(cy - ry * (i % 2 ? 0.95 : 1.35)).toFixed(1)}`;
            }).join(" ")} L${cx + rx * 0.85} ${cy - ry * 0.45}`}
            style={{ fill: dk, stroke: dk, strokeWidth: 1.5, strokeLinejoin: "round" }}
          />
        )}
        {has("mud") && (
          <>
            <ellipse cx={cx - 10} cy={cy + 6} rx="7" ry="4" style={{ fill: "#6b4a26", opacity: 0.85 }} />
            <ellipse cx={cx + 12} cy={cy + 9} rx="5" ry="3" style={{ fill: "#6b4a26", opacity: 0.85 }} />
            <ellipse cx={cx + 2} cy={cy - 4} rx="4" ry="2.5" style={{ fill: "#6b4a26", opacity: 0.7 }} />
          </>
        )}
        {has("herding") && (
          <>
            <ellipse cx={cx - 14} cy={cy + 2} rx="6" ry="4" style={{ fill: lt, opacity: 0.7 }} />
            <ellipse cx={cx + 4} cy={cy + 6} rx="5" ry="3.5" style={{ fill: lt, opacity: 0.7 }} />
          </>
        )}
        {has("horns") && (
          <path
            d={`M${hx - 5} ${hy - 7} q-6 -9 1 -15 M${hx + 3} ${hy - 8} q2 -10 9 -12`}
            style={{ ...round, stroke: "#f4ead2", strokeWidth: 3.5 }}
          />
        )}
        {has("frills") && (
          <path
            d={`M${hx - 4} ${hy - 13} L${hx - 17} ${hy - 10} L${hx - 9} ${hy - 4} L${hx - 19} ${hy + 1} L${hx - 9} ${hy + 5} L${hx - 15} ${hy + 13} L${hx - 3} ${hy + 9} Z`}
            style={{ fill: lt, stroke: dk, strokeWidth: 1.5, strokeLinejoin: "round" }}
          />
        )}
        <circle cx={hx} cy={hy} r="10" style={{ fill: color }} />
        <ellipse cx={hx + 9} cy={hy + 3} rx="7" ry="5" style={{ fill: color }} />
        {has("hibernation") ? (
          <>
            <path d={`M${hx - 1} ${hy - 3} q3 2.5 6 0`} style={{ ...round, stroke: "#1b1208", strokeWidth: 1.6 }} />
            <text x={hx + 12} y={hy - 12} className="aop-creature-z">
              z
            </text>
            <text x={hx + 18} y={hy - 20} className="aop-creature-z aop-creature-z2">
              Z
            </text>
          </>
        ) : (
          <>
            {has("nocturnal") && <circle cx={hx + 2} cy={hy - 3} r="4.6" style={{ fill: "#f3e27a" }} />}
            <circle cx={hx + 2} cy={hy - 3} r={has("nocturnal") ? 3.2 : 2.4} style={{ fill: "#1b1208" }} />
            <circle cx={hx + 2.8} cy={hy - 3.8} r="0.8" style={{ fill: "#fff" }} />
          </>
        )}
        {has("carnivore") ? (
          <>
            <path d={`M${hx - 2} ${hy - 7} l7 2.5`} style={{ ...round, stroke: "#1b1208", strokeWidth: 2 }} />
            <path d={`M${hx + 4} ${hy + 6} H${hx + 16}`} style={{ stroke: "#7a1a0c", strokeWidth: 2 }} />
            <path d={`M${hx + 5} ${hy + 6} l1.8 4 l1.8 -4 l1.8 4 l1.8 -4 l1.8 4 l1.8 -4`} style={{ fill: "#fff" }} />
          </>
        ) : (
          <path d={`M${hx + 8} ${hy + 6} q4 2 8 -1`} style={{ ...round, stroke: dk, strokeWidth: 1.6 }} />
        )}
        {has("warning") && (
          <path
            d={`M${hx + 20} ${hy - 9} q5 6 0 12 M${hx + 25} ${hy - 13} q8 10 0 20`}
            style={{ ...round, stroke: "var(--ink)", strokeWidth: 2 }}
          />
        )}
      </g>
    </svg>
  );
}

// The Watering Hole, with one token per plant food (up to 48 drawn). Given the food before a change, tokens
// that were eaten fade out and new ones drop in.
export function WateringHole({ food, prev = null }: { food: number; prev?: number | null }) {
  const tokens = [];
  const was = prev ?? food;
  for (let k = 0; k < Math.min(Math.max(food, was), 48); k++) {
    const r = Math.sqrt((k + 0.5) / 48);
    const a = k * 2.39996;
    const x = 160 + r * 104 * Math.cos(a);
    const y = 74 + r * 38 * Math.sin(a);
    tokens.push(
      <g key={k} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
        <g
          className={k >= food ? "aop-token-gone" : k >= was ? "aop-token-new" : undefined}
          style={k >= was && k < food ? { animationDelay: `${Math.min(k - was, 20) * 40}ms` } : undefined}
        >
          <circle r="7.5" fill="#4f9a34" stroke="#2c5e17" strokeWidth="1.5" />
          <path d="M-3 3 Q-3 -4 4 -4 Q4 3 -3 3 Z" fill="#a9dc7a" />
        </g>
      </g>,
    );
  }
  const reeds: [number, number][] = [[22, 70], [32, 62], [40, 74], [282, 66], [292, 74], [300, 60]];
  return (
    <svg className="aop-hole" viewBox="0 0 320 150" role="img" aria-label={`Watering Hole with ${food} plant food`}>
      <defs>
        <linearGradient id="aop-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#74c6ea" />
          <stop offset="1" stopColor="#2479ab" />
        </linearGradient>
      </defs>
      <ellipse cx="160" cy="80" rx="152" ry="64" fill="#b07a40" />
      <ellipse cx="160" cy="77" rx="138" ry="55" fill="#8a5a2e" />
      <ellipse cx="160" cy="75" rx="130" ry="50" fill="url(#aop-water)" />
      <path d="M62 52 Q160 24 258 52" stroke="#fff" strokeOpacity=".4" strokeWidth="3" fill="none" strokeLinecap="round" />
      <ellipse cx="58" cy="118" rx="11" ry="6" fill="#9b9483" />
      <ellipse cx="262" cy="122" rx="14" ry="7" fill="#a8a190" />
      <ellipse cx="276" cy="114" rx="8" ry="5" fill="#8d8676" />
      {reeds.map(([x, y]) => (
        <g key={x}>
          <path d={`M${x} ${y + 40} q-3 -24 2 -${y - 20}`} stroke="#4f7d2a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx={x + 2} cy={y - 20} rx="3" ry="8" fill="#7a4a1f" />
        </g>
      ))}
      {tokens}
      <text x="160" y="144" textAnchor="middle" className="aop-hole-label">
        WATERING HOLE
      </text>
      {prev !== null && prev !== food && (
        <text x="276" y="80" textAnchor="middle" className={`aop-hole-delta${food < prev ? " aop-neg" : ""}`}>
          {food > prev ? "+" : "−"}
          {Math.abs(food - prev)}
        </text>
      )}
      {food === 0 ? (
        <text x="160" y="86" textAnchor="middle" className="aop-hole-label">
          no plant food
        </text>
      ) : (
        <>
          <circle cx="276" cy="36" r="24" fill="#2c6b1a" stroke="#fff" strokeWidth="3" />
          <text x="276" y="47" textAnchor="middle" className="aop-hole-count">
            {food}
          </text>
        </>
      )}
    </svg>
  );
}
