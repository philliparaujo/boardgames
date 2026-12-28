import { ComponentType, ReactNode } from "react";
import { Creature } from "./evolution/Creature";
import { FoodArt } from "./sushiGoParty/art";

// Cover art for the lobby tiles and waiting rooms: one original drawing per game, 240x160.
const Art = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice" className="cover-art" aria-hidden="true">
    {children}
  </svg>
);

function TicketToRideCover() {
  return (
    <Art>
      <rect width="240" height="160" fill="#f7d9a0" />
      <circle cx="184" cy="52" r="26" fill="#fff1c9" />
      <path d="M0 96 L46 48 L78 84 L112 40 L160 92 L196 62 L240 98 V160 H0 Z" fill="#7fa7b8" />
      <path d="M46 48 L58 62 L46 66 L36 58 Z M112 40 L126 55 L112 60 L100 54 Z" fill="#fff" />
      <path d="M0 108 Q60 86 120 104 T240 100 V160 H0 Z" fill="#5d8a5a" />
      <path d="M0 160 V130 H240 V160 Z" fill="#8c5a3a" />
      {[20, 80, 140, 200].map((x) => (
        <path key={x} d={`M${x} 160 V152 a20 16 0 0 1 40 0 V160 Z`} fill="#f7d9a0" />
      ))}
      <rect y="126" width="240" height="6" fill="#3d2a22" />
      <g fill="#fff" opacity=".85">
        <circle cx="150" cy="54" r="9" />
        <circle cx="136" cy="44" r="12" />
        <circle cx="116" cy="38" r="8" />
      </g>
      <g>
        <rect x="26" y="88" width="50" height="32" rx="4" fill="#c0392b" />
        {[32, 47, 62].map((x) => (
          <rect key={x} x={x} y="94" width="10" height="11" rx="2" fill="#ffe9b0" />
        ))}
        <rect x="76" y="114" width="8" height="4" fill="#2b2b33" />
        <rect x="84" y="78" width="30" height="42" rx="4" fill="#1d3557" />
        <rect x="80" y="74" width="38" height="7" rx="3" fill="#d9a441" />
        <rect x="91" y="86" width="16" height="13" rx="2" fill="#ffe9b0" />
        <rect x="112" y="92" width="54" height="26" rx="11" fill="#1d3557" />
        <rect x="124" y="92" width="5" height="26" fill="#d9a441" />
        <rect x="142" y="92" width="5" height="26" fill="#d9a441" />
        <path d="M150 92 V74 h-3 v-6 h16 v6 h-3 v18 Z" fill="#2b2b33" />
        <path d="M164 118 l16 8 h-24 Z" fill="#c0392b" />
        {[36, 66, 94, 122, 146].map((x) => (
          <g key={x}>
            <circle cx={x} cy="121" r="8" fill="#2b2b33" />
            <circle cx={x} cy="121" r="3" fill="#d9a441" />
          </g>
        ))}
      </g>
    </Art>
  );
}

function PowerGridCover() {
  const towers: [number, number, number][] = [
    [0, 78, 30], [28, 58, 26], [52, 88, 32], [82, 44, 28], [108, 72, 26], [132, 54, 30], [160, 84, 28], [186, 62, 26], [210, 76, 30],
  ];
  return (
    <Art>
      <rect width="240" height="160" fill="#12284c" />
      <circle cx="196" cy="34" r="16" fill="#ffd23f" opacity=".25" />
      <circle cx="196" cy="34" r="10" fill="#ffe58a" />
      {towers.map(([x, y, w], k) => (
        <g key={x}>
          <rect x={x} y={y} width={w} height={160 - y} fill={k % 2 ? "#23457c" : "#1b3765"} />
          {Array.from({ length: 12 }, (_, i) => {
            const wy = y + 8 + Math.floor(i / 3) * 14;
            return (
              wy < 130 && (
                <rect key={i} x={x + 5 + (i % 3) * 7} y={wy} width="4" height="7" fill={(i * 7 + k * 5) % 4 ? "#ffd23f" : "#35598f"} />
              )
            );
          })}
        </g>
      ))}
      <path d="M0 40 Q60 74 120 38 T240 60" stroke="#8fb3ea" strokeWidth="2" fill="none" />
      <path d="M0 48 Q60 82 120 46 T240 68" stroke="#8fb3ea" strokeWidth="2" fill="none" />
      <rect y="134" width="240" height="26" fill="#0c1c37" />
      <path d="M128 18 L92 92 H116 L102 146 L150 66 H124 Z" fill="#ffd23f" stroke="#12284c" strokeWidth="5" strokeLinejoin="round" />
    </Art>
  );
}

