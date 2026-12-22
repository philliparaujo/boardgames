import { ReactNode, useEffect, useState } from "react";
import { GameRecord } from "../../types";
import { GameViewProps } from "../types";
import { CardView, Icon, Notation, ResourceList } from "./CardView";
import { CARD_INDEX } from "./cardIndex";
import { cardData, eventData, EVENT_REWARDS, FARMS, JOURNEY_POINTS, riverData } from "./data";
import "./everdellDuo.css";
import { allLocs, other, playableCards, playVia, SEASONS, TRACK_END, WORKERS, workerProblem } from "./rules";
import { RulesPanel } from "./RulesPanel";
import { scorePlayer } from "./scoring";
import { COLORS, DuoAction, DuoState, EventData, EventItem, Loc, Pending, RESOURCES, Track } from "./types";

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
  return (
    <span>
      {(Object.keys(need) as (keyof typeof need)[]).map((k) => (
        <span key={k} className="duo-count">
          {need[k]}
          <ItemIcon item={k} />
        </span>
      ))}
    </span>
  );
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

  // A selection only makes sense for the position it was made in.
  useEffect(() => {
    setSelected(null);
    setTrade(null);
    setTicked([]);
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

  const s = game.state;
  if (game.status === "waiting" || !s) {
    return (
      <section className="panel" style={{ maxWidth: 520 }}>
        <h2>Everdell Duo: Competitive mode</h2>
        <p className="muted">
          Two players, each building their own city. The highest score wins. Who plays the Hare and who plays the Tortoise is picked at random. Events marked * are placeholders.
        </p>
        <ul>
          {game.players.map((p) => (
            <li key={p.id}>{p.name}</li>
          ))}
        </ul>
        {playerId === game.createdBy ? (
          <>
            <p>
              <label>
                <input type="checkbox" checked={hideScores} onChange={(e) => setHideScores(e.target.checked)} /> Hide
                scores until the end of the game
              </label>
            </p>
            <button
              className="btn btn-primary"
              disabled={busy || game.players.length !== 2}
              onClick={() => send({ type: "start", hideScores })}
            >
              {game.players.length === 2 ? "Start game" : "Waiting for a second player"}
            </button>
          </>
        ) : (
          <p className="muted">Waiting for the host to start.</p>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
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

  const location = (loc: Loc, className: string, content: ReactNode) => {
    const choosing = offered(loc);
    const problem = me ? workerProblem(s, me, loc) : "You're not playing";
    const open = choosing || (canAct && !problem);
    return (
      <button
        key={loc}
        type="button"
        className={`duo-loc ${className} ${open ? "is-open" : ""} ${ticked.indexOf(loc) !== -1 ? "is-ticked" : ""}`}
        disabled={!open}
        title={choosing ? "Choose this location" : (problem ?? "Place a worker here")}
        onClick={() => (choosing ? pick(loc) : send({ type: "placeWorker", loc }))}
      >
        {content}
        {workersAt(loc)}
      </button>
    );
  };

  const toggle = (id: string) => {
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
              (touches(s.sun, i) || touches(s.moon, i)) && (
                <>
                  {touches(s.sun, i) && <span title="By the Sun: can be played from the Meadow">☀️</span>}
                  {touches(s.moon, i) && <span title="By the Moon: can be played from the Meadow">🌙</span>}
                </>
              )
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
    <section className="panel duo-panel">
      <h3>
        {p === me ? "Your city" : `${nameOf(p)}'s city`}
      </h3>
      {s.players[p].city.length === 0 && <p className="muted">No cards yet.</p>}
      <div className="duo-cards">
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
              s.housed.indexOf(id) !== -1 && <span key="h">🚪 Occupied</span>,
              s.cardPoints[id] > 0 && (
                <span key="p" className="duo-count">
                  {s.cardPoints[id]}
                  <Icon name="coin" label="points" />
                </span>
              ),
              stored && <ResourceList key="s" value={s.storehouse} />,
              under > 0 && <span key="u">{under} beneath</span>,
              canVisit && <strong key="v">Place worker</strong>,
            ].filter((x) => x);
            return (
              <CardView
                key={id}
                id={id}
                selected={!!choice && ticked.indexOf(choice) !== -1}
                highlight={!!choice || canVisit}
                onClick={choice ? () => pick(choice) : canVisit ? () => send({ type: "placeWorker", loc }) : undefined}
              >
                {extras.length > 0 ? extras : undefined}
              </CardView>
            );
          })}
      </div>
    </section>
  );

  const pickButtons = (from: string) =>
    (["sun", "moon"] as Track[]).map((move) => (
      <button
        key={move}
        className="btn btn-small"
        disabled={!canAct || s[move] >= TRACK_END}
        onClick={() => send({ type: "pickCard", from, move })}
      >
        {from === "deck" ? "Draw" : "Take"}, moves {move === "sun" ? "☀️" : "🌙"}
      </button>
    ));

  const turnLine = s.results
    ? "Game over"
    : s.pending
      ? myChoice
        ? "Your choice"
        : `Waiting for ${nameOf(s.pending.player)} to choose`
      : myTurn
        ? "Your turn"
        : `${nameOf(s.current ?? "")}'s turn`;

  return (
    <div className="duo">
      <div className="duo-main">
        <section className={`panel duo-panel duo-board is-${SEASONS[s.season].toLowerCase()}`}>
          <div className="duo-status">
            <strong>
              {SEASONS[s.season]}
            </strong>
            <span className="duo-turn" role="status">
              {turnLine}
            </span>
            <span className="muted">
              Deck {s.deck.length} · Discard {s.discard.length}
            </span>
          </div>

          <h4 className="duo-section-title">
            Events <small>Place a worker on one once you meet its requirement</small>
          </h4>
          <div className="duo-events">
            {s.events.map((slot, i) => {
              const e = eventData(slot.id);
              return location(
                `event:${i}`,
                slot.claimedBy ? "duo-event is-claimed" : "duo-event",
                <>
                  <strong>
                    <span className="duo-card-points" title={`${e.points} points`}>{e.points}</span> {e.name}
                  </strong>
                  {slot.claimedBy ? <span>Achieved by {nameOf(slot.claimedBy)}</span> : <Requirement event={e} />}
                  <small>
                    Reward: <Notation text={EVENT_REWARDS[i]} />
                  </small>
                </>,
              );
            })}
            <div className="duo-journey" title="Not a location: no worker goes here. Scored at the end of the game, unless tied.">
              <strong>
                🏁 <span className="duo-card-points" title={`${JOURNEY_POINTS} points`}>{JOURNEY_POINTS}</span> Journey
              </strong>
              <span>Most cards in hand + city</span>
              <small>No worker · scored at game end</small>
            </div>
          </div>

          <h4 className="duo-section-title">
            Locations <small>Each holds one worker</small>
          </h4>
          <div className="duo-places">
            <div className="duo-place-group">
              <h5>River <small>New tiles each season</small></h5>
              <div className="duo-place-row is-river">
                {s.river.map((id, i) =>
                  location(
                    `river:${i}`,
                    "duo-river",
                    <span>
                      <Notation text={riverData(id).text} />
                    </span>,
                  ),
                )}
              </div>
            </div>
            <div className="duo-place-group">
              <h5>Farms <small>The same all game</small></h5>
              <div className="duo-place-row is-farm">
                {FARMS.map((text, i) =>
                  location(
                    `farm:${i}`,
                    "duo-farm",
                    <span>
                      <Notation text={text} />
                    </span>,
                  ),
                )}
              </div>
            </div>
          </div>

          <h4 className="duo-section-title">
            Meadow{" "}
            <small>
              You can draw any card from the Meadow, and play any card "by the Sun" ☀️ or "by the Moon" 🌙.
            </small>
          </h4>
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
          <div className="duo-track-legend">
            <span>
              ☀️ <strong>Sun</strong> moves when a worker is placed:{" "}
              {s.sun >= TRACK_END ? "at the end, no more workers this season" : `${TRACK_END - s.sun} moves left`}
            </span>
            <span>
              🌙 <strong>Moon</strong> moves when a card is played:{" "}
              {s.moon >= TRACK_END ? "at the end, no more cards this season" : `${TRACK_END - s.moon} moves left`}
            </span>
            <span className="muted">Move either one when drawing a card from the Meadow.</span>
          </div>

        </section>

        {me && (
          <section className="panel duo-panel">
            <h3>
              Your hand <small className="muted">({s.players[me].hand.length})</small>
            </h3>
            <div className="duo-cards">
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
          </section>
        )}
        {city(viewer)}
        {city(foe)}
      </div>

      <div className="duo-side">
        {error && <p role="alert">{error}</p>}

        {s.results && (
          <section className="panel duo-panel">
            <h3>
              {s.results.winners.length > 1 ? "It's a tie!" : `${nameOf(s.results.winners[0])} wins!`}
            </h3>
            <table className="duo-scores">
              <thead>
                <tr>
                  <th />
                  {s.results.scores.map((r) => (
                    <th key={r.id}>{nameOf(r.id)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["Cards", "cards"],
                    ["Purple cards", "purple"],
                    ["Point tokens", "tokens"],
                    ["Events", "events"],
                    ["Journey", "journey"],
                    ["Total", "total"],
                  ] as const
                ).map(([label, key]) => (
                  <tr key={key}>
                    <th>{label}</th>
                    {s.results!.scores.map((r) => (
                      <td key={r.id}>{r[key]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {myChoice && (
          <section className="panel duo-panel duo-choice">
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
          </section>
        )}

        {myTurn && (
          <section className="panel duo-panel duo-actions">
            <h3>Your turn</h3>
            {trade ? (
              <>
                <p>Choose cards in your hand: 1 resource for every 2 cards. This doesn't use up your turn.</p>
                <div className="duo-buttons">
                  <button
                    className="btn btn-primary btn-small"
                    disabled={!canAct || trade.length === 0 || trade.length % 2 !== 0}
                    onClick={() => send({ type: "tradeCards", cards: trade })}
                  >
                    Discard {trade.length} for {Math.floor(trade.length / 2)}
                  </button>
                  <button className="btn btn-small" onClick={() => setTrade(null)}>
                    Back
                  </button>
                </div>
              </>
            ) : selected ? (
              <>
                <p>
                  <strong>{cardData(selected).name}</strong>: {CARD_INDEX[selected]}
                </p>
                <div className="duo-buttons">
                  <button
                    className="btn btn-primary btn-small"
                    disabled={!canAct || playable.indexOf(selected) === -1}
                    onClick={() => send({ type: "playCard", card: selected })}
                  >
                    Play, moves 🌙
                  </button>
                  {s.meadow.indexOf(selected) !== -1 && pickButtons(selected)}
                </div>
                {playable.indexOf(selected) === -1 && (
                  <p className="muted">You can't play this now: check its cost, and that it touches the Sun or Moon.</p>
                )}
                {special(selected) && (
                  <p className="muted">You can't pay its cost, but you can play it using {via[selected].join(" or ")}.</p>
                )}
              </>
            ) : (
              <>
                <p className="muted">
                  Click a location to place a worker, or a card to play or take it.
                </p>
                <div className="duo-buttons">
                  {pickButtons("deck")}
                  <button
                    className="btn btn-small"
                    disabled={!canAct || s.players[viewer].hand.length < 2}
                    onClick={() => setTrade([])}
                  >
                    Discard 2 for a resource
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {[viewer, foe].map((p) => {
          const x = s.players[p];
          return (
            <section key={p} className={`panel duo-panel ${(s.pending?.player ?? s.current) === p ? "is-current" : ""}`}>
              <h3>
                {p === s.hare ? "🐇" : "🐢"} {nameOf(p)}
                {p === me && " (you)"}{" "}
                <small className="muted" title="Workers not yet placed this season">
                  · {WORKERS - s.workers.filter((w) => w.player === p).length}/{WORKERS} {p === s.hare ? "🐇" : "🐢"} left
                </small>
              </h3>
              <div className="duo-supply">
                <ResourceList value={x.resources} all />
                <span className="duo-count">
                  {x.points}
                  <Icon name="coin" label="point tokens" />
                </span>
                <span className="duo-count" title="Occupied tokens">
                  {x.occupied} 🚪
                </span>
                <span className="duo-count">
                  {x.hand.length}
                  <Icon name="card" label="cards in hand" />
                </span>
              </div>
              {(s.results || !s.hideScores) && (
                <p className="muted" title="Everything that would count if the game ended now, including purple bonuses and Events">
                  Score: <strong>{scorePlayer(s, p).total}</strong>
                </p>
              )}
            </section>
          );
        })}

        <section className="panel duo-panel">
          <h3>Log</h3>
          <ol className="duo-log">
            {[...s.log].reverse().map((entry, i) => (
              <li key={s.log.length - i}>
                {entry.by ? (
                  <>
                    <strong>{nameOf(entry.by)}</strong> <Notation text={entry.text} />
                  </>
                ) : (
                  <em>
                    <Notation text={entry.text} />
                  </em>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section className="panel duo-panel">
          <RulesPanel />
        </section>
      </div>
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
  const here = options.filter((o) => !onBoard.has(o.id));
  const elsewhere = options.length - here.length;

  return (
    <>
      <h3>
        <Notation text={pending.prompt} />
      </h3>
      {elsewhere > 0 && <p className="muted">Click a highlighted card or location on the board.</p>}
      {here.length > 0 && (
        <div className="duo-options">
          {here.map((o) =>
            o.card ? (
              <CardView key={o.id} id={o.card} selected={ticked.indexOf(o.id) !== -1} onClick={() => onPick(o.id)} />
            ) : (
              <button
                key={o.id}
                type="button"
                className={`btn btn-small ${ticked.indexOf(o.id) !== -1 ? "btn-primary" : ""}`}
                aria-pressed={single ? undefined : ticked.indexOf(o.id) !== -1}
                disabled={busy}
                onClick={() => onPick(o.id)}
              >
                <Notation text={o.label} />
              </button>
            ),
          )}
        </div>
      )}
      <div className="duo-buttons">
        {!single && (
          <button
            className="btn btn-primary btn-small"
            disabled={busy || ticked.length < Math.max(min, 1)}
            onClick={() => onChoose(ticked)}
          >
            Confirm {ticked.length} of {max}
          </button>
        )}
        {min === 0 && (
          <button className="btn btn-small" disabled={busy} onClick={() => onChoose([])}>
            Skip
          </button>
        )}
        {canCancel && (
          <button className="btn btn-small" disabled={busy} onClick={onCancel}>
            Undo this action
          </button>
        )}
      </div>
    </>
  );
}
