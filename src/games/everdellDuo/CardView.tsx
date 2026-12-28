import { ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { CARD_INDEX } from "./cardIndex";
import { cardData } from "./data";
import { CardData, Resource, Resources, RESOURCES } from "./types";

const ASSETS = `${process.env.PUBLIC_URL ?? ""}/everdellDuo`;

export function Icon({ name, label }: { name: string; label?: string }) {
  return <img className="duo-icon" src={`${ASSETS}/icons/${name}.png`} alt={label ?? name} title={label ?? name} />;
}

// A count next to each resource icon. Zeroes are left out unless `all` is set.
export function ResourceList({ value, all = false }: { value: Partial<Resources>; all?: boolean }) {
  return (
    <>
      {RESOURCES.filter((r: Resource) => all || value[r]).map((r) => (
        <span key={r} className="duo-count">
          {value[r] ?? 0}
          <Icon name={r} />
        </span>
      ))}
    </>
  );
}

// A card with a small arrow on it: drawn (up) or discarded (down).
function CardArrow({ up, meadow, label }: { up: boolean; meadow?: boolean; label: string }) {
  return (
    <span className={`duo-sym duo-card-arrow ${up ? "is-up" : "is-down"}`} title={label} role="img" aria-label={label}>
      <img className="duo-icon" src={`${ASSETS}/icons/card.png`} alt="" />
      <span aria-hidden="true">{up ? "↑" : "↓"}</span>
      {meadow && <span className="duo-card-arrow-meadow" aria-hidden="true">🌿</span>}
    </span>
  );
}

function Glyph({ char, label, className = "" }: { char: string; label: string; className?: string }) {
  return (
    <span className={`duo-sym ${className}`} title={label} role="img" aria-label={label}>
      {char}
    </span>
  );
}

// The symbols card faces use, written {name} in card text, following the rulebook's legend.
// They're also listed in the rules. {pts:N} is points scored at game end, on purple cards.
export const SYMBOLS: Record<string, { label: string; render: () => ReactNode }> = {
  twig: { label: "twig", render: () => <Icon name="twig" /> },
  resin: { label: "resin", render: () => <Icon name="resin" /> },
  pebble: { label: "pebble", render: () => <Icon name="pebble" /> },
  berry: { label: "berry", render: () => <Icon name="berry" /> },
  any: { label: "any resource", render: () => <Icon name="any" label="any resource" /> },
  neq: { label: "two different", render: () => <Glyph char="≠" label="two different" className="duo-neq" /> },
  coin: { label: "point token (gained immediately)", render: () => <Icon name="coin" label="point token" /> },
  card: { label: "card", render: () => <Icon name="card" label="card" /> },
  draw: { label: "draw from the deck", render: () => <CardArrow up label="Draw from the deck" /> },
  take: { label: "draw from the Meadow", render: () => <CardArrow up meadow label="Draw from the Meadow" /> },
  discard: { label: "discard (from your hand)", render: () => <CardArrow up={false} label="Discard from your hand" /> },
  ">": { label: "trade with the supply", render: () => <Glyph char="▶" label="trade for" className="duo-trade" /> },
  activate: { label: "activate", render: () => <Glyph char="✦" label="Activate" className="duo-activate" /> },
  worker: {
    label: "place a worker here to use this card",
    render: () => <Glyph char="🐾" label="Place a worker here" className="duo-worker-spot" />,
  },
  green: { label: "green Production card", render: () => <Icon name="greentype" label="green Production card" /> },
  red: { label: "red Destination card", render: () => <Icon name="redtype" label="red Destination card" /> },
  purple: { label: "purple Prosperity card", render: () => <Icon name="purpletype" label="purple Prosperity card" /> },
  blue: { label: "blue Governance card", render: () => <Icon name="bluetype" label="blue Governance card" /> },
  tan: { label: "tan Traveler card", render: () => <Icon name="tantype" label="tan Traveler card" /> },
  critter: { label: "Critter", render: () => <Glyph char="🐭" label="Critter" /> },
  construction: { label: "Construction", render: () => <Glyph char="🏠" label="Construction" /> },
  occupied: { label: "Occupied token", render: () => <Glyph char="🚪" label="Occupied token" /> },
  sun: {
    label: "the Sun. A Meadow card \"by the Sun\" is in one of the two columns touching it",
    render: () => <Glyph char="☀️" label="the Sun: a card by the Sun is in a column touching it" />,
  },
  moon: {
    label: "the Moon. A Meadow card \"by the Moon\" is in one of the two columns touching it",
    render: () => <Glyph char="🌙" label="the Moon: a card by the Moon is in a column touching it" />,
  },
  star: {
    label: "star ability: only one can be used per card played",
    render: () => <Glyph char="★" label="Star ability: only one can be used per card played" className="duo-star" />,
  },
};

const POINTS = /^pts:(-?\d+)$/;

// The {symbols} in card text.
export function symbolsIn(text: string): string[] {
  return (text.match(/\{[^}]+\}/g) ?? []).map((m) => m.slice(1, -1));
}
export const isSymbol = (name: string) => !!SYMBOLS[name] || POINTS.test(name);

