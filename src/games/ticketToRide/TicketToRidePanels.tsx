// Pieces of the Ticket to Ride view: cards, tickets, the player strip and final tickets.
import { PointerEvent, ReactNode } from "react";
import { ROUTES, cityLabel } from "./map/europe";
import { TICKETS } from "./map/tickets";
import { cardLabel } from "./deck";
import { CARD_ORDER, countOf } from "./payment";
import { STATIONS_PER_PLAYER } from "./rules";
import * as scoring from "./scoring";
import { routePoints } from "./scoring";
import { PLAYER_COLORS, ROUTE_FILL } from "./TicketToRideBoard";
import { CardColor, TicketOffer, TTRState } from "./types";

export function cardBackground(c: CardColor): string {
  return c === "loco"
    ? "linear-gradient(120deg, #d8342c 0%, #f08a1c 22%, #f4cf2e 40%, #3f9a4a 60%, #2a7fd0 80%, #8e44ad 100%)"
    : ROUTE_FILL[c];
}

export function cardName(c: CardColor): string {
  const label = cardLabel(c);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function playerColor(state: TTRState, playerId: string): string {
  const i = state.order.indexOf(playerId);
  return i === -1 ? "#999" : PLAYER_COLORS[i % PLAYER_COLORS.length];
}

// A train card: its colour and a wagon.
export function CardFace({ card }: { card: CardColor }) {
  return (
    <span className="ttr-cardface" style={{ background: cardBackground(card) }} title={cardName(card)}>
      <svg viewBox="0 0 36 14" className="ttr-cardface-car" aria-hidden="true">
        <path d="M3 1H33V9H3Z" fill="rgba(20,14,8,.55)" />
        <path d="M6 3H11V6H6ZM13.5 3H18.5V6H13.5ZM21 3H26V6H21Z" fill="rgba(255,255,255,.75)" />
        <circle cx="9" cy="10.5" r="2.6" fill="rgba(20,14,8,.8)" />
        <circle cx="27" cy="10.5" r="2.6" fill="rgba(20,14,8,.8)" />
      </svg>
    </span>
  );
}

// The player's hand: one card per color held, with how many. `using` lifts the cards the
// move being planned would spend, and `drawn` marks the cards you just drew.
export function Hand({ hand, using = [], drawn = [] }: { hand: CardColor[]; using?: CardColor[]; drawn?: CardColor[] }) {
  if (hand.length === 0) return <p className="ttr-note">No cards in hand.</p>;
  return (
    <ul className="ttr-hand" aria-label="Cards in hand">
      {CARD_ORDER.map((c) => {
        const n = countOf(hand, c);
        const spend = countOf(using, c);
        const fresh = Math.min(n, countOf(drawn, c));
        if (n === 0) return null;
        return (
          <li
            key={c}
            className={`ttr-held${spend ? " is-used" : ""}`}
            style={{ background: cardBackground(c) }}
            title={`${n} ${cardLabel(c)}${fresh ? `, ${fresh} just drawn` : ""}`}
            aria-label={`${n} ${cardLabel(c)}${spend ? `, spending ${spend}` : ""}`}
          >
            {fresh > 0 && (
              <em key={fresh} aria-hidden="true">
                +{fresh}
              </em>
            )}
            <b>{n}</b>
          </li>
        );
      })}
    </ul>
  );
}

// Small swatches showing a payment: "3 blue  1 rainbow".
export function PaymentPreview({ payment }: { payment: CardColor[] }) {
  return (
    <span className="ttr-pay">
      {CARD_ORDER.map((c) => {
        const n = countOf(payment, c);
        return n > 0 ? (
          <span key={c} className="ttr-pay-item">
            <Swatch card={c} />
            {n} {cardLabel(c)}
          </span>
        ) : null;
      })}
    </span>
  );
}

export function Swatch({ card }: { card: CardColor }) {
  return <i className="ttr-swatch" style={{ background: cardBackground(card) }} />;
}

// Hover (mouse) or focus (keyboard) highlights a ticket's cities; a tap toggles it on touch.
export interface TicketHover {
  active: number | null;
  set: (id: number | null) => void;
}

function hoverProps(id: number, hover: TicketHover) {
  return {
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === "mouse") hover.set(id);
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === "mouse") hover.set(null);
    },
    onPointerUp: (e: PointerEvent) => {
      if (e.pointerType !== "mouse") hover.set(hover.active === id ? null : id);
    },
    onFocus: () => hover.set(id),
    onBlur: () => hover.set(null),
  };
}

