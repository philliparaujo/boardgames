import { CSSProperties, ReactNode, useEffect, useState } from "react";
import { GameRecord } from "../../types";
import { Dialog } from "../../ui/Dialog";
import { MomentStack, newEntries, useMoments, useStateChange } from "../../ui/Moments";
import { ResultsDialog, useResults } from "../../ui/Results";
import { GameMenu } from "../../ui/shell";
import { useGameSounds } from "../../ui/useGameSounds";
import { WaitingRoom } from "../../ui/WaitingRoom";
import { GameViewProps } from "../types";
import { FoodArt } from "./art";
import { bgOf, Card, CardBack, CATEGORY_LABEL, inkOf } from "./Cards";
import { CATEGORY, CUSTOM_MENU, FRUIT_PAIRS, Kind, KINDS, label, MENU_SHAPE, menuProblem, NAME, NIGIRI_TYPES, ONIGIRI_SHAPES, PRESETS, ROLL_ICONS, TAG, TEXT } from "./data";
import { dessertsOf, Plate, platesOf, pointsNow, roundBreakdown, RoundRow } from "./progress";
import { earlierCards, effOf, MIN_PLAYERS, turnKey, winnersOf } from "./rules";
import { playSgpSound, sgpSounds } from "./sounds";
import "./sushiGoParty.css";
import { Bonus, Played, SgpAction, SgpCard, SgpState, Targets, Want } from "./types";

// Pawn colours, by seat.
const PAWNS = ["#d8333a", "#1e78d0", "#2e9e4f", "#f2b705", "#8338b8", "#17b1c4", "#f56fb0", "#2f3b46"];

function variantsOf(kind: Kind): string[] {
  if (kind === "nigiri") return [...NIGIRI_TYPES];
  if (kind === "onigiri") return [...ONIGIRI_SHAPES];
  if (kind === "fruit") return FRUIT_PAIRS;
  return ROLL_ICONS[kind] ?? [];
}

const needsTargets = (kind: Kind) => kind === "specialOrder" || kind === "takeout";

// What the player has chosen so far this turn.
interface Draft {
  cardId: number | null;
  targets: Targets;
  chop: { id: number; second: number | null; targets: Targets } | null;
  spoon: { id: number; kind: Kind | ""; v: string; targets: Targets } | null;
}

const EMPTY: Draft = { cardId: null, targets: {}, chop: null, spoon: null };

// Drops empty target fields so the server gets only what was chosen.
function cleanTargets(t: Targets): Targets | undefined {
  const out: Targets = {};
  if (t.copyId !== undefined) out.copyId = t.copyId;
  if (t.flipIds && t.flipIds.length > 0) out.flipIds = t.flipIds;
  return Object.keys(out).length > 0 ? out : undefined;
}

