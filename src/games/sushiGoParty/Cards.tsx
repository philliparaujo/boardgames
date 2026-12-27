import { CSSProperties, ReactNode } from "react";
import { CardBackArt, FoodArt } from "./art";
import { Category, CATEGORY, COLOR, fruitsOf, Kind, label, NAME, NIGIRI_VALUE, ROLL_ICONS, TAG, TEXT } from "./data";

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

// The banner text: the card's scoring, or a nigiri's value.
export function tagOf(kind: Kind, v?: string): string {
  if (kind === "nigiri") return String(NIGIRI_VALUE[v ?? "egg"] ?? "");
  return TAG[kind];
}

const vars = (kind: Kind): CSSProperties => ({ "--sgp-bg": bgOf(kind), "--sgp-ink": inkOf(kind) }) as CSSProperties;

// The number in the header's corner: a roll's icon count or a nigiri's value.
function countOf(kind: Kind, v?: string): string | undefined {
  if (kind === "maki" || kind === "uramaki") return `\u00d7${ROLL_ICONS[kind]}`;
  if (kind === "nigiri") return String(NIGIRI_VALUE[v ?? "egg"] ?? "");
  return undefined;
}

// One card, used everywhere: in a hand, on the table, in a menu draw and in pickers.
// Its header strip (icons, name, count, badge) stays visible when cards are stacked in a column.
export function Card({
  kind,
  v,
  selected = false,
  dim = false,
  copy = false,
  badge,
  onClick,
}: {
  kind: Kind;
  v?: string;
  selected?: boolean;
  dim?: boolean;
  copy?: boolean;
  badge?: ReactNode;
  onClick?: () => void;
}) {
  const className = `sgp-card${selected ? " is-selected" : ""}${dim ? " is-dim" : ""}${copy ? " is-copy" : ""}`;
  const title = `${label(kind, v)}${copy ? " (special order copy)" : ""}: ${TEXT[kind]}`;
  const icons = kind === "fruit" ? fruitsOf(v) : [v];
  const count = countOf(kind, v);
  const tag = kind === "nigiri" ? "Wasabi \u00d73" : TAG[kind];
  const body = (
    <>
      <span className="sgp-card-head">
        {icons.map((iv, i) => (
          <FoodArt key={i} kind={kind} v={iv} className="sgp-card-icon" />
        ))}
        <span className="sgp-card-name">{kind === "fruit" ? NAME.fruit : label(kind, v)}</span>
        {count && <span className="sgp-card-count">{count}</span>}
        {copy && <span className="sgp-card-copy">copy</span>}
        {badge && <span className="sgp-card-badge">{badge}</span>}
      </span>
      <FoodArt kind={kind} v={v} className="sgp-card-art" />
      <span className="sgp-card-banner">{tag}</span>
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

// Kept as a name for table cards; it is the same card.
export const MiniCard = Card;

export function CardBack({ size = "card", badge, title }: { size?: "card" | "tiny"; badge?: ReactNode; title?: string }) {
  return (
    <div className={`sgp-back sgp-back-${size}`} title={title}>
      <CardBackArt />
      {badge !== undefined && <span className="sgp-mini-badge">{badge}</span>}
    </div>
  );
}

// A menu tile from the board: category header, the card's art, name and scoring.
export function MenuTile({ kind, compact = false }: { kind: Kind; compact?: boolean }) {
  const cat = CATEGORY[kind];
  const scoring = kind === "nigiri" ? "Egg 1 · Salmon 2 · Squid 3" : TAG[kind];
  return (
    <div className={`sgp-tile${compact ? " is-compact" : ""}`} title={TEXT[kind]}>
      <span className={`sgp-tile-head sgp-cat-${cat}`}>{CATEGORY_LABEL[cat]}</span>
      <span className="sgp-tile-body" style={vars(kind)}>
        <FoodArt kind={kind} v={kind === "nigiri" ? "salmon" : undefined} className="sgp-tile-art" />
        <span className="sgp-tile-name">{NAME[kind]}</span>
        {!compact && <span className="sgp-tile-text">{scoring}</span>}
      </span>
    </div>
  );
}
