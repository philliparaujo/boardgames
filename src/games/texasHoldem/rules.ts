import { GameDoc } from "../../types";
import { bestHand, cardsLabel, compareScores, Evaluated, newDeck } from "./cards";
import { HoldemAction, HoldemState, PotResult, SeatState } from "./types";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const CHIP_OPTIONS = [500, 1000, 2000, 5000];
export const BIG_BLIND_OPTIONS = [10, 20, 50, 100];
export const DEFAULT_CHIPS = 1000;
export const DEFAULT_BIG_BLIND = 20;
const LOG_LIMIT = 60;

// Applies one action. Throws an Error for invalid actions; the caller discards the result.
export function reduce(game: GameDoc<HoldemState>, action: unknown, playerId: string): GameDoc<HoldemState> {
  const act = parseAction(action);
  if (act.type === "start") return start(game, playerId, act.startingChips, act.bigBlind);

  if (game.status === "finished") throw new Error("The game is over");
  if (game.status !== "started" || !game.state) throw new Error("The game hasn't started");
  const s: HoldemState = JSON.parse(JSON.stringify(game.state));
  if (!s.seats[playerId]) throw new Error("You aren't playing in this game");

  if (act.type === "nextHand") {
    if (s.street !== "done") throw new Error("The hand is still being played");
    startHand(s, false);
  } else {
    if (s.current !== playerId) throw new Error("It's not your turn");
    act_(s, playerId, act);
    s.seats[playerId].actedAt = s.currentBet;
    progress(s, playerId);
  }

  return { ...game, status: s.winner ? "finished" : "started", state: s };
}

// Checks the shape of an incoming action and returns it typed. Throws a clear error otherwise.
export function parseAction(action: unknown): HoldemAction {
  if (typeof action !== "object" || action === null) throw new Error("Malformed action");
  const a = action as Record<string, unknown>;
  const optionalInt = (field: string): number | undefined => {
    if (a[field] === undefined) return undefined;
    if (!Number.isInteger(a[field])) throw new Error(`Action "${String(a.type)}" needs "${field}" as a whole number`);
    return a[field] as number;
  };
  switch (a.type) {
    case "start":
      return { type: "start", startingChips: optionalInt("startingChips"), bigBlind: optionalInt("bigBlind") };
    case "fold":
    case "check":
    case "call":
    case "allIn":
    case "nextHand":
      return { type: a.type };
    case "raise": {
      const to = optionalInt("to");
      if (to === undefined) throw new Error('Action "raise" needs "to" as a whole number');
      return { type: "raise", to };
    }
    default:
      throw new Error(`Unknown action type: ${String(a.type)}`);
  }
}

function start(
  game: GameDoc<HoldemState>,
  playerId: string,
  chips = DEFAULT_CHIPS,
  bigBlind = DEFAULT_BIG_BLIND,
): GameDoc<HoldemState> {
  if (game.status !== "waiting") throw new Error("The game has already started");
  if (playerId !== game.createdBy) throw new Error("Only the host can start the game");
  if (game.players.length < MIN_PLAYERS) throw new Error(`Need at least ${MIN_PLAYERS} players to start`);
  if (game.players.length > MAX_PLAYERS) throw new Error(`At most ${MAX_PLAYERS} players can play`);
  if (bigBlind < 2 || bigBlind % 2 !== 0) throw new Error("The big blind must be an even number of chips");
  if (chips < bigBlind * 10) throw new Error("Players need at least 10 big blinds to start");

  const order = game.players.map((p) => p.id);
  const seats: Record<string, SeatState> = {};
  for (const id of order) {
    seats[id] = { chips, hole: [], folded: false, allIn: false, bet: 0, committed: 0, actedAt: null };
  }
  const s: HoldemState = {
    order,
    seats,
    smallBlind: bigBlind / 2,
    bigBlind,
    startingChips: chips,
    hand: 0,
    dealer: order[Math.floor(Math.random() * order.length)],
    smallBlindSeat: null,
    bigBlindSeat: order[0],
    deck: [],
    board: [],
    street: "done",
    current: null,
    currentBet: 0,
    minRaise: bigBlind,
    result: null,
    winner: null,
    log: [],
    history: [{ hand: 0, chips: Object.fromEntries(order.map((id) => [id, chips])) }],
  };
  addLog(s, null, `Game started: ${chips} chips each, blinds ${s.smallBlind}/${bigBlind}.`);
  startHand(s, true);
  return { ...game, status: "started", state: s };
}