// A player whose trains and stations are highlighted on the map.
export interface PlayerFocus {
  active: string | null;
  set: (playerId: string | null) => void;
}

// Hover (mouse), tap (touch) or keyboard focus highlights the player's pieces.
function focusProps(playerId: string, focus: PlayerFocus | undefined) {
  if (!focus) return {};
  return {
    tabIndex: 0,
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === "mouse") focus.set(playerId);
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === "mouse") focus.set(null);
    },
    onPointerUp: (e: PointerEvent) => {
      if (e.pointerType !== "mouse") focus.set(focus.active === playerId ? null : playerId);
    },
    onFocus: () => focus.set(playerId),
    onBlur: () => focus.set(null),
  };
}

const ticketName = (id: number) => `${cityLabel(TICKETS[id].from)} – ${cityLabel(TICKETS[id].to)}`;

export function TicketOfferPanel({
  offer,
  keepIds,
  onToggle,
  onKeep,
  busy,
  hover,
}: {
  offer: TicketOffer;
  keepIds: number[];
  onToggle: (id: number) => void;
  onKeep: () => void;
  busy: boolean;
  hover: TicketHover;
}) {
  const short = keepIds.length < offer.min;
  return (
    <section className="ttr-panel ttr-offer" aria-label="Ticket choice">
      <h3>Which tickets will you keep?</h3>
      <p className="ttr-note">
        Connect both cities to earn the points. Miss, and you lose them. Their cities are starred.
      </p>
      <ul className="ttr-tickets">
        {offer.ids
          .filter((id) => TICKETS[id])
          .map((id) => {
            const on = keepIds.includes(id);
            return (
              <li key={id} className={`ttr-ticket is-choice${on ? " is-kept" : ""}`} {...hoverProps(id, hover)}>
                <label>
                  <input type="checkbox" checked={on} onChange={() => onToggle(id)} />
                  <span>{ticketName(id)}</span>
                  <b>{TICKETS[id].points}</b>
                </label>
              </li>
            );
          })}
      </ul>
      <button className="btn btn-primary ttr-wide" disabled={busy || short} onClick={onKeep}>
        {short
          ? `Choose at least ${offer.min}`
          : `Keep ${keepIds.length} ticket${keepIds.length === 1 ? "" : "s"}`}
      </button>
    </section>
  );
}

// Tickets the player has completed so far, counting routes their stations could borrow.
export function completedTickets(state: TTRState, playerId: string): Set<number> {
  try {
    if (typeof scoring.scoreTickets === "function") {
      return new Set(scoring.scoreTickets(state, playerId)?.completedIds ?? []);
    }
  } catch {
    // Fall through to plain connectivity.
  }
  const owned = ROUTES.filter((r) => state.owners[r.id] === playerId);
  return new Set(
    (state.tickets[playerId] ?? []).filter((id) => {
      const t = TICKETS[id];
      return !!t && scoring.isConnected(owned, t.from, t.to);
    }),
  );
}

// Kept tickets, unfinished ones first, with completed ones checked off.
export function TicketList({
  ids,
  completed,
  hover,
  final = false,
}: {
  ids: number[];
  completed: Set<number>;
  hover: TicketHover;
  final?: boolean; // the game is over, so unfinished tickets count against you
}) {
  const sorted = ids.filter((id) => TICKETS[id]).sort((a, b) => Number(completed.has(a)) - Number(completed.has(b)));
  return (
    <ul className="ttr-tickets">
      {sorted.map((id) => {
        const done = completed.has(id);
        return (
          <li
            key={id}
            tabIndex={0}
            className={`ttr-ticket${done ? " is-done" : ""}`}
            aria-label={`${ticketName(id)}, ${TICKETS[id].points} points, ${done ? "connected" : "not connected"}`}
            {...hoverProps(id, hover)}
          >
            <span>{ticketName(id)}</span>
            {done && <em aria-hidden="true">✓</em>}
            <b>
              {final && !done && "−"}
              {TICKETS[id].points}
            </b>
          </li>
        );
      })}
    </ul>
  );
}

