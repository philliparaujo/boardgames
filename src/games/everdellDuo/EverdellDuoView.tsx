import { ReactNode, useEffect, useState } from "react";
import { GameRecord } from "../../types";
import { Moment, MomentStack, newEntries, useMoments, useStateChange } from "../../ui/Moments";
import { ResultsDialog, useResults } from "../../ui/Results";
import { GameMenu } from "../../ui/shell";
import { useGameSounds } from "../../ui/useGameSounds";
import { WaitingRoom } from "../../ui/WaitingRoom";
import { GameViewProps } from "../types";
import { CardView, Icon, Notation, ResourceList, SYMBOLS } from "./CardView";
import { CARD_INDEX } from "./cardIndex";
import { cardData, eventData, EVENT_REWARDS, FARMS, JOURNEY_POINTS, riverData } from "./data";
import "./everdellDuo.css";
import { allLocs, other, playableCards, playVia, SEASONS, TRACK_END, WORKERS, workerProblem } from "./rules";
import { RulesPanel } from "./RulesPanel";
import { scorePlayer } from "./scoring";
import { duoSounds, playDuoSound } from "./sounds";
import { COLORS, DuoAction, DuoState, EventData, EventItem, Loc, Pending, RESOURCES, RiverData, Track } from "./types";

const ITEM_TEXT: Partial<Record<EventItem, string>> = {
  resources: "of any resource",
  hand: "cards in hand",
  city: "cards in city",
  sameColor: "of one color (not green)",
};

function ItemIcon({ item }: { item: EventItem }) {
  if (item === "critter") return <span title="Critter">🐭</span>;
  if (item === "construction") return <span title="Construction">🏠</span>;
  if ((COLORS as string[]).indexOf(item) !== -1) return <Icon name={`${item}type`} label={`${item} card`} />;
  if (ITEM_TEXT[item]) return <span className="duo-item-text">{ITEM_TEXT[item]}</span>;
  return <Icon name={item} />;
}

function Requirement({ event }: { event: EventData }) {
  if (event.more) {
    const [a, b] = event.more.items;
    return (
      <span title="More of these two combined than your opponent, at least 1 of each, and at least the number shown">
        More <ItemIcon item={a} /> + <ItemIcon item={b} /> ({event.more.min}+)
      </span>
    );
  }
  const need = event.need ?? {};
  const kinds = Object.keys(need) as (keyof typeof need)[];
  // The same number of many things reads as "2 of each".
  if (kinds.length > 2 && kinds.every((k) => need[k] === need[kinds[0]]))
    return (
      <span className="duo-each" title={`${need[kinds[0]]} of each`}>
        {need[kinds[0]]}×
        {kinds.map((k) => (
          <ItemIcon key={k} item={k} />
        ))}
      </span>
    );
  return (
    <span>
      {kinds.map((k) => (
        <span key={k} className="duo-count">
          {need[k]}
          <ItemIcon item={k} />
        </span>
      ))}
    </span>
  );
}

const LOG_SHOWN = 3; // the latest moves; the rest are one click away

const HARE = "#c8641b";
const TORTOISE = "#2b7a55";

// Events that are still guesses have a * after their name in the data; players don't need it.
const plain = (text: string) => text.replace(/\*/g, "");

// {symbols} as words, for text that can't hold icons: "{resin}{resin}" is "2 resin".
export const inWords = (text: string) =>
  plain(text).replace(/(\{[^}]+\})+/g, (run) => {
    const count = new Map<string, number>();
    for (const k of run.slice(1, -1).split("}{")) count.set(k, (count.get(k) ?? 0) + 1);
    return Array.from(count, ([k, n]) => (k === ">" ? "for" : `${n > 1 ? `${n} ` : ""}${SYMBOLS[k]?.label ?? k}`)).join(" + ");
  });