// --- Seats -----------------------------------------------------------------------

const hasChips = (s: HoldemState, id: string) => s.seats[id].chips > 0;
// Still in the hand and able to bet.
export const canAct = (s: HoldemState, id: string) => !s.seats[id].folded && !s.seats[id].allIn;
const inHand = (s: HoldemState) => s.order.filter((id) => !s.seats[id].folded);

// The next player clockwise after `from` (ending with `from` itself) who matches `pred`.
function nextSeat(s: HoldemState, from: string, pred: (id: string) => boolean): string | null {
  const i = s.order.indexOf(from);
  for (let k = 1; k <= s.order.length; k++) {
    const id = s.order[(i + k) % s.order.length];
    if (pred(id)) return id;
  }
  return null;
}

const othersCanAct = (s: HoldemState, id: string) => s.order.some((o) => o !== id && canAct(s, o));

// What the player's street bet must reach to stay in. Normally the current bet, but when
// everyone else is all-in it's capped at the most anyone else has bet (a short big blind
// heads-up, say), as there's no one left to call anything more.
function callTarget(s: HoldemState, id: string): number {
  if (othersCanAct(s, id)) return s.currentBet;
  const others = s.order.filter((o) => o !== id && !s.seats[o].folded).map((o) => s.seats[o].bet);
  return Math.min(s.currentBet, Math.max(0, ...others));
}

// Chips the player must add to call (before capping at their stack).
export function toCall(s: HoldemState, id: string): number {
  return Math.max(0, callTarget(s, id) - s.seats[id].bet);
}

function needsToAct(s: HoldemState, id: string): boolean {
  if (!canAct(s, id)) return false;
  const seat = s.seats[id];
  if (seat.bet < callTarget(s, id)) return true;
  // Everyone gets to act once per street, unless no one else is left to bet against.
  return seat.actedAt === null && othersCanAct(s, id);
}

// The range a player may raise to (their total street bet), or null if they can't raise:
// they can't cover more than a call, no one else can call a raise, or the betting hasn't
// been reopened to them since they acted (only an all-in for less than a full raise came).
// An all-in below the minimum is allowed, so `min` is capped at `max`.
export function raiseLimits(s: HoldemState, id: string): { min: number; max: number } | null {
  const seat = s.seats[id];
  const max = seat.bet + seat.chips;
  if (max <= s.currentBet || !othersCanAct(s, id)) return null;
  const reopened = seat.actedAt === null || s.currentBet - seat.actedAt >= s.minRaise;
  if (!reopened) return null;
  return { min: Math.min(s.currentBet + s.minRaise, max), max };
}

function put(seat: SeatState, amount: number) {
  seat.chips -= amount;
  seat.bet += amount;
  seat.committed += amount;
  if (seat.chips === 0) seat.allIn = true;
}

// Chips in the middle: everything bet this hand.
export function potTotal(s: HoldemState): number {
  return s.order.reduce((n, id) => n + s.seats[id].committed, 0);
}

// --- Hands and streets -----------------------------------------------------------

// Deals a new hand. On the first hand the button stays where start() put it.
export function startHand(s: HoldemState, first: boolean) {
  s.hand += 1;
  s.board = [];
  s.result = null;
  s.deck = newDeck();
  for (const id of s.order) {
    const seat = s.seats[id];
    Object.assign(seat, { hole: [], bet: 0, committed: 0, actedAt: null, allIn: false, folded: seat.chips === 0 });
  }
  const active = s.order.filter((id) => hasChips(s, id));
  if (!first || !hasChips(s, s.dealer)) s.dealer = nextSeat(s, s.dealer, (id) => hasChips(s, id))!;
  // Heads-up, the button posts the small blind.
  const sb = active.length === 2 ? s.dealer : nextSeat(s, s.dealer, (id) => hasChips(s, id))!;
  const bb = nextSeat(s, sb, (id) => hasChips(s, id))!;
  s.smallBlindSeat = sb;
  s.bigBlindSeat = bb;

  for (let round = 0; round < 2; round++) {
    let id = s.dealer;
    for (let k = 0; k < active.length; k++) {
      id = nextSeat(s, id, (o) => hasChips(s, o))!;
      s.seats[id].hole.push(s.deck.shift()!);
    }
  }

  s.street = "preflop";
  addLog(s, null, `Hand ${s.hand}. {${s.dealer}} has the button.`);
  post(s, sb, s.smallBlind, "small blind");
  post(s, bb, s.bigBlind, "big blind");
  // Callers must match the full big blind even if the big blind is short.
  s.currentBet = s.bigBlind;
  s.minRaise = s.bigBlind;
  progress(s, bb);
}