function EverdellCover() {
  return (
    <Art>
      <rect width="240" height="160" fill="#cfe9dd" />
      <circle cx="42" cy="36" r="17" fill="#ffc94d" />
      <path d="M204 18 a19 19 0 1 0 14 30 a15 15 0 0 1 -14 -30 Z" fill="#fff" />
      <path d="M0 112 Q50 88 110 108 T240 98 V160 H0 Z" fill="#86b86f" />
      <path d="M104 142 Q112 92 100 66 H142 Q130 92 140 142 Q120 150 104 142 Z" fill="#7b4f33" />
      <g fill="#3f7f4c">
        <circle cx="86" cy="56" r="27" />
        <circle cx="154" cy="56" r="27" />
        <circle cx="120" cy="36" r="32" />
      </g>
      <g fill="#5a9c57">
        <circle cx="98" cy="46" r="16" />
        <circle cx="140" cy="38" r="18" />
        <circle cx="118" cy="64" r="16" />
      </g>
      <path d="M112 142 V122 a9 9 0 0 1 18 0 V142 Z" fill="#c2452d" />
      <circle cx="126" cy="131" r="1.6" fill="#ffd98a" />
      <circle cx="121" cy="100" r="6" fill="#ffd98a" stroke="#54331f" strokeWidth="2" />
      <g>
        <path d="M30 142 V120 L52 104 L74 120 V142 Z" fill="#f3e2bd" />
        <path d="M24 122 L52 100 L80 122" stroke="#a5402b" strokeWidth="7" fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M46 142 V130 a6 6 0 0 1 12 0 V142 Z" fill="#7b4f33" />
      </g>
      <g>
        <rect x="183" y="122" width="12" height="22" rx="5" fill="#fbf0da" />
        <path d="M168 126 a21 18 0 0 1 42 0 Z" fill="#d9503a" />
        <circle cx="181" cy="118" r="3" fill="#fff" />
        <circle cx="193" cy="113" r="3.4" fill="#fff" />
        <circle cx="202" cy="121" r="2.6" fill="#fff" />
      </g>
      <path d="M0 140 Q80 130 140 142 T240 138 V160 H0 Z" fill="#5a9c57" />
    </Art>
  );
}