export function Notation({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\{[^}]+\})/).map((part, i) => {
        const symbol = /^\{(.+)\}$/.exec(part);
        if (!symbol) return part;
        const points = POINTS.exec(symbol[1]);
        if (points) {
          return (
            <span key={i} className="duo-sym duo-end-points" title={`${points[1]} points at game end`}>
              {points[1]}
            </span>
          );
        }
        const s = SYMBOLS[symbol[1]];
        return <span key={i}>{s ? s.render() : part}</span>;
      })}
    </>
  );
}

const COLOR_NAMES = { green: "Production", red: "Destination", purple: "Prosperity", blue: "Governance", tan: "Traveler" };

function costText(c: CardData): string {
  if (c.discardCost) return "discard a card from your hand";
  const parts = RESOURCES.filter((r) => c.cost[r]).map((r) => `${c.cost[r]} ${r}`);
  return parts.join(", ") || "free";
}

// The full text, shown while the card is hovered or focused. It's drawn on the page body,
// so the scrolling Meadow and the card's own edges can't clip it.
function CardTip({ c, rect }: { c: CardData; rect: DOMRect }) {
  const width = 280;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  const below = rect.bottom + 6 + 160 < window.innerHeight;
  const style = below
    ? { left, top: rect.bottom + 6, width }
    : { left, bottom: window.innerHeight - rect.top + 6, width };
  return createPortal(
    <div className={`duo-card-tip duo-${c.color}`} style={style} role="tooltip">
      <strong>{c.name}</strong>
      <div className="duo-card-tip-meta">
        {c.color[0].toUpperCase() + c.color.slice(1)} {COLOR_NAMES[c.color]} {c.type === "critter" ? "Critter" : "Construction"} ·
        Cost: {costText(c)}
        {c.source === "placeholder" && " (a guess)"} · {c.points} point{c.points === 1 || c.points === -1 ? "" : "s"}
      </div>
      <p>{CARD_INDEX[c.id]}</p>
    </div>,
    document.body,
  );
}

// Shows a card's full text while its element is hovered or focused.
function useTip(c: CardData) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const show = (e: { currentTarget: HTMLElement }) => setRect(e.currentTarget.getBoundingClientRect());
  const hide = () => setRect(null);
  return {
    events: { onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide },
    tip: rect && <CardTip c={c} rect={rect} />,
  };
}

const typeIcon = (c: CardData) => (c.type === "critter" ? "🐭" : "🏠");

// Roughly how many letters wide a card's text is: a symbol takes about three.
const textLength = (text: string) => text.replace(/\{[^}]*\}/g, "###").length;

interface CardViewProps {
  id: string;
  onClick?: () => void;
  selected?: boolean;
  highlight?: boolean; // can be played now
  // Playable only through an ability (Innkeeper, Dungeon, Occupied token...), shown differently.
  special?: boolean;
  marks?: ReactNode; // badges on the picture, such as the Sun or Moon it touches
  children?: ReactNode; // tokens and workers on the card
}

export function CardView({ id, onClick, selected, highlight, special, marks, children }: CardViewProps) {
  const c = cardData(id);
  const { events, tip } = useTip(c);
  const classes = ["duo-card", `duo-${c.color}`];
  if (selected) classes.push("is-selected");
  if (highlight) classes.push(special ? "is-playable is-special" : "is-playable");

  const body = (
    <>
      <span className="duo-card-art" style={c.art ? { backgroundImage: `url(${ASSETS}/cards/${c.id}.jpg)` } : undefined}>
        {!c.art && (
          <span className="duo-card-blank" aria-hidden="true">
            {typeIcon(c)}
          </span>
        )}
        <span className="duo-card-cost">
          {c.discardCost ? (
            <span className="duo-count" title="Costs 1 card from your hand">
              {SYMBOLS.discard.render()}
            </span>
          ) : (
            <ResourceList value={c.cost} />
          )}
        </span>
        <span className="duo-card-points" title={`${c.points} points`}>
          {c.points}
        </span>
        <span className="duo-card-kind">
          <Icon name={`${c.color}type`} label={`${c.color} ${COLOR_NAMES[c.color]} card`} />
        </span>
        {marks && <span className="duo-card-marks">{marks}</span>}
      </span>
      <span className="duo-card-name">
        <span title={c.type === "critter" ? "Critter" : "Construction"}>{typeIcon(c)}</span>
        <span className="duo-card-title">{c.name}</span>
      </span>
      <span className={`duo-card-text${textLength(c.text) > 62 ? " is-huge" : textLength(c.text) > 50 ? " is-longest" : textLength(c.text) > 34 ? " is-long" : ""}`}>
        <span>
          <Notation text={c.text} />
        </span>
      </span>
      <span className="sr-only">{CARD_INDEX[id]}</span>
      {children && <span className="duo-card-extra">{children}</span>}
      {tip}
    </>
  );
  if (!onClick) {
    return (
      // Focusable so keyboard users can read the full text too.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      <div className={classes.join(" ")} tabIndex={0} {...events}>
        {body}
      </div>
    );
  }
  return (
    <button type="button" className={classes.join(" ")} aria-pressed={!!selected} onClick={onClick} {...events}>
      {body}
    </button>
  );
}