function post(s: HoldemState, id: string, amount: number, what: string) {
  const seat = s.seats[id];
  const paid = Math.min(amount, seat.chips);
  put(seat, paid);
  addLog(s, id, `posts the ${what} (${paid})${seat.allIn ? " and is all-in" : ""}`);
}

// After `after` acted (or the blinds went in): passes the turn on, deals the next street
// when betting is done, and ends the hand when one player is left or the river is done.
function progress(s: HoldemState, after: string) {
  for (;;) {
    if (inHand(s).length === 1) return endHand(s);
    const next = nextSeat(s, after, (id) => needsToAct(s, id));
    if (next) {
      s.current = next;
      return;
    }
    if (s.street === "river") return endHand(s);
    nextStreet(s);
    after = s.dealer; // after the flop, the first player left of the button starts
  }
}

function nextStreet(s: HoldemState) {
  for (const id of s.order) {
    s.seats[id].bet = 0;
    s.seats[id].actedAt = null;
  }
  s.currentBet = 0;
  s.minRaise = s.bigBlind;
  s.deck.shift(); // burn a card
  const count = s.street === "preflop" ? 3 : 1;
  const dealt = s.deck.splice(0, count);
  s.board.push(...dealt);
  s.street = s.street === "preflop" ? "flop" : s.street === "flop" ? "turn" : "river";
  const name = s.street === "flop" ? "Flop" : s.street === "turn" ? "Turn" : "River";
  addLog(s, null, `${name}: ${cardsLabel(s.street === "flop" ? dealt : s.board)}`);
}

// --- Actions ---------------------------------------------------------------------

function act_(s: HoldemState, id: string, act: HoldemAction) {
  const seat = s.seats[id];
  const owed = toCall(s, id);
  switch (act.type) {
    case "fold":
      seat.folded = true;
      addLog(s, id, "folds");
      return;
    case "check":
      if (owed > 0) throw new Error(`You can't check: it's ${owed} to call`);
      addLog(s, id, "checks");
      return;
    case "call":
      if (owed === 0) throw new Error("There's nothing to call: check instead");
      return call(s, id, owed);
    case "allIn": {
      const total = seat.bet + seat.chips;
      if (raiseLimits(s, id) && total > s.currentBet) return raise(s, id, total);
      if (owed === 0) throw new Error("You can't go all-in now: no one is left to call a raise");
      return call(s, id, owed);
    }
    case "raise":
      return raise(s, id, act.to);
  }
}

function call(s: HoldemState, id: string, owed: number) {
  const seat = s.seats[id];
  const paid = Math.min(owed, seat.chips);
  put(seat, paid);
  addLog(s, id, `calls ${paid}${seat.allIn ? " and is all-in" : ""}`);
}

function raise(s: HoldemState, id: string, to: number) {
  const seat = s.seats[id];
  const limits = raiseLimits(s, id);
  const verb = s.currentBet === 0 ? "bet" : "raise";
  if (!limits) throw new Error(`You can't ${verb} now`);
  if (to > limits.max) throw new Error(`You only have ${limits.max} chips to ${verb} with`);
  if (to < limits.min) throw new Error(`The smallest ${verb} is to ${limits.min}`);

  const increment = to - s.currentBet;
  // Only a full raise sets the new minimum; a short all-in leaves it as it was.
  if (increment >= s.minRaise) s.minRaise = increment;
  s.currentBet = to;
  put(seat, to - seat.bet);
  addLog(s, id, `${verb === "bet" ? "bets" : "raises to"} ${to}${seat.allIn ? " and is all-in" : ""}`);
}

// --- Paying out ------------------------------------------------------------------

export interface Pot {
  amount: number;
  eligible: string[]; // players still in the hand who can win it
}