const Icon = ({ children, label }: { children: ReactNode; label: string }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" role="img" aria-label={label}>
    <title>{label}</title>
    {children}
  </svg>
);

// Everyone at a glance, in turn order. Hover or tap one to see their trains on the map.
export function PlayerStrip({
  state,
  playerId,
  nameOf,
  focus,
}: {
  state: TTRState;
  playerId: string;
  nameOf: (id: string | null) => string;
  focus: PlayerFocus;
}) {
  const waitingOn = (pid: string) =>
    state.phase === "setup" ? !!state.offers[pid] : state.phase === "playing" && state.order[state.current] === pid;
  return (
    <ol className="ttr-players" aria-label="Players">
      {state.order.map((pid) => {
        const pts = ROUTES.filter((r) => state.owners[r.id] === pid).reduce((n, r) => n + routePoints(r.length), 0);
        const acting = waitingOn(pid);
        const trains = state.trains[pid] ?? 0;
        return (
          <li
            key={pid}
            className={`ttr-player${acting ? " is-acting" : ""}${focus.active === pid ? " is-focus" : ""}`}
            style={{ ["--pc" as string]: playerColor(state, pid) }}
            {...focusProps(pid, focus)}
          >
            <span className="ttr-player-name">
              <strong>{pid === playerId ? `${nameOf(pid)} (you)` : nameOf(pid)}</strong>
              <b title={state.results ? "Final score" : "Points from routes so far"}>
                {state.results?.[pid]?.total ?? pts}
              </b>
            </span>
            <span className="ttr-player-stats">
              <span className={trains <= 5 ? "is-low" : undefined}>
                <Icon label="Trains left">
                  <path d="M1 3h14v7.5H1Z" fill="currentColor" />
                  <circle cx="4.5" cy="12" r="2" fill="currentColor" />
                  <circle cx="11.5" cy="12" r="2" fill="currentColor" />
                </Icon>
                {trains}
              </span>
              <span>
                <Icon label="Cards in hand">
                  <path d="M3 1.5h7v11H3Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M12 4.5h1.5v10H6V14" fill="none" stroke="currentColor" strokeWidth="1.8" />
                </Icon>
                {state.hands[pid]?.length ?? 0}
              </span>
              <span>
                <Icon label="Tickets">
                  <path d="M1 4h14v2.5a1.7 1.7 0 0 0 0 3V12H1V9.5a1.7 1.7 0 0 0 0-3Z" fill="currentColor" />
                </Icon>
                {state.tickets[pid]?.length ?? 0}
              </span>
              <span>
                <Icon label="Stations left">
                  <path d="M8 1.5 14.5 7V14H1.5V7Z" fill="currentColor" />
                </Icon>
                {STATIONS_PER_PLAYER - Object.values(state.stations).filter((o) => o === pid).length}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// Everyone's tickets once the game is over, best score first.
export function FinalTickets({
  state,
  nameOf,
  hover,
}: {
  state: TTRState;
  nameOf: (id: string | null) => string;
  hover: TicketHover;
}) {
  const results = state.results ?? {};
  const rows = state.order.filter((pid) => results[pid]).sort((a, b) => results[b].total - results[a].total);
  return (
    <div className="ttr-final">
      {rows.map((pid) => (
        <section key={pid} style={{ ["--pc" as string]: playerColor(state, pid) }}>
          <h3>{nameOf(pid)}'s tickets</h3>
          <TicketList ids={state.tickets[pid] ?? []} completed={completedTickets(state, pid)} hover={hover} final />
        </section>
      ))}
    </div>
  );
}

// Winner(s) of a finished game (using the rules' tie-breaks when present).
export function winners(state: TTRState): string[] {
  const results = state.results ?? {};
  const ids = state.order.filter((p) => results[p]);
  if (!ids.length) return [];
  const flagged = ids.filter((p) => (results[p] as { winner?: boolean }).winner === true);
  if (flagged.length) return flagged;
  const best = Math.max(...ids.map((p) => results[p].total));
  return ids.filter((p) => results[p].total === best);
}
