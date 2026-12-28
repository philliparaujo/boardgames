import { CSSProperties, useEffect, useState } from "react";
import { GameRecord } from "../../types";
import { MomentStack, newEntries, useMoments, useStateChange } from "../../ui/Moments";
import { ResultsDialog, useResults } from "../../ui/Results";
import { GameMenu, Popover } from "../../ui/shell";
import { WaitingRoom } from "../../ui/WaitingRoom";
import { GameViewProps } from "../types";
import { bestHand, cardLabel, CATEGORIES, isRed, suitSymbol } from "./cards";
import { ChipGraph } from "./ChipGraph";
import { Chip, ChipPile } from "./Chips";
import { playerColor, playerInk } from "./colors";
import "./holdem.css";
import {
  BIG_BLIND_OPTIONS,
  CHIP_OPTIONS,
  DEFAULT_BIG_BLIND,
  DEFAULT_CHIPS,
  MIN_PLAYERS,
  potTotal,
  raiseLimits,
  toCall,
} from "./rules";
import { useHoldemSounds } from "./sounds";
import { standings, useFrames } from "./staging";
import { Card, HoldemAction, HoldemState } from "./types";

const STREET_NAMES = {
  preflop: "Pre-flop",
  flop: "Flop",
  turn: "Turn",
  river: "River",
  done: "Hand over",
};

// Round amounts the bet slider snaps to; the step grows so the slider has at most about 100 positions.
const NICE_STEPS = [
  1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000,
];
const MAX_STOPS = 100;

/** The amounts the bet slider can land on: the exact min and max, and round amounts in between. */
export function betStops(
  min: number,
  max: number,
  smallBlind: number,
): number[] {
  const step =
    NICE_STEPS.find(
      (n) => n % smallBlind === 0 && (max - min) / n <= MAX_STOPS,
    ) ?? Math.max(smallBlind, Math.ceil((max - min) / MAX_STOPS));
  const stops = [min];
  for (let v = Math.floor(min / step) * step + step; v < max; v += step)
    stops.push(v);
  if (max > min) stops.push(max);
  return stops;
}

type Move = { label: string; kind: string };

// A short tag for a log line, shown on the seat until the street ends.
function moveOf(text: string): Move | null {
  if (text.includes("all-in")) return { label: "All-in", kind: "allin" };
  if (text.startsWith("posts the small"))
    return { label: "Small blind", kind: "blind" };
  if (text.startsWith("posts the big"))
    return { label: "Big blind", kind: "blind" };
  if (text.startsWith("folds")) return { label: "Fold", kind: "fold" };
  if (text.startsWith("checks")) return { label: "Check", kind: "check" };
  if (text.startsWith("calls")) return { label: "Call", kind: "check" };
  if (text.startsWith("bets")) return { label: "Bet", kind: "bet" };
  if (text.startsWith("raises")) return { label: "Raise", kind: "bet" };
  return null;
}

export function PlayingCard({
  card,
  hidden,
  mark = "",
}: {
  card?: Card;
  hidden?: boolean;
  mark?: string; // extra class, e.g. for cards in the winning hand
}) {
  if (hidden || !card) {
    return (
      <span className="holdem-card holdem-card-back" role="img" aria-label="Face-down card" />
    );
  }
  const rank = card[0] === "T" ? "10" : card[0];
  return (
    <span
      className={`holdem-card${isRed(card) ? " holdem-red" : ""} ${mark}`}
      role="img"
      aria-label={cardLabel(card)}
    >
      <span className="holdem-card-corner" aria-hidden>
        <span className="holdem-card-rank">{rank}</span>
        <span className="holdem-card-suit">{suitSymbol(card)}</span>
      </span>
      <span className="holdem-card-pip" aria-hidden>
        {suitSymbol(card)}
      </span>
    </span>
  );
}

