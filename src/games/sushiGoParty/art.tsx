// Hand-drawn SVG food characters in the style of the Sushi Go cards (round shapes, little faces,
// pink cheeks). These are original drawings, not the published card art.
import { ReactElement } from "react";
import { fruitsOf, Kind } from "./data";

const INK = "#3b2a2a";
const LIGHT_INK = "#fbf3e4";
const CHEEK = "#f58ea0";
const RICE = "#fdfbf4";
const RICE_EDGE = "#e5ddc8";
const NORI = "#25352a";

// A cute face centred on (x, y). `closed` draws happy ^ ^ eyes.
function Face({ x, y, s = 1, ink = INK, closed = false }: { x: number; y: number; s?: number; ink?: string; closed?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {closed ? (
        <>
          <path d="M-8 1 Q-6 -2.5 -4 1" stroke={ink} strokeWidth={1.4} fill="none" strokeLinecap="round" />
          <path d="M4 1 Q6 -2.5 8 1" stroke={ink} strokeWidth={1.4} fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx={-6} cy={0} rx={1.9} ry={2.4} fill={ink} />
          <ellipse cx={6} cy={0} rx={1.9} ry={2.4} fill={ink} />
          <circle cx={-5.4} cy={-0.9} r={0.65} fill="#fff" />
          <circle cx={6.6} cy={-0.9} r={0.65} fill="#fff" />
        </>
      )}
      <path d="M-2.6 3.2 Q0 5.8 2.6 3.2" stroke={ink} strokeWidth={1.2} fill="none" strokeLinecap="round" />
      <ellipse cx={-10.5} cy={3.6} rx={2.8} ry={1.6} fill={CHEEK} opacity={0.75} />
      <ellipse cx={10.5} cy={3.6} rx={2.8} ry={1.6} fill={CHEEK} opacity={0.75} />
    </g>
  );
}

const Shadow = ({ y = 70, rx = 34 }: { y?: number; rx?: number }) => (
  <ellipse cx={50} cy={y} rx={rx} ry={6} fill="rgba(0,0,0,0.18)" />
);