function HoldemCover() {
  const chip = (x: number, y: number, c: string) => (
    <g key={`${x}-${y}`}>
      <ellipse cx={x} cy={y + 5} rx="21" ry="10" fill="#00000040" />
      <ellipse cx={x} cy={y} rx="21" ry="10" fill={c} />
      <ellipse cx={x} cy={y} rx="21" ry="10" fill="none" stroke="#fff" strokeWidth="4" strokeDasharray="9 9" />
      <ellipse cx={x} cy={y} rx="11" ry="5" fill="none" stroke="#fff" strokeWidth="1.6" />
    </g>
  );
  return (
    <Art>
      <rect width="240" height="160" fill="#0d5c3c" />
      <ellipse cx="120" cy="92" rx="150" ry="86" fill="#14784f" />
      <ellipse cx="120" cy="92" rx="118" ry="62" fill="none" stroke="#e2b857" strokeWidth="2" opacity=".6" />
      <g transform="rotate(-10 96 84)">
        <rect x="68" y="34" width="62" height="88" rx="8" fill="#fff" />
        <text x="76" y="58" fontSize="24" fontWeight="800" fill="#1c2140" fontFamily="Georgia, serif">K</text>
        <path d="M99 62 C84 78 78 86 86 94 C91 99 97 96 98 92 L94 106 H104 L100 92 C101 96 107 99 112 94 C120 86 114 78 99 62 Z" fill="#1c2140" />
      </g>
      <g transform="rotate(9 140 84)">
        <rect x="108" y="32" width="62" height="88" rx="8" fill="#fff" stroke="#d9dee4" />
        <text x="116" y="56" fontSize="24" fontWeight="800" fill="#d62839" fontFamily="Georgia, serif">A</text>
        <path d="M139 104 C122 90 116 80 121 71 C126 63 136 65 139 73 C142 65 152 63 157 71 C162 80 156 90 139 104 Z" fill="#d62839" />
      </g>
      {[142, 134, 126].map((y) => chip(48, y, "#d62839"))}
      {[142, 134, 126, 118, 110].map((y) => chip(196, y, "#2467c9"))}
    </Art>
  );
}

function EvolutionCover() {
  return (
    <div className="cover-scene" aria-hidden="true">
      <Art>
        <rect width="240" height="160" fill="#ffcf87" />
        <circle cx="66" cy="54" r="27" fill="#fff0bd" />
        <path d="M0 92 Q60 70 130 88 T240 78 V160 H0 Z" fill="#e39a55" />
        <path d="M0 116 Q70 98 150 114 T240 106 V160 H0 Z" fill="#c9793a" />
        <ellipse cx="146" cy="146" rx="78" ry="13" fill="#3e9cc4" />
        <ellipse cx="140" cy="143" rx="50" ry="5" fill="#8fd3ea" />
        <path d="M212 100 V56" stroke="#6b4526" strokeWidth="6" strokeLinecap="round" />
        <path d="M178 60 Q212 26 240 54 Q224 62 212 60 Q196 66 178 60 Z" fill="#4c8c43" />
      </Art>
      <span style={{ left: "2%", bottom: "12%", width: "56%" }}>
        <Creature body={5} traits={["longneck", "herding"]} color="#2f8f83" name="" />
      </span>
      <span style={{ right: "0%", bottom: "4%", width: "48%", transform: "scaleX(-1)" }}>
        <Creature body={4} traits={["carnivore", "horns"]} color="#d1472c" name="" />
      </span>
    </div>
  );
}

function SushiCover() {
  return (
    <div className="cover-scene" aria-hidden="true">
      <Art>
        <rect width="240" height="160" fill="#ef4b4b" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M120 172 L108 -80 H132 Z" fill="#f76a5e" transform={`rotate(${i * 30 - 75} 120 172)`} />
        ))}
        <rect y="112" width="240" height="48" fill="#5b5f70" />
        <rect y="112" width="240" height="6" fill="#8a8fa3" />
        {[0, 40, 80, 120, 160, 200].map((x) => (
          <rect key={x} x={x} y="118" width="2" height="42" fill="#4a4e5d" />
        ))}
        <ellipse cx="56" cy="124" rx="46" ry="10" fill="#fff" />
        <ellipse cx="182" cy="124" rx="46" ry="10" fill="#ffd23f" />
      </Art>
      <span style={{ left: "1%", bottom: "14%", width: "46%" }}>
        <FoodArt kind="nigiri" v="salmon" />
      </span>
      <span style={{ right: "1%", bottom: "14%", width: "46%" }}>
        <FoodArt kind="maki" />
      </span>
    </div>
  );
}

const COVERS: Record<string, ComponentType> = {
  ticketToRide: TicketToRideCover,
  powerGrid: PowerGridCover,
  everdellDuo: EverdellCover,
  texasHoldem: HoldemCover,
  evolution: EvolutionCover,
  sushiGoParty: SushiCover,
};

export const getCover = (type: string): ComponentType | null => COVERS[type] ?? null;