// Splits everything bet this hand into the main pot and side pots. Chips only one player
// put in (a bet no one called) aren't a pot: they're returned to that player.
export function buildPots(s: HoldemState): { pots: Pot[]; returned: Record<string, number> } {
  const levels = Array.from(new Set(s.order.map((id) => s.seats[id].committed).filter((n) => n > 0))).sort(
    (a, b) => a - b,
  );
  const pots: Pot[] = [];
  const returned: Record<string, number> = {};
  let prev = 0;
  for (const level of levels) {
    const contributors = s.order.filter((id) => s.seats[id].committed >= level);
    const floor = prev;
    const amount = s.order.reduce(
      (n, id) => n + Math.max(0, Math.min(s.seats[id].committed, level) - floor),
      0,
    );
    prev = level;
    if (contributors.length === 1) {
      returned[contributors[0]] = (returned[contributors[0]] ?? 0) + amount;
      continue;
    }
    const eligible = contributors.filter((id) => !s.seats[id].folded);
    const last = pots[pots.length - 1];
    if (last && last.eligible.join() === eligible.join()) last.amount += amount;
    else pots.push({ amount, eligible });
  }
  return { pots, returned };
}

function endHand(s: HoldemState) {
  const { pots, returned } = buildPots(s);
  for (const [id, amount] of Object.entries(returned)) {
    s.seats[id].chips += amount;
    addLog(s, id, `takes back ${amount} (uncalled)`);
  }

  const contenders = inHand(s);
  const byFold = contenders.length === 1;
  const evals: Record<string, Evaluated> = {};
  if (!byFold) for (const id of contenders) evals[id] = bestHand([...s.seats[id].hole, ...s.board]);

  const results: PotResult[] = [];
  const won: Record<string, number> = {};
  pots.forEach((pot, i) => {
    let winners = pot.eligible;
    if (!byFold) {
      const best = pot.eligible.reduce((b, id) => (compareScores(evals[id].score, evals[b].score) > 0 ? id : b));
      winners = pot.eligible.filter((id) => compareScores(evals[id].score, evals[best].score) === 0);
    }
    // Split evenly; odd chips go to the winners closest to the left of the button.
    const share = Math.floor(pot.amount / winners.length);
    let odd = pot.amount - share * winners.length;
    let id = s.dealer;
    for (let k = 0; k < s.order.length; k++) {
      id = nextSeat(s, id, () => true)!;
      if (!winners.includes(id)) continue;
      const amount = share + (odd > 0 ? 1 : 0);
      s.seats[id].chips += amount;
      won[id] = (won[id] ?? 0) + amount;
      odd--;
    }
    const hand = byFold ? undefined : evals[winners[0]].name;
    results.push({ amount: pot.amount, winners, hand });
    const potName = pots.length === 1 ? "the pot" : i === 0 ? "the main pot" : `side pot ${i}`;
    const who = winners.map((w) => `{${w}}`).join(" and ");
    const verb = winners.length > 1 ? `split ${potName} (${pot.amount})` : `wins ${potName} (${pot.amount})`;
    addLog(s, null, `${who} ${verb}${hand ? ` with ${hand.charAt(0).toLowerCase()}${hand.slice(1)}` : ""}`);
  });

  const shown: Record<string, { cards: string[]; hand: string }> = {};
  for (const id of Object.keys(evals)) shown[id] = { cards: s.seats[id].hole, hand: evals[id].name };
  s.result = { pots: results, shown, byFold, won };
  s.history = [
    ...(s.history ?? []),
    { hand: s.hand, chips: Object.fromEntries(s.order.map((id) => [id, s.seats[id].chips])) },
  ];

  for (const id of s.order) s.seats[id].bet = 0;
  s.street = "done";
  s.current = null;
  for (const id of s.order) {
    if (s.seats[id].chips === 0 && s.seats[id].committed > 0) addLog(s, id, "is out of chips");
  }
  const left = s.order.filter((id) => hasChips(s, id));
  if (left.length === 1) {
    s.winner = left[0];
    addLog(s, null, `{${left[0]}} wins the game!`);
  }
}

// Log text may name players as {playerId}; the view swaps in their names.
function addLog(s: HoldemState, by: string | null, text: string) {
  s.log.push({ by, text });
  if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
}
