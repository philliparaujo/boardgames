import { CSSProperties, ReactNode } from "react";
import { CardBackArt, FoodArt } from "./art";
import { CATEGORY, Category, COLOR, Kind, label, iconsOf, NAME, NIGIRI_VALUE, ROLL_ICONS, TAG, TEXT } from "./data";

// Card background colours (see COLOR in data.ts).
const BG: Record<string, string> = {
  yellow: "#f7cf4f",
  red: "#e2504f",
  purple: "#8a3f86",
  lime: "#cfe36b",
  lavender: "#b7a2e0",
  green: "#86cf8e",
  blue: "#6ea6e6",
  navy: "#3b4f97",
  olive: "#7fae5a",
  pink: "#f09ac0",
  sage: "#9cc77e",
  teal: "#2c9c93",
  cyan: "#8fdbe3",
  brown: "#e0884a",
  maroon: "#a8283a",
  grey: "#6b7079",
  rainbow: "linear-gradient(160deg,#f7a1a1 0%,#f8d57e 25%,#a7e3a0 50%,#93c5f0 75%,#d1a3f0 100%)",
  orange: "#e9b27c",
  peach: "#f4a8b5",
  mint: "#5fb8c7",
  coral: "#f2846c",
};
const DARK = new Set(["red", "purple", "navy", "teal", "maroon", "grey", "olive", "blue"]);

export const bgOf = (kind: Kind) => BG[COLOR[kind]] ?? "#ddd";
export const inkOf = (kind: Kind) => (DARK.has(COLOR[kind]) ? "#fff" : "#2b2222");

export const CATEGORY_LABEL: Record<Category, string> = {
  nigiri: "Nigiri",
  rolls: "Rolls",
  appetizer: "Appetizer",
  special: "Special",
  dessert: "Dessert",
};

const vars = (kind: Kind): CSSProperties => ({ "--sgp-bg": bgOf(kind), "--sgp-ink": inkOf(kind) }) as CSSProperties;

// The number in the header's corner: a roll's icon count, or what a nigiri or miso soup is worth.
function countOf(kind: Kind, v?: string): string | undefined {
  if (ROLL_ICONS[kind]) return `\u00d7${iconsOf(kind, v)}`;
  if (kind === "miso") return "3";
  if (kind === "nigiri") return String(NIGIRI_VALUE[v ?? "egg"] ?? "");
  return undefined;
}

// One card, in your hand or in a menu draw. Its text scales with its width.
export function Card({
  kind,
  v,
  selected = false,
  dim = false,
  badge,
  onClick,
}: {
  kind: Kind;
  v?: string;
  selected?: boolean;
  dim?: boolean;
  badge?: ReactNode;
  onClick?: () => void;
}) {
  const className = `sgp-card${selected ? " is-selected" : ""}${dim ? " is-dim" : ""}`;
  const title = `${label(kind, v)}: ${TEXT[kind]}`;
  const count = countOf(kind, v);
  // A roll's number is in its corner, so its name doesn't repeat it.
  const name = ROLL_ICONS[kind] ? NAME[kind] : label(kind, v);
  const body = (
    <>
      <span className="sgp-card-head">
        <span className={`sgp-card-name${name.length > 17 ? " is-long" : ""}`}>{name}</span>
        {count && <span className="sgp-card-count">{count}</span>}
      </span>
      {badge && <span className="sgp-card-badge">{badge}</span>}
      <FoodArt kind={kind} v={v} className="sgp-card-art" />
      <span className="sgp-card-banner">
        {CATEGORY[kind] === "dessert" && <strong>At game end:</strong>}
        {TAG[kind]}
      </span>
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={className} style={vars(kind)} onClick={onClick} aria-pressed={selected} title={title}>
        {body}
      </button>
    );
  }
  return (
    <div className={className} style={vars(kind)} title={title}>
      {body}
    </div>
  );
}

export function CardBack({ size = "card", badge, title }: { size?: "card" | "tiny"; badge?: ReactNode; title?: string }) {
  return (
    <div className={`sgp-back sgp-back-${size}`} title={title}>
      <CardBackArt />
      {badge !== undefined && <span className="sgp-mini-badge">{badge}</span>}
    </div>
  );
}