export function SushiGoView({ game, playerId, onAction }: GameViewProps<SgpState, SgpAction>) {
  const s = game.state;
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: SgpAction) => {
    setError(null);
    try {
      await onAction(action);
      setDraft(EMPTY);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  if (game.status === "waiting" || !s) {
    return <Lobby game={game} playerId={playerId} run={run} error={error} />;
  }
  return <Table s={s} playerId={playerId} run={run} error={error} draft={draft} setDraft={setDraft} />;
}

// --- Waiting room -----------------------------------------------------------------

function Lobby({
  game,
  playerId,
  run,
  error,
}: {
  game: GameRecord<SgpState>;
  playerId: string;
  run: (a: SgpAction) => Promise<void>;
  error: string | null;
}) {
  const [picked, setPicked] = useState(PRESETS[0].id);
  const n = game.players.length;
  // A late joiner can rule out the chosen menu, so fall back to one that works.
  const open = PRESETS.filter((p) => !menuProblem(p, n));
  const preset = open.find((p) => p.id === picked) ?? open[0];
  const custom = picked === CUSTOM_MENU;
  const menu = custom ? CUSTOM_MENU : preset.id;
  // Your own menu starts from the one you were looking at. Cards that can't be used with this
  // many players drop out.
  const [own, setOwn] = useState<Kind[]>([]);
  const ownCards = own.filter((k) => !cardProblem(k, n));
  const missing = MENU_SHAPE.reduce((t, c) => t + c.count, 0) - ownCards.length;
  return (
    <WaitingRoom
      game={game}
      playerId={playerId}
      title="Sushi Go Party!"
      about="Play one card, pass the rest. Build the best meal over three rounds."
      minPlayers={MIN_PLAYERS}
      rules={<Rules kinds={[...KINDS]} />}
      error={error}
      notReady={custom && missing > 0 ? `Choose ${missing} more card${missing > 1 ? "s" : ""}` : undefined}
      onStart={() => run(custom ? { type: "start", menu, cards: ownCards } : { type: "start", menu })}
      options={
        <fieldset className="sgp-menus">
          <legend>Choose tonight's menu</legend>
          {PRESETS.map((p) => {
            const problem = menuProblem(p, n);
            const on = menu === p.id;
            return (
              <div key={p.id} className={`sgp-menu${problem ? " is-off" : ""}${on ? " is-on" : ""}`}>
                <label>
                  <input type="radio" name="sgp-menu" checked={on} disabled={!!problem} onChange={() => setPicked(p.id)} />
                  <span className="sgp-menu-info">
                    <strong>{p.name}</strong>
                    {(problem || on) && <span>{problem ?? p.summary}</span>}
                  </span>
                  <MenuStrip cards={p.cards} />
                </label>
                {on && <MenuList kinds={p.cards} full />}
              </div>
            );
          })}
          <div className={`sgp-menu${custom ? " is-on" : ""}`}>
            <label>
              <input
                type="radio"
                name="sgp-menu"
                checked={custom}
                onChange={() => {
                  if (!own.length) setOwn(preset.cards);
                  setPicked(CUSTOM_MENU);
                }}
              />
              <span className="sgp-menu-info">
                <strong>Make your own menu</strong>
                <span>1 roll, 3 appetizers, 2 specials and 1 dessert.</span>
              </span>
              {custom && <MenuStrip cards={KINDS.filter((k) => ownCards.includes(k))} />}
            </label>
            {custom && <MenuBuilder players={n} cards={ownCards} onChange={setOwn} />}
          </div>
        </fieldset>
      }
    />
  );
}

const cardProblem = (kind: Kind, players: number) => menuProblem({ id: "", name: "", summary: "", cards: [kind] }, players);

function MenuStrip({ cards }: { cards: Kind[] }) {
  return (
    <span className="sgp-menu-strip">
      {cards.map((k) => (
        <span key={k} style={{ background: bgOf(k) }} title={`${NAME[k]}: ${TEXT[k]}`}>
          <FoodArt kind={k} />
        </span>
      ))}
    </span>
  );
}

// Making your own menu: every card with what it does, and how many of each kind to choose.
function MenuBuilder({ players, cards, onChange }: { players: number; cards: Kind[]; onChange: (cards: Kind[]) => void }) {
  return (
    <div className="sgp-builder">
      <p className="sgp-hint">Nigiri are on every menu.</p>
      {MENU_SHAPE.map(({ category, count, kinds }) => {
        const chosen = cards.filter((k) => kinds.includes(k));
        const full = chosen.length >= count;
        return (
          <section key={category} aria-label={CATEGORY_LABEL[category]}>
            <h3>
              {count === 1 ? CATEGORY_LABEL[category].replace(/s$/, "") : CATEGORY_LABEL[category].replace(/s?$/, "s")}
              <span className={full ? "is-full" : ""}>
                {chosen.length} of {count}
              </span>
              {category === "dessert" && <small>Desserts stay for all three rounds and score at the end of the game.</small>}
            </h3>
            <div className="sgp-builder-cards">
              {kinds.map((k) => {
                const on = chosen.includes(k);
                const problem = cardProblem(k, players);
                // With one to choose, a new choice replaces the old one.
                const blocked = !on && full && count > 1;
                return (
                  <button
                    key={k}
                    type="button"
                    className={`sgp-dish${on ? " is-on" : ""}`}
                    aria-pressed={on}
                    disabled={!!problem || blocked}
                    title={blocked ? `Take one out first: ${count} are chosen` : undefined}
                    onClick={() =>
                      onChange(on ? cards.filter((x) => x !== k) : [...(count === 1 ? cards.filter((x) => !kinds.includes(x)) : cards), k])
                    }
                  >
                    <span className="sgp-menu-art" style={{ background: bgOf(k) }}>
                      <FoodArt kind={k} />
                    </span>
                    <span>
                      <strong>{NAME[k]}</strong>
                      <span>{problem ?? TEXT[k]}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Rules({ kinds }: { kinds: Kind[] }) {
  return (
    <div className="sgp-rules">
      <h2>Sushi Go Party! rules</h2>
      <p>
        Everyone picks one card at the same time, then all the hands move to the next player. When the hands run out, the round is
        scored and the table is cleared. Desserts stay in front of you for all three rounds and score at the end of the game. After three rounds, the most points wins.
      </p>
      <h3>What each card scores</h3>
      <MenuList kinds={kinds} full />
    </div>
  );
}

// --- Pieces -----------------------------------------------------------------------

function Pawn({ color, size = 14 }: { color: string; size?: number }) {
  return <span className="sgp-pawn" style={{ background: color, width: size, height: size }} aria-hidden="true" />;
}

// The cards in this game and how each one scores.
function MenuList({ kinds, full = false }: { kinds: Kind[]; full?: boolean }) {
  return (
    <ul className="sgp-menu-list">
      {kinds.map((k) => (
        <li key={k} title={`${CATEGORY_LABEL[CATEGORY[k]]}. ${TEXT[k]}`}>
          <span className="sgp-menu-art" style={{ background: bgOf(k) }}>
            <FoodArt kind={k} v={k === "nigiri" ? "salmon" : undefined} />
          </span>
          <span>
            <strong>
              {NAME[k]}
              {CATEGORY[k] === "dessert" && <small className="sgp-lasts">Lasts all game</small>}
            </strong>
            <span>{full ? TEXT[k] : k === "nigiri" ? "Egg 1, salmon 2, squid 3" : k === "miso" ? "3, or discard if others played" : TAG[k]}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : "0");

// One set of played cards: the food, how the set is going and what it's worth so far.
function PlateView({ plate, small }: { plate: Plate; small?: boolean }) {
  const { kind, items, note, points, latest } = plate;
  const title = plate.key === "flipped" ? "Flipped by a takeout box" : `${items.map((e) => label(e.kind, e.v)).join(", ") || NAME[kind]}: ${TEXT[kind]}`;
  return (
    <li
      className={`sgp-plate${small ? " is-small" : ""}${latest ? " is-new" : ""}${items.length ? "" : " is-none"}`}
      style={{ "--sgp-bg": bgOf(kind), "--sgp-ink": inkOf(kind) } as CSSProperties}
      title={title}
    >
      <span className="sgp-plate-food">
        {items.length ? items.map((e, i) => <FoodArt key={i} kind={e.kind} v={e.v} />) : <FoodArt kind={kind} />}
      </span>
      <span className="sgp-plate-text">
        <span className="sr-only">
          {items.length} {NAME[kind]},{" "}
        </span>
        <strong className="sgp-plate-name">{plate.key === "flipped" ? "Flipped" : NAME[kind]}</strong>
        <span className="sgp-plate-note">{note}</span>
      </span>
      {points !== null && <strong className="sgp-plate-points">{signed(points)}</strong>}
    </li>
  );
}

// Played cards of one kind, as real cards: side by side while there's room, overlapping when not.
function CardSet({ plate }: { plate: Plate }) {
  const { kind, items, note, points, latest } = plate;
  return (
    <li className={`sgp-set${latest ? " is-new" : ""}`} style={{ "--n": items.length || 1 } as CSSProperties}>
      <div className="sgp-set-cards">
        {items.map((e, i) => (
          <span key={i} className="sgp-slot">
            {plate.key === "flipped" ? <CardBack title="Flipped by a takeout box: worth 2" /> : <Card kind={e.kind} v={e.v} />}
          </span>
        ))}
        {!items.length && (
          <span className="sgp-slot is-none">
            <Card kind={kind} />
          </span>
        )}
      </div>
      <div className="sgp-set-foot">
        <span>{items.length ? note : `No ${NAME[kind].toLowerCase()}`}</span>
        {points !== null && <strong className="sgp-plate-points">{signed(points)}</strong>}
      </div>
    </li>
  );
}

const OVERLAP = 0.42; // how much of a covered card still shows; the same number is in the css

function Plates({ s, pid, small, cards }: { s: SgpState; pid: string; small?: boolean; cards?: boolean }) {
  const plates = platesOf(s, pid, s.pending ? turnKey(s) : turnKey(s) - 1);
  if (!plates.length) return <p className="sgp-empty">{s.done ? "The table is cleared." : "Nothing played yet this round."}</p>;
  if (cards) {
    const units = plates.reduce((t, p) => t + 1 + OVERLAP * Math.max(0, p.items.length - 1), 0);
    return (
      <div className="sgp-sets-box">
        <ul className="sgp-sets" style={{ "--units": units.toFixed(2), "--sets": plates.length } as CSSProperties}>
          {plates.map((p) => (
            <CardSet key={p.key} plate={p} />
          ))}
        </ul>
      </div>
    );
  }
  return (
    <ul className="sgp-plates">
      {plates.map((p) => (
        <PlateView key={p.key} plate={p} small={small} />
      ))}
    </ul>
  );
}

function Desserts({ entries }: { entries: Played[] }) {
  if (entries.length === 0) return null;
  return (
    <span className="sgp-desserts" title="Desserts kept for the end of the game">
      {dessertsOf(entries).map((d) => (
        <span key={d.label}>
          <FoodArt kind={d.eff.kind} v={d.eff.v} />
          <span className="sr-only">{d.label} </span>
          {d.n}
        </span>
      ))}
    </span>
  );
}

function statusOf(s: SgpState, p: string): { text: string; kind: "done" | "wait" | "menu" | "none" } {
  if (s.done) return { text: "", kind: "none" };
  if (s.pending?.pid === p) return { text: "Ordering", kind: "menu" };
  if (s.picks[p] || s.pending) return { text: "Picked", kind: "done" };
  return { text: "Choosing", kind: "wait" };
}

// Name, points, desserts and whether they've picked: the same line for you and everyone else.
function SeatHead({ s, pid, color, you }: { s: SgpState; pid: string; color: string; you?: boolean }) {
  const status = statusOf(s, pid);
  const now = s.done ? 0 : pointsNow(s, pid);
  const cards = s.hands[pid]?.length ?? 0;
  return (
    <header className="sgp-seat-head">
      <Pawn color={color} size={18} />
      <strong className="sgp-seat-name">
        {s.names[pid]}
        {you && " (you)"}
      </strong>
      <span className="sgp-seat-score" title="Total, and what this round is worth so far">
        <strong>{s.totals[pid]}</strong>
        {now !== 0 && <span> {signed(now)}</span>}
      </span>
      <Desserts entries={s.aside[pid] ?? []} />
      {!you && !s.done && (
        <span className="sgp-seat-cards" title={`${cards} cards in hand`}>
          <CardBack size="tiny" />
          {cards}
        </span>
      )}
      {!you && status.kind !== "none" && <span className={`sgp-chip-status is-${status.kind}`}>{status.text}</span>}
    </header>
  );
}

// For how many opponents this window has room to lay out every played card. More than that get
// a short label per set instead.
const ROOM: [string, number][] = [
  ["(min-width: 900px) and (min-height: 1050px)", 4],
  ["(min-width: 900px) and (min-height: 780px)", 2],
];
function useRoomFor(): number {
  const read = () => (typeof window === "undefined" ? undefined : ROOM.find(([q]) => window.matchMedia?.(q).matches)?.[1]) ?? 1;
  const [room, setRoom] = useState(read);
  useEffect(() => {
    const update = () => setRoom(read());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return room;
}

// Another player's place at the table.
function Seat({ s, pid, color, cards }: { s: SgpState; pid: string; color: string; cards: boolean }) {
  return (
    <section className="sgp-seat" style={{ "--sgp-pawn": color } as CSSProperties} aria-label={s.names[pid]}>
      <SeatHead s={s} pid={pid} color={color} />
      <Plates s={s} pid={pid} small cards={cards} />
    </section>
  );
}

// A card on your table, as a small button to choose it with.
function CardChip({ e, on, onClick }: { e: Played; on: boolean; onClick: () => void }) {
  const eff = effOf(e);
  return (
    <button type="button" className={`sgp-want${on ? " is-on" : ""}`} aria-pressed={on} onClick={onClick}>
      <FoodArt kind={eff.kind} v={eff.v} className="sgp-want-icon" />
      {label(eff.kind, eff.v)}
    </button>
  );
}

// Choices a card needs when it's played: which earlier card a special order copies, or which a takeout box flips.
function TargetsPicker({
  kind,
  earlier,
  value,
  onChange,
}: {
  kind: Kind;
  earlier: Played[];
  value: Targets;
  onChange: (t: Targets) => void;
}) {
  if (kind === "specialOrder") {
    if (earlier.length === 0) return <p className="sgp-hint">Nothing to copy yet, so this special order will be discarded.</p>;
    return (
      <div className="sgp-option">
        <span className="sgp-label">Special order copies</span>
        <div className="sgp-pick-row">
          {earlier.map((c) => (
            <CardChip key={c.id} e={c} on={value.copyId === c.id} onClick={() => onChange({ copyId: value.copyId === c.id ? undefined : c.id })} />
          ))}
        </div>
      </div>
    );
  }
  if (kind === "takeout") {
    const flippable = earlier.filter((c) => !c.flipped);
    if (flippable.length === 0) return <p className="sgp-hint">No earlier cards to flip.</p>;
    const chosen = value.flipIds ?? [];
    return (
      <div className="sgp-option">
        <span className="sgp-label">Takeout box flips, for 2 points each</span>
        <div className="sgp-pick-row">
          {flippable.map((c) => (
            <CardChip key={c.id} e={c} on={chosen.includes(c.id)} onClick={() => onChange({ flipIds: chosen.includes(c.id) ? chosen.filter((id) => id !== c.id) : [...chosen, c.id] })} />
          ))}
        </div>
      </div>
    );
  }
  return null;
}

// --- Table ------------------------------------------------------------------------

function Table({
  s,
  playerId,
  run,
  error,
  draft,
  setDraft,
}: {
  s: SgpState;
  playerId: string;
  run: (a: SgpAction) => Promise<void>;
  error: string | null;
  draft: Draft;
  setDraft: (d: Draft | ((d: Draft) => Draft)) => void;
}) {
  const { moments, push } = useMoments();
  const { muted, toggleMute } = useGameSounds(s, playerId, sgpSounds, playSgpSound);
  const roomFor = useRoomFor();
  const [recap, setRecap] = useState<{ round: number; rows: RoundRow[] } | null>(null);
  const [showResults, setShowResults] = useResults(s.done, 600);
  const me = playerId;
  const seated = s.order.includes(me);
  const colorOf = (p: string) => PAWNS[Math.max(0, s.order.indexOf(p)) % PAWNS.length];
  // Opponents in seat order starting after me, so the player you pass to comes first.
  const mine = s.order.indexOf(me);
  const others = seated ? [...s.order.slice(mine + 1), ...s.order.slice(0, mine)] : s.order;

  const hand = seated ? s.hands[me] ?? [] : [];
  const earlier = seated ? earlierCards(s, me) : [];
  const chopEntry = earlier.find((e) => effOf(e).kind === "chopsticks" && !e.flipped);
  const spoonEntry = earlier.find((e) => effOf(e).kind === "spoon" && !e.flipped);
  const myPick = seated ? s.picks[me] : undefined;
  const pendingMenu = s.pending;
  const choosing = seated && !s.done && !pendingMenu && !myPick;
  const selected = hand.find((c) => c.id === draft.cardId) ?? null;
  const second = draft.chop ? hand.find((c) => c.id === draft.chop!.second) ?? null : null;
  const waitingOn = s.order.filter((p) => !s.picks[p]).map((p) => s.names[p]);
  const passTo = seated ? s.names[s.order[(mine + 1) % s.order.length]] : "";

  // Your cards keep the same order all round, so sets sit together.
  const place = (c: SgpCard) => `${String(s.kinds.indexOf(c.kind)).padStart(2, "0")}${c.v ?? ""}`;
  const sorted = [...hand].sort((a, b) => place(a).localeCompare(place(b)) || a.id - b.id);

  useStateChange(s, (prev, next) => {
    push(
      ...newEntries(prev.log, next.log)
        .filter((l) => /spoon!|uramaki|miso soups|calls chopsticks|takeout box|special order copying/.test(l))
        .map((text) => ({ text })),
    );
    if (next.rounds.length > prev.rounds.length) {
      const last = next.rounds[next.rounds.length - 1];
      setRecap({ round: last.round, rows: roundBreakdown(prev, last.points) });
      return;
    }
    const left = (x: SgpState) => (x.done || x.pending ? [] : x.order.filter((p) => !x.picks[p]));
    if (next.pending?.pid === me && prev.pending?.pid !== me) push({ text: "Your menu has arrived", tone: "turn" });
    else if (left(next).length === 1 && left(next)[0] === me && left(prev).length > 1)
      push({ text: "Everyone's waiting for you", tone: "turn" });
  });

  const clickHandCard = (c: SgpCard) => {
    setDraft((d) => {
      if (d.cardId === c.id) return { ...d, cardId: null, targets: {} };
      if (d.chop && d.chop.second === c.id) return { ...d, chop: { ...d.chop, second: null, targets: {} } };
      if (d.chop && d.cardId !== null && d.chop.second === null) return { ...d, chop: { ...d.chop, second: c.id, targets: {} } };
      return { ...d, cardId: c.id, targets: {} };
    });
  };

  const submitPick = () => {
    if (!selected) return;
    const bonuses: Bonus[] = [];
    if (draft.chop && draft.chop.second !== null) {
      bonuses.push({ type: "chopsticks", id: draft.chop.id, second: draft.chop.second, targets: cleanTargets(draft.chop.targets) });
    }
    if (draft.spoon && draft.spoon.kind) {
      const want: Want = { kind: draft.spoon.kind, v: draft.spoon.v || undefined };
      bonuses.push({ type: "spoon", id: draft.spoon.id, want, targets: cleanTargets(draft.spoon.targets) });
    }
    void run({ type: "pick", cardId: selected.id, targets: cleanTargets(draft.targets), bonuses: bonuses.length ? bonuses : undefined });
  };

  const menuCard = pendingMenu?.options.find((c) => c.id === draft.cardId) ?? null;
  const canKeep = !!selected && !(draft.chop && draft.chop.second === null) && !(draft.spoon && !draft.spoon.kind);

  let message: string;
  if (s.done) message = "Thanks for dining! The game is over.";
  else if (pendingMenu)
    message = pendingMenu.pid === me ? "Your menu arrived: choose one dish to play now." : `${s.names[pendingMenu.pid]} is ordering from the menu`;
  else if (!seated) message = "You're watching this game.";
  else if (myPick) message = `Waiting for ${waitingOn.join(", ")}`;
  else if (!selected) message = `Pick one card to play. The rest pass to ${passTo}.`;
  else if (draft.chop && draft.chop.second === null) message = "Chopsticks: now pick a second card from your hand.";
  else message = `Play ${label(selected.kind, selected.v)}?`;

  const ordering = pendingMenu?.pid === me && !s.done;
  const picking =
    (ordering && !!menuCard && needsTargets(menuCard.kind)) ||
    (choosing && (!!draft.spoon || (!!selected && needsTargets(selected.kind)) || (!!second && needsTargets(second.kind))));
  const winners = s.done ? winnersOf(s) : [];
  // Points first, then desserts kept, the same tie-break the rules use.
  const beats = (a: string, b: string) => s.totals[a] - s.totals[b] || s.aside[a].length - s.aside[b].length;

  return (
    <div className="sgp">
      <header className="sgp-bar">
        <span className="sgp-round">Round {s.round} of 3</span>
        {!s.done && (
          <span className="sgp-turns">
            Turn {s.turn} of {s.handSize}
            <span className="sgp-pips" aria-hidden="true">
              {Array.from({ length: s.handSize }, (_, i) => (
                <span key={i} className={`sgp-pip${i + 1 < s.turn ? " is-past" : i + 1 === s.turn ? " is-now" : ""}`} />
              ))}
            </span>
          </span>
        )}
        <span className="sgp-bar-menu">{s.menuName}</span>
        {s.done && (
          <button type="button" className="btn btn-small" onClick={() => setShowResults(true)}>
            See results
          </button>
        )}
        <GameMenu rules={<Rules kinds={s.kinds} />} muted={muted} onToggleMute={toggleMute} />
      </header>

      <div className={`sgp-seats is-${others.length}${others.length > 4 ? " is-crowded" : ""}`}>
        {others.map((p) => (
          <Seat key={p} s={s} pid={p} color={colorOf(p)} cards={others.length <= roomFor} />
        ))}
      </div>

      <aside className="sgp-side">
        <h2>Tonight's menu</h2>
        <MenuList kinds={s.kinds} />
        {s.rounds.length > 0 && !s.done && <RoundTable s={s} colorOf={colorOf} />}
        <h2>Log</h2>
        <ol className="sgp-log">
          {s.log
            .slice(-20)
            .reverse()
            .map((line, i) => (
              <li key={i}>{line}</li>
            ))}
        </ol>
      </aside>

      <section className="sgp-dock" aria-label="Your table and hand">
        {seated && (
          <div className="sgp-me" style={{ "--sgp-pawn": colorOf(me) } as CSSProperties}>
            <SeatHead s={s} pid={me} color={colorOf(me)} you />
            <Plates s={s} pid={me} cards />
          </div>
        )}

        {picking && (
          <div className="sgp-options">
            {ordering ? (
              <TargetsPicker kind={menuCard!.kind} earlier={earlier} value={draft.targets} onChange={(t) => setDraft((d) => ({ ...d, targets: t }))} />
            ) : (
              <>
                    {draft.spoon && (
                      <div className="sgp-option">
                        <span className="sgp-label">Ask the next player who has</span>
                        <div className="sgp-pick-row">
                          {s.kinds.map((k) => (
                            <button
                              key={k}
                              type="button"
                              className={`sgp-want${draft.spoon!.kind === k ? " is-on" : ""}`}
                              aria-pressed={draft.spoon!.kind === k}
                              onClick={() => setDraft((d) => ({ ...d, spoon: d.spoon && { ...d.spoon, kind: k, v: "", targets: {} } }))}
                            >
                              <FoodArt kind={k} className="sgp-want-icon" />
                              {NAME[k]}
                            </button>
                          ))}
                        </div>
                        {draft.spoon.kind && variantsOf(draft.spoon.kind).length > 0 && (
                          <div className="sgp-pick-row">
                            {["", ...variantsOf(draft.spoon.kind)].map((v) => (
                              <button
                                key={v || "any"}
                                type="button"
                                className={`sgp-want is-small${draft.spoon!.v === v ? " is-on" : ""}`}
                                aria-pressed={draft.spoon!.v === v}
                                onClick={() => setDraft((d) => ({ ...d, spoon: d.spoon && { ...d.spoon, v } }))}
                              >
                                {v ? label(draft.spoon!.kind as Kind, v) : "Any"}
                              </button>
                            ))}
                          </div>
                        )}
                        {draft.spoon.kind && needsTargets(draft.spoon.kind) && (
                          <TargetsPicker
                            kind={draft.spoon.kind}
                            earlier={earlier}
                            value={draft.spoon.targets}
                            onChange={(t) => setDraft((d) => ({ ...d, spoon: d.spoon && { ...d.spoon, targets: t } }))}
                          />
                        )}
                      </div>
                    )}

                    {selected && needsTargets(selected.kind) && (
                      <TargetsPicker kind={selected.kind} earlier={earlier} value={draft.targets} onChange={(t) => setDraft((d) => ({ ...d, targets: t }))} />
                    )}
                    {second && needsTargets(second.kind) && (
                      <TargetsPicker
                        kind={second.kind}
                        earlier={earlier}
                        value={draft.chop?.targets ?? {}}
                        onChange={(t) => setDraft((d) => ({ ...d, chop: d.chop && { ...d.chop, targets: t } }))}
                      />
                    )}
              </>
            )}
          </div>
        )}

        <div className="sgp-prompt">
          <p role="status">{message}</p>
          {error && <p role="alert">{error}</p>}
          {choosing && (
            <>
                        {chopEntry && (
                          <button
                            type="button"
                            className={`sgp-toggle${draft.chop ? " is-on" : ""}`}
                            aria-pressed={!!draft.chop}
                            onClick={() => setDraft((d) => ({ ...d, chop: d.chop ? null : { id: chopEntry.id, second: null, targets: {} } }))}
                          >
                            <FoodArt kind="chopsticks" className="sgp-toggle-icon" />
                            Use chopsticks: play two
                          </button>
                        )}
                        {spoonEntry && (
                          <button
                            type="button"
                            className={`sgp-toggle${draft.spoon ? " is-on" : ""}`}
                            aria-pressed={!!draft.spoon}
                            onClick={() => setDraft((d) => ({ ...d, spoon: d.spoon ? null : { id: spoonEntry.id, kind: "", v: "", targets: {} } }))}
                          >
                            <FoodArt kind="spoon" className="sgp-toggle-icon" />
                            Use spoon: ask for a card
                          </button>
                        )}
              <button type="button" className="btn btn-primary btn-large" disabled={!canKeep} onClick={submitPick}>
                {selected ? `Play ${label(selected.kind, selected.v)}${second ? ` + ${label(second.kind, second.v)}` : ""}` : "Pick a card"}
              </button>
            </>
          )}
          {ordering && (
            <button
              type="button"
              className="btn btn-primary btn-large"
              disabled={!menuCard}
              onClick={() => menuCard && run({ type: "menuPick", cardId: menuCard.id, targets: cleanTargets(draft.targets) })}
            >
              {menuCard ? `Play ${label(menuCard.kind, menuCard.v)}` : "Choose a dish"}
            </button>
          )}
        </div>

        {seated && !s.done && (
          <div className="sgp-belt" key={`${s.round}-${s.turn}-${ordering}`}>
            {ordering
              ? pendingMenu.options.map((c) => (
                      <Card
                        key={c.id}
                        kind={c.kind}
                        v={c.v}
                        selected={draft.cardId === c.id}
                        dim={c.kind === "menu"}
                        onClick={c.kind === "menu" ? undefined : () => setDraft({ ...EMPTY, cardId: c.id })}
                      />
                    ))
              : sorted.map((c) => {
                      const isMain = myPick ? myPick.cardId === c.id : draft.cardId === c.id;
                      const isSecond = myPick
                        ? (myPick.bonuses ?? []).some((b) => b.type === "chopsticks" && b.second === c.id)
                        : draft.chop?.second === c.id;
                      return (
                        <Card
                          key={c.id}
                          kind={c.kind}
                          v={c.v}
                          selected={isMain || isSecond}
                          dim={!!myPick && !isMain && !isSecond}
                          badge={isMain ? "Play" : isSecond ? "2nd" : undefined}
                          onClick={choosing ? () => clickHandCard(c) : undefined}
                        />
                      );
                    })}
          </div>
        )}
      </section>

      <MomentStack moments={moments} />

      {recap && !s.done && (
        <Dialog label={`Round ${recap.round} scores`} className="sgp-recap" onClose={() => setRecap(null)}>
          <h2 tabIndex={-1} data-focus-first>
            Round {recap.round} is over
          </h2>
          <Breakdown recap={recap} s={s} colorOf={colorOf} me={me} />
          <div className="ui-dialog-actions">
            <button type="button" className="btn btn-primary btn-large" onClick={() => setRecap(null)}>
              On to round {s.round}
            </button>
          </div>
        </Dialog>
      )}

      {s.done && showResults && (
        <ResultsDialog
          title={
            winners.length > 1
              ? `It's a tie: ${winners.map((p) => s.names[p]).join(" and ")}!`
              : winners[0] === me
                ? "You win!"
                : `${s.names[winners[0]]} wins!`
          }
          subtitle="Thanks for dining! Ties go to whoever has the most desserts."
          me={me}
          columns={[...s.rounds.map((r) => `Round ${r.round}`), "Dessert"]}
          rows={s.order.map((p) => ({
            id: p,
            name: s.names[p],
            rank: 1 + s.order.filter((o) => beats(o, p) > 0).length,
            color: colorOf(p),
            total: s.totals[p],
            cells: [
              ...s.rounds.map((r) => r.points[p] ?? 0),
              <span key="d" className="sgp-dessert-cell">
                <Desserts entries={s.aside[p]} />
                {signed(s.dessertScores?.[p] ?? 0)}
              </span>,
            ],
          }))}
          onClose={() => setShowResults(false)}
        >
          {recap && (
            <details className="sgp-last-round">
              <summary>Where the points came from in round {recap.round}</summary>
              <Breakdown recap={recap} s={s} colorOf={colorOf} me={me} />
            </details>
          )}
        </ResultsDialog>
      )}
    </div>
  );
}

// Points by dish for one round, best first.
function Breakdown({
  recap,
  s,
  colorOf,
  me,
}: {
  recap: { round: number; rows: RoundRow[] };
  s: SgpState;
  colorOf: (p: string) => string;
  me: string;
}) {
  const kinds = s.kinds.filter((k) => recap.rows.some((r) => r.parts?.[k]));
  const cell = (r: RoundRow, k: Kind): ReactNode => (r.parts ? (r.parts[k] ? signed(r.parts[k]!) : "") : "?");
  return (
    <div className="ui-table-scroll">
      <table className="ui-results-table sgp-breakdown">
        <thead>
          <tr>
            <th scope="col">Player</th>
            {kinds.map((k) => (
              <th scope="col" key={k} title={NAME[k]}>
                <span className="sgp-menu-art" style={{ background: bgOf(k) }}>
                  <FoodArt kind={k} v={k === "nigiri" ? "salmon" : undefined} />
                </span>
                <span className="sr-only">{NAME[k]}</span>
              </th>
            ))}
            <th scope="col">Round</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {[...recap.rows]
            .sort((a, b) => b.points - a.points)
            .map((r, i, all) => (
              <tr key={r.id} className={r.points === all[0].points ? "is-winner" : ""}>
                <th scope="row">
                  <Pawn color={colorOf(r.id)} /> {s.names[r.id]}
                  {r.id === me && " (you)"}
                </th>
                {kinds.map((k) => (
                  <td key={k}>{cell(r, k)}</td>
                ))}
                <td className="ui-total">{signed(r.points)}</td>
                <td>{s.totals[r.id]}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function RoundTable({ s, colorOf }: { s: SgpState; colorOf: (p: string) => string }) {
  return (
    <section>
      <h2>Scores</h2>
      <table className="sgp-scores">
        <thead>
          <tr>
            <th>Player</th>
            {s.rounds.map((r) => (
              <th key={r.round}>R{r.round}</th>
            ))}
            {s.dessertScores && <th>Dessert</th>}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {s.order.map((p) => (
            <tr key={p}>
              <td>
                <span className="sgp-player-tag">
                  <Pawn color={colorOf(p)} size={10} />
                  {s.names[p]}
                </span>
              </td>
              {s.rounds.map((r) => (
                <td key={r.round}>{r.points[p] ?? 0}</td>
              ))}
              {s.dessertScores && <td>{s.dessertScores[p] ?? 0}</td>}
              <td>
                <strong>{s.totals[p]}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