export function HoldemView({
  game: rawGame,
  playerId,
  onAction,
}: GameViewProps) {
  // The registry stores every game's state as unknown; this game's reducer owns the shape.
  const game = rawGame as GameRecord<HoldemState>;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [raiseTo, setRaiseTo] = useState<number | null>(null);
  const [chipsOption, setChipsOption] = useState(DEFAULT_CHIPS);
  const [blindOption, setBlindOption] = useState(DEFAULT_BIG_BLIND);
  const [foldAsked, setFoldAsked] = useState(false);
  // What's on the table right now: the real state, or a frame of a hand being played back.
  const { frame, skip } = useFrames(game.state);
  const { muted, toggleMute } = useHoldemSounds(frame?.state ?? game.state, playerId);
  const { moments, push } = useMoments();
  const [showResults, setShowResults] = useResults(!!frame?.state.winner, 2500);

  // A raise amount only makes sense for the position it was typed in.
  useEffect(() => {
    setRaiseTo(null);
    setFoldAsked(false);
  }, [game.version]);

  useStateChange(frame?.state, (prev, next) => {
    const news = newEntries(prev.log, next.log)
      .filter((l) => l.by && l.by !== playerId && !/^(posts|takes|is out)/.test(l.text))
      .map((l) => ({
        text: `${nameOf(l.by!)} ${l.text}`,
        color: playerColor(next.order.indexOf(l.by!)),
      }));
    push(
      ...news,
      ...(next.current === playerId && prev.current !== playerId ? [{ text: "Your turn", tone: "turn" as const }] : []),
    );
  });

  async function send(action: HoldemAction) {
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

  const nameOf = (id: string) =>
    game.players.find((p) => p.id === id)?.name ?? id;
  const s = frame?.state ?? game.state;

  if (game.status === "waiting" || !s) {
    const blinds = BIG_BLIND_OPTIONS.filter((bb) => bb * 10 <= chipsOption);
    return (
      <WaitingRoom
        game={game}
        playerId={playerId}
        title="Texas Hold'em"
        about="No-limit poker. Everyone starts with the same chips, and the last player with chips wins."
        minPlayers={MIN_PLAYERS}
        rules={<HoldemRules />}
        busy={busy}
        error={error}
        onStart={() => send({ type: "start", startingChips: chipsOption, bigBlind: blindOption })}
        options={
          <div className="holdem-options">
            <label>
              Starting chips
              <select
                className="field"
                value={chipsOption}
                onChange={(e) => {
                  const chips = Number(e.target.value);
                  setChipsOption(chips);
                  if (blindOption * 10 > chips) setBlindOption(BIG_BLIND_OPTIONS[0]);
                }}
              >
                {CHIP_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Blinds
              <select className="field" value={blindOption} onChange={(e) => setBlindOption(Number(e.target.value))}>
                {blinds.map((bb) => (
                  <option key={bb} value={bb}>
                    {bb / 2}/{bb}
                  </option>
                ))}
              </select>
            </label>
          </div>
        }
      />
    );
  }

  const me = s.seats[playerId] ? playerId : null; // null for spectators
  const mySeat = me ? s.seats[me] : null;
  const myTurn = !!me && s.current === me;
  // While a finished hand is still being played back, the buttons wait for the real table.
  const live = !!game.state && game.state.hand === s.hand && game.state.current === s.current;
  const canAct = myTurn && live && !busy;
  const result = s.result;
  const pot = potTotal(s);
  const owed = me ? toCall(s, me) : 0;
  const limits = me && myTurn ? raiseLimits(s, me) : null;
  const betVerb = s.currentBet === 0 ? "Bet" : "Raise to";
  const names = (text: string) =>
    text.replace(/\{([^}]+)\}/g, (_, id: string) => nameOf(id));
  const winners = new Set(result ? Object.keys(result.won) : []);

  // Seats go around the table with you at the bottom; each seat's chips sit on the felt in
  // front of it, toward the board. Distances mix % of the table with pixels, so on a small
  // table the seats stay inside its edges and the chips stay clear of the seat.
  const start = me ? s.order.indexOf(me) : 0;
  const direction = (i: number) => {
    const k = (i - start + s.order.length) % s.order.length;
    const angle = Math.PI / 2 + (2 * Math.PI * k) / s.order.length;
    return { cos: Math.cos(angle).toFixed(4), sin: Math.sin(angle).toFixed(4) };
  };
  const seatX = (cos: string) =>
    `50% + ${cos} * min(43%, 50% - var(--seat-w) / 2 - 4px)`;
  const seatY = (sin: string) => `50% + ${sin} * min(39%, 50% - 64 * var(--u))`;
  const seatStyle = (i: number): CSSProperties => {
    const { cos, sin } = direction(i);
    return { left: `calc(${seatX(cos)})`, top: `calc(${seatY(sin)})` };
  };
  const chipsStyle = (i: number): CSSProperties => {
    const { cos, sin } = direction(i);
    return {
      left: `calc(${seatX(cos)} - ${cos} * (var(--seat-w) / 2 + 34 * var(--u)))`,
      top: `calc(${seatY(sin)} - ${sin} * 86 * var(--u))`,
    };
  };

  // What each player did this street, from the log lines since the dealer last spoke.
  const moves: Record<string, Move> = {};
  if (s.street !== "done") {
    for (let i = s.log.length - 1; i >= 0 && s.log[i].by; i--) {
      const { by, text } = s.log[i];
      const move = moveOf(text);
      if (by && move && !moves[by]) moves[by] = move;
    }
  }
  // Chips in front of a seat: this street's bet, or what they won once the hand is over.
  const inFront = (id: string) =>
    result ? (result.won[id] ?? 0) : s.seats[id].bet;
  // The middle holds the chips from earlier streets; once paid out, it's empty.
  const middle = result
    ? 0
    : pot - s.order.reduce((n, id) => n + s.seats[id].bet, 0);

  const amount = raiseTo ?? limits?.min ?? 0;
  const stops = limits ? betStops(limits.min, limits.max, s.smallBlind) : [];
  const stopAt = stops.findIndex((v) => v >= amount);
  const clamp = (n: number) =>
    limits ? Math.max(limits.min, Math.min(limits.max, Math.round(n))) : n;
  // A pot-sized raise: call, then raise by the whole pot including the call.
  const potRaise = (fraction: number) =>
    clamp(s.currentBet + fraction * (pot + owed));
  const myHand =
    mySeat && mySeat.hole.length > 0 && !mySeat.folded
      ? bestHand([...mySeat.hole, ...s.board]).name
      : null;

  // At a showdown, the five cards that won it stand out and the rest dim.
  const winning = new Set<Card>();
  if (result && !result.byFold)
    for (const id of Object.keys(result.won))
      if (result.shown[id]) bestHand([...result.shown[id].cards, ...s.board]).cards.forEach((c) => winning.add(c));
  const markOf = (c: Card) => (winning.size ? (winning.has(c) ? "holdem-card-best" : "holdem-card-dim") : "");

  const won = result ? Object.keys(result.won) : [];
  const status = s.winner
    ? `${nameOf(s.winner)} wins the game!`
    : result
      ? won.length === 1
        ? `${won[0] === me ? "You win" : `${nameOf(won[0])} wins`} ${result.won[won[0]]}${result.byFold ? "" : ` with ${lower(result.shown[won[0]].hand)}`}`
        : `${won.map(nameOf).join(" and ")} ${result.pots.length === 1 ? "split the pot" : "win"}`
      : myTurn
        ? "Your turn"
        : s.current
          ? `${nameOf(s.current)} to act`
          : "Showdown";

  const chart = (
    <ChipGraph history={s.history ?? []} order={s.order} nameOf={nameOf} me={me} startingChips={s.startingChips} />
  );

  const logLine = (entry: HoldemState["log"][number], i: number) => (
    <li key={i} className={entry.by ? "" : "holdem-log-dealer"}>
      {entry.by && <strong>{nameOf(entry.by)} </strong>}
      {names(entry.text)}
    </li>
  );

  return (
    <div className="holdem">
      <section className="holdem-table" aria-label="Poker table">
        <div className="holdem-corner">
          <Popover label="Game log" buttonClass="btn btn-small" button="Log">
            {() => (
              <section className="holdem-log" aria-label="Game log">
                <h2>Log</h2>
                <ol reversed>{[...s.log].reverse().map(logLine)}</ol>
              </section>
            )}
          </Popover>
          <Popover label="Chips over time" buttonClass="btn btn-small" button={<>Chips<span className="holdem-wide"> over time</span></>}>
            {() => (
              <section className="holdem-chart" aria-label="Chips over time">
                <h2>Chips over time</h2>
                {chart}
              </section>
            )}
          </Popover>
          <GameMenu rules={<HoldemRules />} muted={muted} onToggleMute={toggleMute} />
        </div>
        <ul className="holdem-recent" aria-label="Latest moves">
          {s.log.slice(-3).map(logLine)}
        </ul>
        <div className="holdem-info">
          <strong>{STREET_NAMES[s.street]}</strong>
          <span>
            Hand {s.hand}, blinds {s.smallBlind}/{s.bigBlind}
          </span>
        </div>
        <div className="holdem-stage">
          <div className="holdem-rail">
            <div className="holdem-felt">
              <div className="holdem-pot">
                {middle > 0 && (
                  <ChipPile
                    key={`pot:${s.hand}:${s.street}`}
                    amount={middle}
                    label={false}
                  />
                )}
                {!result && <span className="holdem-pot-total">Pot {pot}</span>}
              </div>
              <div className="holdem-board" aria-label="Board">
                {[0, 1, 2, 3, 4].map((i) =>
                  s.board[i] ? (
                    <PlayingCard key={i} card={s.board[i]} mark={`holdem-card-dealt ${markOf(s.board[i])}`} />
                  ) : (
                    <span key={i} className="holdem-card holdem-card-empty" />
                  ),
                )}
              </div>
              <div
                className={`holdem-status${myTurn ? " holdem-status-you" : ""}${result ? " holdem-status-won" : ""}`}
                role="status"
              >
                {status}
              </div>
            </div>
          </div>
          {s.order.map((id, i) => {
            const seat = s.seats[id];
            const out = seat.hole.length === 0;
            const shown = result?.shown[id];
            const turned = shown?.cards ?? frame?.faceUp[id]; // face up for everyone
            // Your own cards are in the bar below the table until hands are shown.
            const showCards = !out && (id === me ? !!turned : !seat.folded);
            const move: Move | null = out
              ? null
              : seat.folded
                ? { label: "Folded", kind: "fold" }
                : seat.allIn
                  ? { label: "All-in", kind: "allin" }
                  : (moves[id] ?? null);
            const classes = [
              "holdem-seat",
              s.current === id ? "holdem-seat-turn" : "",
              seat.folded ? "holdem-seat-folded" : "",
              out ? "holdem-seat-out" : "",
              winners.has(id) ? "holdem-seat-won" : "",
              id === me ? "holdem-seat-me" : "",
              turned ? "holdem-seat-shown" : "",
            ];
            return (
              <div key={id} className={classes.join(" ")} style={seatStyle(i)}>
                {showCards && (
                  <div className="holdem-seat-cards">
                    {seat.hole.map((c, k) => (
                      <PlayingCard key={k} card={c} hidden={!turned} mark={markOf(c)} />
                    ))}
                  </div>
                )}
                <div className="holdem-seat-plate">
                  <span
                    className="holdem-avatar"
                    style={{ background: playerColor(i), color: playerInk(i) }}
                    aria-hidden
                  >
                    {nameOf(id).charAt(0).toUpperCase()}
                  </span>
                  <span className="holdem-seat-info">
                    <span className="holdem-seat-name">
                      {nameOf(id)}
                      {id === me && " (you)"}
                      {s.dealer === id && (
                        <span
                          className="holdem-dealer-badge"
                          title="Dealer button"
                        >
                          D
                        </span>
                      )}
                    </span>
                    <span
                      className="holdem-seat-chips"
                      title={`${seat.chips} chips`}
                    >
                      {seat.chips === 0 && (out || s.street === "done") ? (
                        "Out"
                      ) : (
                        <>
                          <Chip /> {seat.chips}
                        </>
                      )}
                    </span>
                  </span>
                </div>
                {shown ? (
                  // Just the kind of hand; the cards beside it say the rest.
                  <div className="holdem-seat-hand">{shown.hand.split(",")[0]}</div>
                ) : (
                  move && (
                    <div className={`holdem-seat-tag holdem-tag-${move.kind}`}>
                      {move.label}
                    </div>
                  )
                )}
                {/* On phones there's no felt around the seats, so the chips in front are written here. */}
                {inFront(id) > 0 && (
                  <div
                    className={
                      result
                        ? "holdem-seat-front holdem-seat-win"
                        : "holdem-seat-front"
                    }
                  >
                    {result ? `+${inFront(id)}` : `Bet ${inFront(id)}`}
                  </div>
                )}
              </div>
            );
          })}
          {s.order.map((id, i) =>
            inFront(id) > 0 ? (
              <ChipPile
                key={`${id}:${s.hand}:${s.street}`}
                amount={inFront(id)}
                prefix={result ? "+" : ""}
                className={`holdem-table-chips${result ? " holdem-table-chips-won" : ""}`}
                style={chipsStyle(i)}
              />
            ) : null,
          )}
        </div>
      </section>

      <section className={`holdem-dock${myTurn ? " is-turn" : ""}`} aria-label="Your hand and actions">
        {mySeat && mySeat.hole.length > 0 && (
          <div className={`holdem-mine${mySeat.folded ? " is-folded" : ""}`}>
            <span className="holdem-mine-cards">
              {mySeat.hole.map((c) => (
                <PlayingCard key={c} card={c} />
              ))}
            </span>
            <span>
              <span className="sr-only">Your hand:</span>
              <strong>{mySeat.folded ? "Folded" : myHand}</strong>
            </span>
          </div>
        )}

        {result ? (
          <div className="holdem-over">
            <div>
              <h2>{s.winner ? `${nameOf(s.winner)} wins the game!` : "Hand over"}</h2>
              <ul className="holdem-results">
                {result.pots.map((p, i) => (
                  <li key={i}>
                    {p.winners.map(nameOf).join(" and ")} {p.winners.length > 1 ? "split" : "won"}{" "}
                    {result.pots.length === 1 ? "the pot" : i === 0 ? "the main pot" : `side pot ${i}`} ({p.amount})
                    {p.hand ? ` with ${lower(p.hand)}` : ""}
                  </li>
                ))}
              </ul>
            </div>
            {s.winner ? (
              <button className="btn btn-primary btn-large" onClick={() => setShowResults(true)}>
                See results
              </button>
            ) : (
              me && (
                <button
                  className="btn btn-primary btn-large"
                  disabled={busy}
                  onClick={() => {
                    skip();
                    // Someone else may have dealt already while you were looking at the result.
                    if (game.state?.result) send({ type: "nextHand" });
                  }}
                >
                  Deal next hand
                </button>
              )
            )}
          </div>
        ) : myTurn ? (
          <div className="holdem-actions">
            <div className="holdem-buttons">
              <button
                className="btn btn-large holdem-fold"
                disabled={!canAct}
                title={owed === 0 ? "Checking is free" : undefined}
                onClick={() => (owed === 0 && !foldAsked ? setFoldAsked(true) : send({ type: "fold" }))}
              >
                {foldAsked ? "Fold anyway?" : "Fold"}
              </button>
              {owed === 0 ? (
                <button className="btn btn-large btn-primary" disabled={!canAct} onClick={() => send({ type: "check" })}>
                  Check
                </button>
              ) : (
                <button className="btn btn-large btn-primary" disabled={!canAct} onClick={() => send({ type: "call" })}>
                  Call {Math.min(owed, mySeat!.chips)}
                  {owed >= mySeat!.chips ? " (all-in)" : ""}
                </button>
              )}
            </div>
            {limits && (
              <form
                className="holdem-raise"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (canAct && amount >= limits.min && amount <= limits.max)
                    send(amount === limits.max ? { type: "allIn" } : { type: "raise", to: amount });
                }}
              >
                <div className="holdem-presets">
                  {(
                    [
                      ["Min", limits.min],
                      ["½ pot", potRaise(0.5)],
                      ["Pot", potRaise(1)],
                      ["All-in", limits.max],
                    ] as const
                  ).map(([label, to]) => (
                    <button
                      key={label}
                      type="button"
                      className="btn btn-small"
                      disabled={!canAct}
                      aria-pressed={amount === to}
                      onClick={() => setRaiseTo(to)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  className="field"
                  aria-label={`${betVerb} amount`}
                  title={`From ${limits.min} to ${limits.max}`}
                  min={limits.min}
                  max={limits.max}
                  value={amount}
                  onChange={(e) => setRaiseTo(Number(e.target.value))}
                />
                <button
                  className="btn btn-large holdem-raise-go"
                  disabled={!canAct || amount < limits.min || amount > limits.max}
                >
                  {amount === limits.max ? `All-in ${amount}` : `${betVerb} ${amount}`}
                </button>
                {stops.length > 1 && (
                  <input
                    type="range"
                    aria-label={`${betVerb} amount`}
                    aria-valuetext={String(amount)}
                    min={0}
                    max={stops.length - 1}
                    step={1}
                    value={stopAt < 0 ? stops.length - 1 : stopAt}
                    onChange={(e) => setRaiseTo(stops[Number(e.target.value)])}
                  />
                )}
              </form>
            )}
          </div>
        ) : (
          <p className="holdem-wait">
            {s.current ? (
              <>
                Waiting for <strong>{nameOf(s.current)}</strong>
              </>
            ) : (
              "All bets are in"
            )}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
      </section>

      <MomentStack moments={moments} />

      {s.winner && showResults && (
        <ResultsDialog
          title={s.winner === me ? "You win!" : `${nameOf(s.winner)} wins!`}
          subtitle={`Every chip on the table, after ${s.hand} hands.`}
          me={me}
          columns={["Went out"]}
          totalLabel="Chips"
          rows={standings(s).map((r) => ({
            id: r.id,
            name: nameOf(r.id),
            rank: r.rank,
            color: playerColor(s.order.indexOf(r.id)),
            total: r.chips,
            cells: [r.outIn === null ? "" : `Hand ${r.outIn}`],
          }))}
          onClose={() => setShowResults(false)}
        >
          {chart}
        </ResultsDialog>
      )}
    </div>
  );
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export function HoldemRules() {
  return (
    <div className="holdem-rules">
      <h2>Texas Hold'em rules</h2>
      <ul>
        <li>
          Each hand, everyone gets 2 private cards. Five shared cards are dealt
          face up in the middle: 3 on the flop, then 1 on the turn and 1 on the
          river.
        </li>
        <li>
          The two players left of the button post the small and big blinds
          before the cards are dealt. With two players, the button posts the
          small blind. The button moves one seat left each hand.
        </li>
        <li>
          There's a round of betting before the flop and after each new card.
          Before the flop, the player left of the big blind starts; after it,
          the first player left of the button. On your turn, fold, check (if
          there's nothing to call), call, or bet/raise.
        </li>
        <li>
          No limit: you can bet any amount up to all your chips. A raise must be
          at least as big as the last bet or raise in that round, unless you're
          going all-in. An all-in that's too small to be a full raise doesn't
          let players who already acted raise again.
        </li>
        <li>
          If everyone else folds, the last player wins the pot. Otherwise, the
          remaining players show their cards and the best five-card hand from
          their 2 cards and the 5 on the board wins. Equal hands split the pot.
        </li>
        <li>
          An all-in player can only win as much from each other player as they
          put in themselves. The rest goes into a side pot for the players who
          bet more.
        </li>
        <li>
          Players with no chips left are out. The last player with chips wins.
        </li>
      </ul>
      <p>Hands, best first:</p>
      <ol className="holdem-ranking">
        {[...CATEGORIES].reverse().map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
    </div>
  );
}