// What each place does, in plain words.
const FARM_HELP = [
  "Gain 3 twigs.",
  "Gain 2 resin or 2 berries.",
  "Draw a card from the deck and gain 1 of any resource.",
  "Take a card from the Meadow and gain 1 Occupied token.",
];
const RIVER_HELP: Record<string, string> = {
  greenCity: "Activate 2 different green cards in your city.",
  greenMeadow: "Activate 2 different green cards in the Meadow.",
  copyWorker: "Use any location that already has a worker on it, except Events.",
  twoFarms: "Discard a card to use 2 different Farms.",
  deckPlay: "Draw a card from the deck, then play a card for 1 resource less.",
  meadowPlay: "Take a card from the Meadow, then play a card for 1 resource less.",
  play: "Play a card for 2 resources less.",
  trade: "Pay 1 of any resource to gain 3 of any resource.",
};
const riverHelp = (tile: RiverData) => (tile.effect && RIVER_HELP[tile.effect]) || `Gain ${inWords(tile.text)}.`;

// What a player gained or spent between two states, such as "+2 berry, +1 point".
export function gains(prev: DuoState, next: DuoState, p: string): string {
  const [a, b] = [prev.players[p], next.players[p]];
  const parts: [number, string, string][] = [
    ...RESOURCES.map((r): [number, string, string] => [b.resources[r] - a.resources[r], r, r]),
    [b.points - a.points, "point", "points"],
    [b.hand.length - a.hand.length, "card", "cards"],
  ];
  return parts
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `+${n} ${n === 1 ? one : many}`)
    .join(", ");
}