const NIGIRI_TOPPING: Record<string, ReactElement> = {
  egg: (
    <>
      <rect x={18} y={27} width={64} height={18} rx={7} fill="#ffd54a" stroke="#e3b52c" strokeWidth={1.2} />
      <rect x={44} y={25} width={12} height={40} rx={2} fill={NORI} />
    </>
  ),
  salmon: (
    <>
      <path d="M16 42 Q20 24 50 24 Q80 24 84 42 Q50 48 16 42 Z" fill="#ff8a5c" stroke="#ea6d40" strokeWidth={1.2} />
      <path d="M28 30 Q34 38 32 44 M44 26 Q50 36 48 45 M60 26 Q66 36 64 45 M74 31 Q78 38 76 43" stroke="#ffd7c4" strokeWidth={2.2} fill="none" strokeLinecap="round" />
    </>
  ),
  squid: (
    <>
      <path d="M16 42 Q18 24 50 25 Q82 24 84 42 Q50 47 16 42 Z" fill="#fff6ea" stroke="#e8d6bd" strokeWidth={1.2} />
      <path d="M30 30 L36 40 M42 28 L48 40 M54 28 L60 40 M66 30 L72 40" stroke="#ead2c0" strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
};

function Nigiri({ v }: { v?: string }) {
  return (
    <>
      <Shadow />
      <rect x={22} y={38} width={56} height={28} rx={13} fill={RICE} stroke={RICE_EDGE} strokeWidth={1.2} />
      {NIGIRI_TOPPING[v ?? "salmon"] ?? NIGIRI_TOPPING.salmon}
      <Face x={50} y={55} s={0.9} />
    </>
  );
}

// Where a roll card's icons sit: middle x, y and size, for 1 to 5 of them.
const ROLL_SPOTS: [number, number, number][][] = [
  [[50, 45, 1]],
  [[32, 46, 0.74], [68, 46, 0.74]],
  [[50, 31, 0.6], [30, 54, 0.6], [70, 54, 0.6]],
  [[32, 31, 0.54], [68, 31, 0.54], [32, 56, 0.54], [68, 56, 0.54]],
  [[21, 31, 0.5], [50, 31, 0.5], [79, 31, 0.5], [35, 56, 0.5], [65, 56, 0.5]],
];

function Rolls({ n, children }: { n: number; children: ReactElement }) {
  return (
    <>
      <Shadow />
      {ROLL_SPOTS[Math.min(Math.max(n, 1), 5) - 1].map(([x, y, s]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s}) translate(-50 -45)`}>
          {children}
        </g>
      ))}
    </>
  );
}

function Maki() {
  return (
    <>
      <rect x={26} y={32} width={48} height={34} rx={5} fill={NORI} />
      <ellipse cx={50} cy={32} rx={24} ry={9} fill={RICE} stroke={RICE_EDGE} />
      <ellipse cx={50} cy={32} rx={10} ry={4} fill="#f2604f" />
      <circle cx={46} cy={31} r={2.2} fill="#7cc36a" />
      <circle cx={54} cy={32.5} r={1.8} fill="#ffb347" />
      <Face x={50} y={50} s={0.9} ink={LIGHT_INK} />
    </>
  );
}

function Uramaki() {
  return (
    <>
      <rect x={26} y={32} width={48} height={34} rx={5} fill={RICE} stroke={RICE_EDGE} />
      {[30, 38, 46, 56, 64, 70, 34, 60].map((x, i) => (
        <ellipse key={i} cx={x} cy={i < 6 ? 60 + (i % 2) * 3 : 41} rx={1.2} ry={0.7} fill="#d9c79c" />
      ))}
      <ellipse cx={50} cy={32} rx={24} ry={9} fill={RICE} stroke={RICE_EDGE} />
      <ellipse cx={50} cy={32} rx={13} ry={5} fill={NORI} />
      <ellipse cx={50} cy={32} rx={9} ry={3.4} fill="#ff8a5c" />
      <circle cx={47} cy={31.5} r={1.8} fill="#9ad16e" />
      <Face x={50} y={50} s={0.9} closed />
    </>
  );
}

function Temaki() {
  return (
    <>
      <Shadow rx={20} />
      <path d="M28 30 L72 30 L52 70 Q50 73 48 70 Z" fill={NORI} />
      <ellipse cx={50} cy={30} rx={22} ry={7} fill={RICE} stroke={RICE_EDGE} />
      {[40, 44, 48, 52, 56, 60].map((x, i) => (
        <circle key={i} cx={x} cy={27 + (i % 2) * 2} r={2.3} fill="#ff6f3c" />
      ))}
      <rect x={56} y={18} width={5} height={12} rx={1.5} fill="#7cc36a" transform="rotate(20 58 24)" />
      <Face x={50} y={44} s={0.85} ink={LIGHT_INK} />
    </>
  );
}

function Tempura() {
  const shrimp = (rot: number, dx: number) => (
    <g transform={`translate(${dx} 0) rotate(${rot} 50 46)`}>
      <path d="M50 22 L46 14 L54 14 Z" fill="#e8453c" />
      <path d="M50 20 Q66 34 60 60 Q50 70 40 60 Q34 34 50 20 Z" fill="#f2b53a" stroke="#d6922a" strokeWidth={1.2} />
      {[30, 40, 50].map((y) => (
        <path key={y} d={`M41 ${y} Q50 ${y + 4} 59 ${y}`} stroke="#d6922a" strokeWidth={1} fill="none" />
      ))}
    </g>
  );
  return (
    <>
      <Shadow />
      {shrimp(-22, -10)}
      {shrimp(22, 10)}
      <Face x={50} y={52} s={0.8} closed />
    </>
  );
}

function Sashimi() {
  return (
    <>
      <Shadow />
      <rect x={18} y={56} width={64} height={10} rx={3} fill="#b9814b" />
      <rect x={24} y={64} width={6} height={6} fill="#8c5c31" />
      <rect x={70} y={64} width={6} height={6} fill="#8c5c31" />
      {[22, 40, 58].map((x, i) => (
        <g key={x}>
          <rect x={x} y={34 + (i === 1 ? -4 : 0)} width={20} height={24} rx={5} fill="#ff8f6b" stroke="#ea6d40" />
          <path d={`M${x + 4} ${40 + (i === 1 ? -4 : 0)} q6 4 12 0 M${x + 4} ${48 + (i === 1 ? -4 : 0)} q6 4 12 0`} stroke="#ffd6c6" strokeWidth={1.8} fill="none" />
        </g>
      ))}
      <Face x={50} y={44} s={0.6} />
    </>
  );
}

function Dumpling() {
  return (
    <>
      <Shadow />
      <path d="M16 60 Q50 12 84 60 Q50 70 16 60 Z" fill="#f8ecd2" stroke="#e1c999" strokeWidth={1.4} />
      {[34, 42, 50, 58, 66].map((x) => (
        <path key={x} d={`M${x} ${30 + Math.abs(50 - x) / 3} q2 5 0 9`} stroke="#e1c999" strokeWidth={1.2} fill="none" />
      ))}
      <Face x={50} y={52} s={0.9} />
    </>
  );
}

function Eel() {
  return (
    <>
      <Shadow />
      <rect x={22} y={40} width={56} height={26} rx={12} fill={RICE} stroke={RICE_EDGE} />
      <path d="M14 42 Q20 26 50 27 Q80 26 86 42 Q50 49 14 42 Z" fill="#8a4a22" stroke="#6b3615" />
      <path d="M24 34 Q50 28 76 34" stroke="#c98a5c" strokeWidth={2} fill="none" strokeLinecap="round" />
      <rect x={45} y={26} width={10} height={40} rx={2} fill={NORI} />
      <Face x={50} y={56} s={0.8} />
    </>
  );
}

function Tofu() {
  return (
    <>
      <Shadow />
      <path d="M30 34 L42 26 L80 26 L68 34 Z" fill="#fffdf6" stroke="#e6dcc4" />
      <path d="M68 34 L80 26 L80 56 L68 66 Z" fill="#efe6d1" stroke="#e6dcc4" />
      <rect x={30} y={34} width={38} height={32} fill="#fffaf0" stroke="#e6dcc4" />
      <path d="M34 34 Q40 24 54 28 Q66 26 70 32 Q60 38 50 36 Q40 40 34 34 Z" fill="#9c5a2a" opacity={0.9} />
      {[44, 52, 58].map((x) => (
        <rect key={x} x={x} y={27} width={3} height={2.5} fill="#79b84a" />
      ))}
      <Face x={49} y={50} s={0.85} />
    </>
  );
}

const ONIGIRI_SHAPE: Record<string, ReactElement> = {
  circle: <circle cx={50} cy={44} r={22} fill={RICE} stroke={RICE_EDGE} strokeWidth={1.4} />,
  triangle: <path d="M50 18 Q54 18 74 56 Q76 64 68 64 L32 64 Q24 64 26 56 Q46 18 50 18 Z" fill={RICE} stroke={RICE_EDGE} strokeWidth={1.4} />,
  square: <rect x={29} y={23} width={42} height={42} rx={7} fill={RICE} stroke={RICE_EDGE} strokeWidth={1.4} />,
  rectangle: <rect x={20} y={30} width={60} height={34} rx={7} fill={RICE} stroke={RICE_EDGE} strokeWidth={1.4} />,
};

function Onigiri({ v }: { v?: string }) {
  return (
    <>
      <Shadow />
      {ONIGIRI_SHAPE[v ?? "triangle"] ?? ONIGIRI_SHAPE.triangle}
      <rect x={38} y={52} width={24} height={13} rx={2} fill={NORI} />
      <Face x={50} y={42} s={0.85} />
    </>
  );
}

function Edamame() {
  return (
    <>
      <Shadow />
      <path d="M14 46 Q16 30 32 34 Q42 26 52 34 Q62 26 72 34 Q86 32 86 46 Q86 58 72 56 Q62 62 52 56 Q42 62 32 56 Q16 60 14 46 Z" fill="#8cc63f" stroke="#679a28" strokeWidth={1.4} />
      {[30, 50, 70].map((x) => (
        <g key={x}>
          <circle cx={x} cy={45} r={8.5} fill="#a6d95a" />
          <Face x={x} y={45} s={0.45} />
        </g>
      ))}
    </>
  );
}

function Miso() {
  return (
    <>
      <Shadow />
      <path d="M18 36 Q20 66 50 66 Q80 66 82 36 Z" fill="#b3232c" stroke="#8c1820" />
      <ellipse cx={50} cy={36} rx={32} ry={8} fill="#c98a3a" stroke="#8c1820" strokeWidth={1.4} />
      {[38, 52, 62].map((x, i) => (
        <rect key={x} x={x} y={33 + (i % 2)} width={5} height={4} fill="#fffaf0" />
      ))}
      <path d="M44 38 q4 -3 8 0" stroke="#2f6b2a" strokeWidth={1.8} fill="none" />
      <Face x={50} y={52} s={0.85} ink={LIGHT_INK} />
    </>
  );
}

function Chopsticks() {
  return (
    <>
      <Shadow rx={22} />
      <rect x={40} y={8} width={4} height={40} rx={1.5} fill="#d9a066" transform="rotate(-12 42 40)" />
      <rect x={54} y={8} width={4} height={40} rx={1.5} fill="#c98b4f" transform="rotate(14 56 40)" />
      <path d="M32 36 L68 36 L64 68 Q50 72 36 68 Z" fill="#c46f36" stroke="#9c5424" />
      <ellipse cx={50} cy={36} rx={18} ry={4} fill="#9c5424" />
      <Face x={50} y={52} s={0.8} ink={LIGHT_INK} />
    </>
  );
}

function Soy() {
  return (
    <>
      <Shadow rx={20} />
      <rect x={44} y={10} width={12} height={10} rx={2} fill="#d8333a" />
      <path d="M42 20 L58 20 L60 30 Q72 36 72 50 L72 64 Q72 68 68 68 L32 68 Q28 68 28 64 L28 50 Q28 36 40 30 Z" fill="#4a2414" />
      <rect x={32} y={44} width={36} height={16} rx={3} fill="#f1e2c4" />
      <Face x={50} y={51} s={0.75} />
    </>
  );
}

function Tea() {
  return (
    <>
      <Shadow rx={24} />
      <path d="M40 18 q-4 -5 0 -10 M50 18 q-4 -5 0 -10 M60 18 q-4 -5 0 -10" stroke="rgba(255,255,255,0.7)" strokeWidth={2} fill="none" strokeLinecap="round" />
      <path d="M28 24 L72 24 L68 66 Q50 72 32 66 Z" fill="#8fc49a" stroke="#5f9a6d" strokeWidth={1.2} />
      <rect x={30} y={30} width={40} height={6} fill="#6fa87c" />
      <Face x={50} y={50} s={0.85} />
    </>
  );
}

function Menu() {
  return (
    <>
      <Shadow />
      <path d="M50 22 L18 16 L18 64 L50 70 Z" fill="#d9473f" stroke="#b02e27" />
      <path d="M50 22 L82 16 L82 64 L50 70 Z" fill="#e85a50" stroke="#b02e27" />
      <path d="M50 26 L22 21 L22 60 L50 65 Z" fill="#fff4dc" />
      <path d="M50 26 L78 21 L78 60 L50 65 Z" fill="#fff4dc" />
      {[30, 38, 46].map((y) => (
        <g key={y}>
          <circle cx={30} cy={y} r={3} fill="#ff8a5c" />
          <rect x={35} y={y - 1} width={10} height={2} fill="#c9b48a" />
          <circle cx={60} cy={y} r={3} fill="#7cc36a" />
          <rect x={65} y={y - 1} width={10} height={2} fill="#c9b48a" />
        </g>
      ))}
      <Face x={50} y={56} s={0.6} />
    </>
  );
}

function Spoon() {
  return (
    <>
      <Shadow rx={28} />
      <rect x={52} y={40} width={34} height={8} rx={4} fill="#d8333a" transform="rotate(-25 52 44)" />
      <ellipse cx={38} cy={50} rx={20} ry={14} fill="#e8423f" stroke="#b72a28" />
      <ellipse cx={36} cy={47} rx={13} ry={8} fill="#f26462" />
      <Face x={38} y={51} s={0.75} ink={LIGHT_INK} />
    </>
  );
}

function SpecialOrder() {
  return (
    <>
      {["#f6a6a6", "#f6d48a", "#a6e3a0", "#9cc8f2", "#cfa6f2"].map((c, i) => (
        <path key={c} d={`M${10 + i * 4} 62 A${40 - i * 4} ${40 - i * 4} 0 0 1 ${90 - i * 4} 62`} stroke={c} strokeWidth={4} fill="none" />
      ))}
      <Shadow />
      <ellipse cx={50} cy={64} rx={32} ry={6} fill="#c7ccd6" />
      <path d="M22 62 Q22 30 50 30 Q78 30 78 62 Z" fill="#f2f4f8" stroke="#b8bfcc" />
      <circle cx={50} cy={27} r={4} fill="#b8bfcc" />
      <path d="M32 50 Q34 38 44 35" stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" />
      <Face x={52} y={50} s={0.8} />
    </>
  );
}

function Takeout() {
  return (
    <>
      <Shadow />
      <rect x={18} y={30} width={64} height={36} rx={4} fill="#c8323a" stroke="#9c2129" />
      <rect x={22} y={34} width={26} height={14} rx={2} fill={RICE} />
      <rect x={52} y={34} width={26} height={14} rx={2} fill="#ff8a5c" />
      <circle cx={30} cy={41} r={2} fill="#d8333a" />
      <rect x={22} y={50} width={56} height={4} fill="#9c2129" />
      <rect x={30} y={20} width={44} height={10} rx={3} fill="#e8b98c" transform="rotate(-8 52 25)" />
      <Face x={50} y={60} s={0.7} ink={LIGHT_INK} />
    </>
  );
}

function Wasabi() {
  return (
    <>
      <ellipse cx={50} cy={64} rx={30} ry={8} fill="#f7a7b5" />
      <path d="M26 62 Q24 44 36 42 Q38 26 52 30 Q66 28 66 42 Q78 46 74 62 Q50 68 26 62 Z" fill="#8fc04a" stroke="#6c9a31" strokeWidth={1.2} />
      <path d="M50 31 q2 -4 6 -4" stroke="#6c9a31" strokeWidth={1.4} fill="none" />
      <Face x={50} y={50} s={0.85} closed />
    </>
  );
}

function Pudding() {
  return (
    <>
      <ellipse cx={50} cy={66} rx={34} ry={7} fill="#d8333a" />
      <path d="M26 64 L32 34 L68 34 L74 64 Z" fill="#f7c95a" stroke="#d9a63a" />
      <path d="M32 34 L68 34 L70 42 Q64 48 60 42 Q56 50 50 42 Q44 48 40 42 Q36 48 30 42 Z" fill="#8a4a1c" />
      <path d="M44 28 Q50 16 56 28 Q50 34 44 28 Z" fill="#e8333a" />
      <path d="M46 20 L50 24 L54 20" stroke="#4f9a35" strokeWidth={2} fill="none" />
      <Face x={50} y={54} s={0.85} />
    </>
  );
}

function GreenTea() {
  return (
    <>
      <Shadow />
      {[36, 64, 50].map((x, i) => (
        <circle key={x} cx={x} cy={i === 2 ? 32 : 40} r={13} fill="#b5dc86" stroke="#8fbf5e" />
      ))}
      <path d="M18 44 Q20 68 50 68 Q80 68 82 44 Z" fill="#f4f4f0" stroke="#cfd3cc" />
      <circle cx={66} cy={24} r={4} fill="#f6a6c0" />
      <Face x={50} y={32} s={0.6} closed />
    </>
  );
}

const FRUIT_ART: Record<string, ReactElement> = {
  watermelon: (
    <>
      <path d="M16 36 A34 34 0 0 0 84 36 Z" fill="#4f9a35" />
      <path d="M21 36 A29 29 0 0 0 79 36 Z" fill="#ef4f5b" />
      {[34, 46, 58, 66].map((x, i) => (
        <ellipse key={x} cx={x} cy={44 + (i % 2) * 6} rx={1.4} ry={2.2} fill="#2b1b1b" />
      ))}
      <Face x={50} y={48} s={0.8} ink={LIGHT_INK} />
    </>
  ),
  orange: (
    <>
      <circle cx={50} cy={44} r={24} fill="#ff9a2e" stroke="#e5801a" strokeWidth={1.4} />
      <path d="M48 20 q4 -6 10 -4" stroke="#4f9a35" strokeWidth={3} fill="none" strokeLinecap="round" />
      <Face x={50} y={46} s={0.9} />
    </>
  ),
  pineapple: (
    <>
      <path d="M50 22 L42 6 L50 14 L54 4 L56 16 L64 8 L58 24 Z" fill="#4f9a35" />
      <ellipse cx={50} cy={46} rx={20} ry={24} fill="#f6c443" stroke="#d9a13a" />
      <path d="M34 34 L66 62 M34 48 L56 68 M40 24 L66 48 M66 34 L34 62 M66 48 L44 68 M60 24 L34 48" stroke="#d9a13a" strokeWidth={1} />
      <Face x={50} y={46} s={0.8} />
    </>
  ),
};

// A fruit card shows two fruits side by side (older games: one fruit).
function Fruit({ v }: { v?: string }) {
  const [a, b] = fruitsOf(v);
  const art = (f: string | undefined) => FRUIT_ART[f ?? "orange"] ?? FRUIT_ART.orange;
  if (!b) {
    return (
      <>
        <Shadow />
        {art(a)}
      </>
    );
  }
  return (
    <>
      <Shadow />
      <g transform="translate(-1 17) scale(0.62)">{art(a)}</g>
      <g transform="translate(39 17) scale(0.62)">{art(b)}</g>
    </>
  );
}

// One drawing per kind. A lookup table rather than a switch, to keep type narrowing simple.
const ART: Record<Kind, (v?: string) => ReactElement> = {
  nigiri: (v) => <Nigiri v={v} />,
  maki: (v) => <Rolls n={Number(v) || 1}><Maki /></Rolls>,
  temaki: () => <Temaki />,
  uramaki: (v) => <Rolls n={Number(v) || 1}><Uramaki /></Rolls>,
  tempura: () => <Tempura />,
  sashimi: () => <Sashimi />,
  dumpling: () => <Dumpling />,
  eel: () => <Eel />,
  tofu: () => <Tofu />,
  onigiri: (v) => <Onigiri v={v} />,
  edamame: () => <Edamame />,
  miso: () => <Miso />,
  chopsticks: () => <Chopsticks />,
  soy: () => <Soy />,
  tea: () => <Tea />,
  menu: () => <Menu />,
  spoon: () => <Spoon />,
  specialOrder: () => <SpecialOrder />,
  takeout: () => <Takeout />,
  wasabi: () => <Wasabi />,
  pudding: () => <Pudding />,
  greenTea: () => <GreenTea />,
  fruit: (v) => <Fruit v={v} />,
};

export function FoodArt({ kind, v, className }: { kind: Kind; v?: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 80" className={className} aria-hidden="true" focusable="false">
      {ART[kind](v)}
    </svg>
  );
}

// The card back: red with the logo.
export function CardBackArt() {
  return (
    <svg viewBox="0 0 70 98" className="sgp-back-art" aria-hidden="true" focusable="false">
      <rect x={0} y={0} width={70} height={98} rx={7} fill="#d8333a" />
      <rect x={4} y={4} width={62} height={90} rx={5} fill="none" stroke="#f6c9a8" strokeWidth={1.2} strokeDasharray="2 2" />
      <rect x={9} y={34} width={52} height={30} rx={9} fill="#fffaf0" />
      <text x={35} y={47} textAnchor="middle" fontSize={11} fontWeight={900} fill="#d8333a" fontFamily="'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif">
        SUSHI
      </text>
      <text x={35} y={59} textAnchor="middle" fontSize={11} fontWeight={900} fill="#f2a20c" fontFamily="'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif">
        GO!
      </text>
    </svg>
  );
}