export function EverdellDuoView({ game: rawGame, playerId, onAction }: GameViewProps) {
  // The registry stores every game's state as unknown; this game's reducer owns the shape.
  const game = rawGame as GameRecord<DuoState>;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The card picked from the hand or Meadow, or "deck".
  const [selected, setSelected] = useState<string | null>(null);
  // Cards to discard for resources, or null when not trading.
  const [trade, setTrade] = useState<string[] | null>(null);
  // Options ticked so far in a choice that allows several.
  const [ticked, setTicked] = useState<string[]>([]);
  // Start option: keep running scores hidden until the game ends.
  const [hideScores, setHideScores] = useState(true);
  // The location about to get a worker, until it's confirmed.
  const [placing, setPlacing] = useState<Loc | null>(null);
  const [allLog, setAllLog] = useState(false);
  const { moments, push } = useMoments({ replace: true });
  const { muted, toggleMute } = useGameSounds(game.state, playerId, duoSounds, playDuoSound);
  const [showResults, setShowResults] = useResults(!!game.state?.results, 900);

  // A selection only makes sense for the position it was made in.
  useEffect(() => {
    setSelected(null);
    setTrade(null);
    setTicked([]);
    setPlacing(null);
  }, [game.version]);

  async function send(action: DuoAction) {
    setBusy(true);
    setError(null);
    try {
      await onAction(action);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const nameOf = (id: string) => game.players.find((p) => p.id === id)?.name ?? id;

  useStateChange(game.state, (prev, next) => {
    const news: Moment[] = [];
    if (next.season !== prev.season)
      news.push({ text: `${SEASONS[next.season]} begins`, detail: "Workers come home, and the River changes", tone: "good" });
    const rival = other(next, next.players[playerId] ? playerId : next.hare);
    const theirs = newEntries(prev.log, next.log).filter((l) => l.by === rival);
    const last = theirs[theirs.length - 1];
    if (last)
      news.push({
        text: `${nameOf(rival)} ${inWords(last.text)}`,
        detail: gains(prev, next, rival) || undefined,
        color: rival === next.hare ? HARE : TORTOISE,
      });
    const mine = next.players[playerId] ? gains(prev, next, playerId) : "";
    if (mine) news.push({ text: `You: ${mine}`, tone: "good" });
    const up = (x: DuoState) => (x.pending ? x.pending.player : x.current);
    if (up(next) === playerId && up(prev) !== playerId) news.push({ text: next.pending ? "Your choice" : "Your turn", tone: "turn" });
    push(...news);
  });

  const s = game.state;
  if (game.status === "waiting" || !s) {
    return (
      <WaitingRoom
        game={game}
        playerId={playerId}
        title="Everdell Duo"
        about="Competitive mode: each player builds their own woodland city over four seasons, and the highest score wins. Who plays the Hare and who plays the Tortoise is random."
        minPlayers={2}
        rules={<RulesPanel />}
        busy={busy}
        error={error}
        onStart={() => send({ type: "start", hideScores })}
        options={
          <label className="duo-option">
            <input type="checkbox" checked={hideScores} onChange={(e) => setHideScores(e.target.checked)} />
            Hide scores until the end of the game
          </label>
        }
      />
    );
  }

  const me = s.players[playerId] ? playerId : null; // null for spectators
  const viewer = me ?? s.hare;
  const foe = other(s, viewer);
  const myChoice = s.pending && s.pending.player === me ? s.pending : null;
  const myTurn = s.current === me && !s.pending && !!me;
  const canAct = myTurn && !busy;
  const playable = myTurn && me ? playableCards(s, me) : [];
  // Playable cards that can't simply be paid for, with the abilities that allow them.
  const via: Record<string, string[]> = {};
  if (me) for (const id of playable) via[id] = playVia(s, me, id);
  const special = (id: string) => (via[id] ?? []).length > 0;
  const viaBadge = (id: string) =>
    special(id) ? (
      <span className="duo-card-via" title={`You can't pay its cost, but you can play it using ${via[id].join(" or ")}`}>
        ✦ via {via[id].map((n) => n.replace(/^(the|an) /, "")).join(" / ")}
      </span>
    ) : undefined;

  // Choices of cards and locations are made by clicking them where they are on the board.
  const choiceIds = myChoice ? myChoice.options.map((o) => o.id) : [];
  const offered = (id: string) => choiceIds.indexOf(id) !== -1;
  const pick = (id: string) => {
    if (!myChoice || busy) return;
    if (myChoice.max === 1) send({ type: "choose", ids: [id] });
    else if (ticked.indexOf(id) !== -1) setTicked(ticked.filter((t) => t !== id));
    else if (ticked.length < myChoice.max) setTicked([...ticked, id]);
  };
  const cityCards = [...s.players[viewer].city, ...s.players[foe].city];
  const onBoard = new Set<string>([
    ...s.meadow.filter((c): c is string => c !== null),
    ...(me ? s.players[me].hand : []),
    ...cityCards,
    ...allLocs(s),
  ]);

  const workersAt = (loc: Loc) =>
    s.workers.filter((w) => w.loc === loc).map((w, i) => (
      <span key={i} className="duo-worker" title={`${nameOf(w.player)}'s worker`}>
        {w.player === s.hare ? "🐇" : "🐢"}
      </span>
    ));

  // Placing a worker can't be taken back, so the first click only picks the place.
  const aim = (loc: Loc) => {
    setSelected(null);
    setTrade(null);
    setPlacing(placing === loc ? null : loc);
  };

  // What a location is called and does, in words.
  const placeName = (loc: Loc) => {
    const [kind, at] = loc.split(":");
    if (kind === "card") return cardData(at).name;
    if (kind === "event") return plain(eventData(s.events[Number(at)].id).name);
    return kind === "farm" ? "Farm" : "River";
  };
  const helpFor = (loc: Loc) => {
    const [kind, at] = loc.split(":");
    if (kind === "farm") return FARM_HELP[Number(at)];
    if (kind === "river") return riverHelp(riverData(s.river[Number(at)]));
    if (kind === "event")
      return `Worth ${eventData(s.events[Number(at)].id).points} points at the end, plus a reward now: ${inWords(EVENT_REWARDS[Number(at)])}.`;
    return CARD_INDEX[at];
  };

  const location = (loc: Loc, className: string, content: ReactNode) => {
    const choosing = offered(loc);
    const problem = me ? workerProblem(s, me, loc) : "You're not playing";
    const open = choosing || (canAct && !problem);
    return (
      <button
        key={loc}
        type="button"
        className={`duo-loc ${className} ${open ? "is-open" : ""} ${ticked.indexOf(loc) !== -1 || placing === loc ? "is-ticked" : ""}`}
        disabled={!open}
        title={`${helpFor(loc)} ${choosing ? "Choose this location." : problem ? `${problem}.` : "Click to place a worker here."}`}
        onClick={() => (choosing ? pick(loc) : aim(loc))}
      >
        {content}
        {workersAt(loc)}
      </button>
    );
  };

  const toggle = (id: string) => {
    setPlacing(null);
    if (trade && me && s.players[me].hand.indexOf(id) !== -1) {
      setTrade(trade.indexOf(id) !== -1 ? trade.filter((t) => t !== id) : [...trade, id]);
    } else {
      setSelected(selected === id ? null : id);
    }
  };

  // The Meadow columns each token touches: the token sits on the corner between two columns.
  const touches = (position: number, column: number) => column === position - 1 || column === position;
  const meadowRow = (row: number) => (
    <div className="duo-meadow-row">
      {s.meadow.slice(row * 6, row * 6 + 6).map((id, i) =>
        id ? (
          <CardView
            key={id}
            id={id}
            marks={
              touches(s.sun, i) || touches(s.moon, i) ? (
                <>
                  {touches(s.sun, i) && <span title="By the Sun: can be played from the Meadow">☀️</span>}
                  {touches(s.moon, i) && <span title="By the Moon: can be played from the Meadow">🌙</span>}
                </>
              ) : undefined
            }
            selected={selected === id || ticked.indexOf(id) !== -1}
            highlight={offered(id) || playable.indexOf(id) !== -1}
            special={!offered(id) && special(id)}
            onClick={offered(id) ? () => pick(id) : canAct ? () => toggle(id) : undefined}
          >
            {!offered(id) && viaBadge(id)}
          </CardView>
        ) : (
          <div key={i} className="duo-card is-empty" />
        ),
      )}
    </div>
  );

  const city = (p: string) => (
    <>
      {s.players[p].city.length === 0 && <p className="duo-empty">No cards in the city yet.</p>}
      <div className="duo-city">
        {[...s.players[p].city]
          .sort((a, b) => COLORS.indexOf(cardData(a).color) - COLORS.indexOf(cardData(b).color))
          .map((id) => {
            const loc = `card:${id}`;
            const under = (s.tucked[id] ?? []).length;
            const canVisit = canAct && !!me && cardData(id).color === "red" && !workerProblem(s, me, loc);
            // A card is offered by its id, or by its location when it's a red card to activate.
            const choice = offered(id) ? id : offered(loc) ? loc : null;
            const stored = id === "storehouse" && RESOURCES.some((r) => s.storehouse[r] > 0);
            const extras = [
              ...workersAt(loc),
              s.housed.indexOf(id) !== -1 && <span key="h" title="Holds an Occupied token">🚪</span>,
              s.cardPoints[id] > 0 && (
                <span key="p" className="duo-count">
                  {s.cardPoints[id]}
                  <Icon name="coin" label="points" />
                </span>
              ),
              stored && <ResourceList key="s" value={s.storehouse} />,
              under > 0 && <span key="u">{under} beneath</span>,
              canVisit && !choice && <span key="v">🐾 Place worker</span>,
            ].filter((x) => x);
            return (
              <CardView
                key={id}
                id={id}
                selected={(!!choice && ticked.indexOf(choice) !== -1) || placing === loc}
                highlight={!!choice || canVisit}
                onClick={choice ? () => pick(choice) : canVisit ? () => aim(loc) : undefined}
              >
                {extras.length > 0 ? extras : undefined}
              </CardView>
            );
          })}
      </div>
    </>
  );

  const pickButtons = (from: string) =>
    (["sun", "moon"] as Track[]).map((move) => (
      <button
        key={move}
        className="btn btn-small"
        disabled={!canAct || s[move] >= TRACK_END}
        title={s[move] >= TRACK_END ? `The ${move === "sun" ? "Sun" : "Moon"} has reached the end of the path` : undefined}
        onClick={() => send({ type: "pickCard", from, move })}
      >
        {from === "deck" ? "Draw" : "Take"}, moves {move === "sun" ? "☀️" : "🌙"}
      </button>
    ));

  const cardOptions = myChoice ? myChoice.options.filter((o) => o.card && !onBoard.has(o.id)) : [];
  const left = (track: Track) => TRACK_END - s[track];

  const actions = !me ? (
    <p role="status">{s.results ? "The game is over." : `You're watching. ${nameOf(s.pending?.player ?? s.current ?? "")} is playing.`}</p>
  ) : s.results ? (
    <>
      <p role="status">The game is over.</p>
      <button className="btn btn-primary" onClick={() => setShowResults(true)}>
        See results
      </button>
    </>
  ) : myChoice ? (
    <ChoicePanel
      pending={myChoice}
      onBoard={onBoard}
      ticked={ticked}
      onPick={pick}
      busy={busy}
      canCancel={!!s.turn?.canCancel && s.turn.by === me}
      onChoose={(ids) => send({ type: "choose", ids })}
      onCancel={() => send({ type: "cancel" })}
    />
  ) : s.pending ? (
    <p role="status">Waiting for {nameOf(s.pending.player)} to choose</p>
  ) : !myTurn ? (
    <p role="status">Waiting for {nameOf(s.current ?? "")} to play</p>
  ) : trade ? (
    <>
      <p role="status">
        <strong>Trade cards.</strong> Pick cards from your hand: every 2 become 1 resource. It doesn't use your turn.
      </p>
      <button
        className="btn btn-primary"
        disabled={!canAct || trade.length === 0 || trade.length % 2 !== 0}
        onClick={() => send({ type: "tradeCards", cards: trade })}
      >
        Discard {trade.length} for {Math.floor(trade.length / 2)}
      </button>
      <button className="btn" onClick={() => setTrade(null)}>
        Back
      </button>
    </>
  ) : placing ? (
    <>
      <p role="status">
        <strong>{placeName(placing)}.</strong> {helpFor(placing)}
      </p>
      <button className="btn btn-primary" disabled={!canAct} onClick={() => send({ type: "placeWorker", loc: placing })}>
        Place worker, moves ☀️
      </button>
      <button className="btn" onClick={() => setPlacing(null)}>
        Back
      </button>
    </>
  ) : selected ? (
    <>
      <p role="status">
        <strong>{cardData(selected).name}.</strong> {CARD_INDEX[selected]}
        {playable.indexOf(selected) === -1 && (
          <em> You can't play it now: check its cost{s.meadow.indexOf(selected) !== -1 && ", and that it touches the Sun or Moon"}.</em>
        )}
        {special(selected) && <em> You can't pay its cost, but you can play it using {via[selected].join(" or ")}.</em>}
      </p>
      <button
        className="btn btn-primary"
        disabled={!canAct || playable.indexOf(selected) === -1}
        onClick={() => send({ type: "playCard", card: selected })}
      >
        Play, moves 🌙
      </button>
      {s.meadow.indexOf(selected) !== -1 && pickButtons(selected)}
    </>
  ) : (
    <>
      <p role="status">
        <strong>Your turn.</strong> Place a worker, play a card, or draw.
      </p>
      {pickButtons("deck")}
      <button className="btn btn-small" disabled={!canAct || s.players[viewer].hand.length < 2} onClick={() => setTrade([])}>
        Trade 2 cards for 1 resource
      </button>
    </>
  );

  return (
    <div className={`duo is-${SEASONS[s.season].toLowerCase()}`}>
      <section className="duo-board" aria-label="Board">
        <h3 className="duo-caption">
          Events <small>Place a worker on one once you meet what it asks for</small>
        </h3>
        <div className="duo-events">
          {s.events.map((slot, i) => {
            const e = eventData(slot.id);
            return location(
              `event:${i}`,
              slot.claimedBy ? "duo-event is-claimed" : "duo-event",
              <>
                <strong title={e.source === "placeholder" ? "Not checked against the real tile" : undefined}>
                  <span className="duo-card-points" title={`${e.points} points`}>
                    {e.points}
                  </span>{" "}
                  {plain(e.name)}
                </strong>
                {slot.claimedBy ? <span title={`Achieved by ${nameOf(slot.claimedBy)}`}>✓ {nameOf(slot.claimedBy)}</span> : <Requirement event={e} />}
                {!slot.claimedBy && (
                  <span title="What you gain at once for achieving it">
                    Reward <Notation text={EVENT_REWARDS[i]} />
                  </span>
                )}
              </>,
            );
          })}
          <div className="duo-journey" title="Not a location: no worker goes here. Scored at the end of the game, unless tied.">
            <strong>
              <span className="duo-card-points">{JOURNEY_POINTS}</span> Journey
            </strong>
            <span title="Most cards in hand and city combined when the game ends">Most cards at the end</span>
          </div>
        </div>

        <div className="duo-places">
          <div className="duo-group is-river">
            <h3>
              River <small>new tiles each season</small>
            </h3>
            {s.river.map((id, i) =>
              location(
                `river:${i}`,
                "duo-place",
                <span>
                  <Notation text={riverData(id).text} />
                </span>,
              ),
            )}
          </div>
          <div className="duo-group is-farm">
            <h3>
              Farms <small>the same all game</small>
            </h3>
            {FARMS.map((text, i) =>
              location(
                `farm:${i}`,
                "duo-place",
                <span>
                  <Notation text={text} />
                </span>,
              ),
            )}
          </div>
        </div>

        <h3 className="duo-caption">
          Meadow <small>Take any card, or play one that's by the Sun ☀️ or Moon 🌙</small>
        </h3>
        <div className="duo-meadow">
          {meadowRow(0)}
          <div
            className="duo-track"
            role="img"
            aria-label={`Sun at space ${s.sun + 1} of ${TRACK_END + 1}, Moon at space ${s.moon + 1} of ${TRACK_END + 1}`}
          >
            {Array.from({ length: TRACK_END + 1 }, (_, i) => (
              <span
                key={i}
                className={`duo-space ${s.sun === i ? "has-sun" : ""} ${s.moon === i ? "has-moon" : ""}`}
                title={i === TRACK_END ? "End of the path" : undefined}
              >
                {s.sun === i && <span title="Sun: moves when a worker is placed">☀️</span>}
                {s.moon === i && <span title="Moon: moves when a card is played">🌙</span>}
                {s.sun !== i && s.moon !== i && (i === TRACK_END ? "🏁" : "")}
              </span>
            ))}
          </div>
          {meadowRow(1)}
        </div>
        <p className="duo-key">
          <span>
            ☀️ moves when a worker is placed: <b>{left("sun")} left</b>
          </span>
          <span>
            🌙 moves when a card is played: <b>{left("moon")} left</b>
          </span>
          <span>Drawing a card moves either one. At the end of both, the season ends.</span>
        </p>
      </section>

      <aside className="duo-side">
        <header className="duo-season">
          <h2>{SEASONS[s.season]}</h2>
          <span>
            {s.deck.length} in deck, {s.discard.length} discarded
          </span>
          <GameMenu rules={<RulesPanel />} muted={muted} onToggleMute={toggleMute} />
        </header>

        {[viewer, foe].map((p) => {
          const x = s.players[p];
          const free = WORKERS - s.workers.filter((w) => w.player === p).length;
          const animal = p === s.hare ? "🐇" : "🐢";
          const moving = !s.results && (s.pending?.player ?? s.current) === p;
          return (
            <section
              key={p}
              className={`duo-player${moving ? " is-current" : ""}`}
              style={{ ["--duo-pc" as string]: p === s.hare ? HARE : TORTOISE }}
              aria-label={nameOf(p)}
            >
              <header>
              <h3>
                {nameOf(p)}
                {p === me ? " (you)" : ""}
                {moving && <em className="duo-turn">{p === me ? "Your turn" : "Playing now"}</em>}
                {(s.results || !s.hideScores) && (
                  <span title="Everything that would count if the game ended now, including purple bonuses and Events">
                    {scorePlayer(s, p).total} points
                  </span>
                )}
              </h3>
              <div className="duo-supply">
                <span className="duo-free" role="img" aria-label={`${free} of ${WORKERS} workers left this season`} title={`${free} of ${WORKERS} workers left this season`}>
                  {Array.from({ length: WORKERS }, (_, i) => (
                    <i key={i} className={i < free ? "" : "is-out"}>
                      {animal}
                    </i>
                  ))}
                </span>
                <ResourceList value={x.resources} all />
                <span className="duo-count">
                  {x.points}
                  <Icon name="coin" label="point tokens" />
                </span>
                <span className="duo-count" title="Occupied tokens">
                  {x.occupied}🚪
                </span>
                <span className="duo-count">
                  {x.hand.length}
                  <Icon name="card" label="cards in hand" />
                </span>
              </div>
              </header>
              {city(p)}
            </section>
          );
        })}

        <section className="duo-log" aria-label="Game log">
          <h3>
            Log
            {s.log.length > LOG_SHOWN && (
              <button type="button" onClick={() => setAllLog(!allLog)}>
                {allLog ? "Show less" : "Show all"}
              </button>
            )}
          </h3>
          <ol className={allLog ? "is-all" : undefined}>
            {[...s.log]
              .reverse()
              .slice(0, allLog ? undefined : LOG_SHOWN)
              .map((entry, i) => (
                <li key={s.log.length - i}>
                  {entry.by ? (
                    <>
                      <strong>{nameOf(entry.by)}</strong> <Notation text={plain(entry.text)} />
                    </>
                  ) : (
                    <em>
                      <Notation text={plain(entry.text)} />
                    </em>
                  )}
                </li>
              ))}
          </ol>
        </section>
      </aside>

      <section className={`duo-dock${myChoice || myTurn ? " is-turn" : ""}`} aria-label="Your hand and actions">
        <div className="duo-actions">
          {actions}
          {error && <p role="alert">{error}</p>}
        </div>
        {cardOptions.length > 0 ? (
          <div className="duo-hand duo-options">
            {cardOptions.map((o) => (
              <CardView key={o.id} id={o.card!} selected={ticked.indexOf(o.id) !== -1} highlight onClick={() => pick(o.id)} />
            ))}
          </div>
        ) : (
          me && (
            <div className="duo-hand">
              {s.players[me].hand.length === 0 && <p>Your hand is empty.</p>}
              {s.players[me].hand.map((id) => (
                <CardView
                  key={id}
                  id={id}
                  selected={trade ? trade.indexOf(id) !== -1 : selected === id || ticked.indexOf(id) !== -1}
                  highlight={offered(id) || (!trade && playable.indexOf(id) !== -1)}
                  special={!offered(id) && !trade && special(id)}
                  onClick={offered(id) ? () => pick(id) : canAct ? () => toggle(id) : undefined}
                >
                  {!offered(id) && !trade && viaBadge(id)}
                </CardView>
              ))}
            </div>
          )
        )}
      </section>

      <MomentStack moments={moments} />

      {s.results && showResults && (
        <ResultsDialog
          title={
            s.results.winners.length > 1
              ? "It's a tie!"
              : s.results.winners[0] === me
                ? "You win!"
                : `${nameOf(s.results.winners[0])} wins!`
          }
          subtitle="Four seasons, two cities. Purple cards score for what's around them."
          me={me}
          columns={["Cards", "Purple", "Tokens", "Events", "Journey"]}
          rows={s.results.scores.map((r) => ({
            id: r.id,
            name: nameOf(r.id),
            rank: s.results!.winners.includes(r.id) ? 1 : 2,
            color: r.id === s.hare ? HARE : TORTOISE,
            total: r.total,
            cells: [r.cards, r.purple, r.tokens, r.events, r.journey],
          }))}
          onClose={() => setShowResults(false)}
        />
      )}
    </div>
  );
}

interface ChoicePanelProps {
  pending: Pending;
  // Options that can be clicked where they are on the board, so aren't repeated here.
  onBoard: Set<string>;
  ticked: string[];
  onPick: (id: string) => void;
  busy: boolean;
  canCancel: boolean;
  onChoose: (ids: string[]) => void;
  onCancel: () => void;
}

function ChoicePanel({ pending, onBoard, ticked, onPick, busy, canCancel, onChoose, onCancel }: ChoicePanelProps) {
  const { options, min, max } = pending;
  const single = max === 1;
  const buttons = options.filter((o) => !onBoard.has(o.id) && !o.card);
  const elsewhere = options.some((o) => onBoard.has(o.id));

  return (
    <>
      <p role="status">
        <strong>
          <Notation text={pending.prompt} />
        </strong>{" "}
        {elsewhere && "Click a highlighted card or location on the board."}
      </p>
      {buttons.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`btn duo-choice ${ticked.indexOf(o.id) !== -1 ? "is-on" : ""}`}
          aria-pressed={single ? undefined : ticked.indexOf(o.id) !== -1}
          disabled={busy}
          onClick={() => onPick(o.id)}
        >
          <Notation text={o.label} />
        </button>
      ))}
      {!single && (
        <button className="btn btn-primary" disabled={busy || ticked.length < Math.max(min, 1)} onClick={() => onChoose(ticked)}>
          Confirm {ticked.length} of {max}
        </button>
      )}
      {min === 0 && (
        <button className="btn" disabled={busy} onClick={() => onChoose([])}>
          Skip
        </button>
      )}
      {canCancel && (
        <button className="btn" disabled={busy} onClick={onCancel}>
          Undo this action
        </button>
      )}
    </>
  );
}
