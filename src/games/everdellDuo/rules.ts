import { GameDoc } from "../../types";
import { CARDS, cardData, eventData, EVENTS, FARMS, RIVER_TILES, riverData } from "./data";
import { effect } from "./effects";
import { finalResults } from "./scoring";
import {
  CardData,
  ChoiceOption,
  Color,
  COLORS,
  DuoAction,
  DuoState,
  EventItem,
  Loc,
  Pending,
  Resource,
  Resources,
  RESOURCES,
} from "./types";

export const TRACK_END = 6;
export const WORKERS = 3;
export const MEADOW_SIZE = 12;
export const SEASONS = ["Winter", "Spring", "Summer", "Autumn"];
const LOG_LIMIT = 80;

export type CardSource = "hand" | "meadow" | "discard";
export interface SourcedCard {
  id: string;
  source: CardSource;
}
export interface PlayOffer {
  discount: number;
  // True when the discount is itself a star ability: only one star ability can be used per card.
  star: boolean;
}
const NO_OFFER: PlayOffer = { discount: 0, star: false };

// ---------------------------------------------------------------------------
// Reducer. An action runs start to finish as ordinary code. When it needs a decision
// that hasn't been made, `Ctx.ask` throws NeedChoice; the state so far is saved for
// display, together with the state before the action and the answers given. Each new
// answer replays the action from the beginning, so effects must be deterministic:
// the only randomness is `nextRandom`, which is seeded from the state.

class NeedChoice {
  constructor(public pending: Pending) {}
}

export class Ctx {
  // Once something hidden has been seen, the action can't be taken back.
  revealed = false;
  // Cards and locations being resolved, so effects that activate each other can't loop.
  private stack: string[] = [];
  // While above 0, empty Meadow slots wait to be filled (see drawMeadow).
  holdMeadow = 0;
  private used = 0;
  constructor(public s: DuoState, private answers: { ids: string[] }[]) {}

  ask(player: string, prompt: string, options: ChoiceOption[], min: number, max: number): string[] {
    const hi = Math.min(max, options.length);
    const lo = Math.min(min, options.length);
    if (lo === options.length) return options.map((o) => o.id); // no real choice
    const answer = this.answers[this.used];
    if (!answer) throw new NeedChoice({ player, prompt, options, min: lo, max: hi });
    this.used++;
    const ids = answer.ids;
    if (ids.length < lo || ids.length > hi) {
      throw new Error(lo === hi ? `Choose ${lo}` : `Choose ${lo} to ${hi}`);
    }
    ids.forEach((id, i) => {
      if (ids.indexOf(id) !== i || !options.some((o) => o.id === id)) throw new Error("That isn't one of the options");
    });
    return ids;
  }

  pick(player: string, prompt: string, options: ChoiceOption[], optional = false): string | null {
    return this.ask(player, prompt, options, optional ? 0 : 1, 1)[0] ?? null;
  }

  // Runs `fn` with `key` marked as being resolved. Does nothing if it already is.
  resolving(key: string, fn: () => void) {
    if (this.busy(key)) return;
    this.stack.push(key);
    fn();
    this.stack.pop();
  }

  busy(key: string): boolean {
    return this.stack.indexOf(key) !== -1;
  }
}

type InternalAction = DuoAction | { type: "setup" };

export function reduce(game: GameDoc<DuoState>, action: DuoAction, playerId: string): GameDoc<DuoState> {
  if (action.type === "start") {
    if (game.status !== "waiting") throw new Error("The game has already started");
    if (playerId !== game.createdBy) throw new Error("Only the host can start the game");
    if (game.players.length !== 2) throw new Error("Everdell Duo needs exactly 2 players");
    const s = newGame(game.players.map((p) => p.id), Math.floor(Math.random() * 2147483648));
    s.hideScores = action.hideScores !== false;
    return finish(game, run(s, { type: "setup" }, s.tortoise, []));
  }

  const s = game.state;
  if (game.status !== "started" || !s) throw new Error("The game isn't in progress");

  if (s.pending && s.turn) {
    if (s.pending.player !== playerId) throw new Error("Waiting for the other player to choose");
    const base = JSON.parse(s.turn.base) as DuoState;
    if (action.type === "cancel") {
      if (!s.turn.canCancel) throw new Error("This can't be taken back");
      return finish(game, base);
    }
    if (action.type !== "choose") throw new Error("Finish the current choice first");
    const answers = [...s.turn.answers, { ids: action.ids }];
    return finish(game, run(base, JSON.parse(s.turn.action) as InternalAction, s.turn.by, answers));
  }

  if (action.type === "choose" || action.type === "cancel") throw new Error("There is nothing to choose");
  if (s.current !== playerId) throw new Error("It's not your turn");
  return finish(game, run(s, action, playerId, []));
}

function finish(game: GameDoc<DuoState>, state: DuoState): GameDoc<DuoState> {
  return { ...game, status: state.results ? "finished" : "started", state };
}

function run(base: DuoState, action: InternalAction, by: string, answers: { ids: string[] }[]): DuoState {
  const s = clone(base);
  const ctx = new Ctx(s, answers);
  try {
    perform(ctx, action, by);
  } catch (err) {
    if (!(err instanceof NeedChoice)) throw err;
    s.pending = err.pending;
    s.turn = {
      base: JSON.stringify(base),
      action: JSON.stringify(action),
      by,
      answers,
      canCancel: !ctx.revealed && action.type !== "setup",
    };
  }
  if (s.log.length > LOG_LIMIT) s.log = s.log.slice(-LOG_LIMIT);
  return clone(s); // also drops undefined fields, which Firestore rejects
}

export function newGame(playerIds: string[], seed: number): DuoState {
  const s: DuoState = {
    hare: "",
    tortoise: "",
    season: 0,
    current: null,
    sun: 0,
    moon: 0,
    deck: [],
    discard: [],
    meadow: [],
    riverDeck: [],
    river: [],
    events: [],
    players: {},
    workers: [],
    cardPoints: {},
    tucked: {},
    housed: [],
    storehouse: noResources(),
    seed,
    pending: null,
    turn: null,
    results: null,
    log: [],
  };
  const order = shuffle(s, playerIds);
  s.hare = order[0];
  s.tortoise = order[1];
  for (const id of order) {
    s.players[id] = { hand: [], city: [], resources: noResources(), points: 0, occupied: 0 };
  }
  s.deck = shuffle(s, CARDS.map((c) => c.id));
  s.meadow = s.deck.splice(0, MEADOW_SIZE);
  s.riverDeck = shuffle(s, RIVER_TILES.map((r) => r.id));
  s.river = s.riverDeck.splice(0, 2);
  const chosen: string[] = [];
  for (const set of ["A", "B", "C", "D", "E"]) {
    chosen.push(shuffle(s, EVENTS.filter((e) => e.set === set).map((e) => e.id))[0]);
  }
  // The Faire is always in play, so it sits last, after the shuffled Events.
  s.events = [...shuffle(s, chosen), "faire"].map((id) => ({ id, claimedBy: null }));
  for (const id of order) s.players[id].hand = s.deck.splice(0, 2);
  return s;
}

function perform(ctx: Ctx, action: InternalAction, p: string) {
  const { s } = ctx;
  const me = s.players[p];
  switch (action.type) {
    case "setup":
      log(s, null, "Winter begins");
      draw(ctx, s.hare, 1);
      draw(ctx, s.tortoise, 1);
      drawMeadow(ctx, s.tortoise);
      refill(ctx);
      s.current = s.hare;
      return;
    case "placeWorker": {
      const problem = workerProblem(s, p, action.loc);
      if (problem) throw new Error(problem);
      if (isOccupied(s, action.loc)) {
        s.cardPoints.bridge--;
        log(s, p, "used the Bridge to visit an occupied location");
      }
      s.workers.push({ player: p, loc: action.loc });
      log(s, p, `placed a worker: ${locName(s, action.loc)}`);
      visit(ctx, p, action.loc);
      return endAction(ctx, p, "sun");
    }
    case "playCard": {
      if (s.moon >= TRACK_END) throw new Error("The Moon has reached the end, so no more cards can be played this season");
      const source = cardSource(s, p, action.card);
      if (!source) throw new Error("You can't play that card right now");
      if (waysToPlay(s, p, action.card, NO_OFFER).length === 0) throw new Error("You can't pay for that card");
      playCard(ctx, p, action.card, source, NO_OFFER);
      return endAction(ctx, p, "moon");
    }
    case "pickCard": {
      if (s[action.move] >= TRACK_END) throw new Error(`The ${action.move === "sun" ? "Sun" : "Moon"} can't move any further`);
      if (action.from === "deck") {
        if (draw(ctx, p, 1).length === 0) throw new Error("The deck is empty");
        log(s, p, "drew a card from the deck");
      } else {
        takeMeadow(s, p, action.from);
      }
      return endAction(ctx, p, action.move);
    }
    case "tradeCards": {
      const cards = action.cards;
      if (cards.length === 0 || cards.length % 2 !== 0) throw new Error("Discard cards in pairs");
      if (cards.some((c, i) => cards.indexOf(c) !== i || me.hand.indexOf(c) === -1)) {
        throw new Error("Those cards aren't in your hand");
      }
      discardFromHand(s, p, cards);
      log(s, p, `discarded ${cards.length} cards for resources`);
      gainAny(ctx, p, cards.length / 2);
      return;
    }
    default:
      throw new Error("Unknown action");
  }
}

// Moves the Sun or Moon, then passes the turn or ends the season.
function endAction(ctx: Ctx, p: string, track: "sun" | "moon") {
  const { s } = ctx;
  s[track]++;
  refill(ctx);
  if (s.sun < TRACK_END || s.moon < TRACK_END) {
    s.current = other(s, p);
    return;
  }
  if (s.season === 3) {
    s.current = null;
    s.results = finalResults(s);
    log(s, null, "The game is over");
    return;
  }
  nextSeason(ctx);
}

function nextSeason(ctx: Ctx) {
  const { s } = ctx;
  ctx.revealed = true;
  s.season++;
  s.sun = 0;
  s.moon = 0;
  s.workers = [];
  s.river = s.riverDeck.splice(0, 2);
  log(s, null, `${SEASONS[s.season]} begins`);
  if (s.season === 2) {
    ctx.holdMeadow++;
    drawMeadow(ctx, s.hare);
    drawMeadow(ctx, s.tortoise);
    gainAny(ctx, s.tortoise, 1);
    ctx.holdMeadow--;
    refill(ctx);
    s.current = s.hare;
    return;
  }
  produce(ctx, s.tortoise);
  refill(ctx);
  produce(ctx, s.hare);
  if (s.season === 1) draw(ctx, s.hare, 1);
  else gainAny(ctx, s.hare, 1);
  refill(ctx);
  s.current = s.tortoise;
}

// Green cards with no decisions. They go first, since they only ever help the others.
const SIMPLE_GREEN = [
  "barn", "fairgrounds", "mine", "resinrefinery", "scurrblestadium", "teahouse", "twigbarge", "miller", "towncrier",
];
function produce(ctx: Ctx, p: string) {
  const greens = cityOf(ctx.s, p, "green");
  for (const id of greens.filter((g) => SIMPLE_GREEN.indexOf(g) !== -1)) activate(ctx, p, id);
  let rest = greens.filter((g) => SIMPLE_GREEN.indexOf(g) === -1);
  while (rest.length > 0) {
    const id = ctx.pick(p, "Production: choose the next card to activate", cardOptions(rest))!;
    rest = rest.filter((g) => g !== id);
    activate(ctx, p, id);
  }
}

// ---------------------------------------------------------------------------
// Locations

export const FARM_LOCS = ["farm:0", "farm:1", "farm:2", "farm:3"];

export function locIndex(loc: Loc): number {
  return Number(loc.split(":")[1]);
}

export function locName(s: DuoState, loc: Loc): string {
  const [kind, id] = loc.split(":");
  if (kind === "farm") return `Farm (${FARMS[Number(id)]})`;
  if (kind === "river") return `River (${riverData(s.river[Number(id)]).text})`;
  if (kind === "event") return `${eventData(s.events[Number(id)].id).name} Event`;
  return cardData(id).name;
}

export function isOccupied(s: DuoState, loc: Loc): boolean {
  return s.workers.some((w) => w.loc === loc);
}

// Every location on the board and in either city, whether or not it can be used.
export function allLocs(s: DuoState): Loc[] {
  const locs = [...FARM_LOCS, ...s.river.map((_, i) => `river:${i}`), ...s.events.map((_, i) => `event:${i}`)];
  for (const id of [s.hare, s.tortoise]) locs.push(...cityOf(s, id, "red").map((c) => `card:${c}`));
  return locs;
}

// Why the player can't place a worker here, or null if they can.
export function workerProblem(s: DuoState, p: string, loc: Loc): string | null {
  if (allLocs(s).indexOf(loc) === -1) return "There is no such location";
  if (s.sun >= TRACK_END) return "The Sun has reached the end, so no more workers can be placed this season";
  if (s.workers.filter((w) => w.player === p).length >= WORKERS) return "All your workers are placed";
  if (loc.indexOf("event:") === 0) return eventProblem(s, p, locIndex(loc));
  if (isOccupied(s, loc) && !(has(s, p, "bridge") && s.cardPoints.bridge > 0)) return "That location is occupied";
  return null;
}

export function itemCount(s: DuoState, p: string, item: EventItem): number {
  const me = s.players[p];
  if ((RESOURCES as string[]).indexOf(item) !== -1) return me.resources[item as Resource];
  if (item === "resources") return RESOURCES.reduce((n, r) => n + me.resources[r], 0);
  if (item === "hand") return me.hand.length;
  if (item === "city") return me.city.length;
  if (item === "sameColor") {
    return Math.max(...COLORS.filter((c) => c !== "green").map((c) => cityOf(s, p, c).length));
  }
  return me.city.filter((id) => cardData(id).color === item || cardData(id).type === item).length;
}

// Why the player can't achieve this Event, or null if they can.
export function eventProblem(s: DuoState, p: string, index: number): string | null {
  const slot = s.events[index];
  if (slot.claimedBy) return "That Event has already been achieved";
  const e = eventData(slot.id);
  let met = true;
  if (e.need) {
    const need = e.need;
    met = (Object.keys(need) as (keyof typeof need)[]).every((k) => itemCount(s, p, k) >= (need[k] ?? 0));
  }
  if (e.more) {
    const { items, min } = e.more;
    const total = (id: string) => itemCount(s, id, items[0]) + itemCount(s, id, items[1]);
    met = items.every((i) => itemCount(s, p, i) >= 1) && total(p) >= min && total(p) > total(other(s, p));
  }
  return met ? null : "You don't meet the requirements of that Event";
}

export function claimEvent(s: DuoState, p: string, index: number) {
  s.events[index].claimedBy = p;
  log(s, p, `achieved the ${eventData(s.events[index].id).name} Event`);
}

// A worker arriving at a location (placed, or moved by the Ranger).
export function visit(ctx: Ctx, p: string, loc: Loc) {
  const { s } = ctx;
  const [kind, id] = loc.split(":");
  if (kind === "event") {
    const i = Number(id);
    claimEvent(s, p, i);
    if (i < 4) gain(s, p, RESOURCES[i], 1);
    else if (i === 4) draw(ctx, p, 1);
    else drawMeadow(ctx, p);
    return;
  }
  if (kind === "card" && !has(s, p, id)) s.players[other(s, p)].points++;
  activateLoc(ctx, p, loc);
  if (kind === "farm" && has(s, p, "clocktower") && s.cardPoints.clocktower > 0) {
    const again = [{ id: "yes", label: "Activate again" }];
    if (ctx.pick(p, "Spend 1 point from the Clocktower to activate this Farm again?", again, true)) {
      s.cardPoints.clocktower--;
      log(s, p, "used the Clocktower");
      activateLoc(ctx, p, loc);
    }
  }
}

// Uses a location's action without placing a worker. Not for Events.
export function activateLoc(ctx: Ctx, p: string, loc: Loc) {
  const [kind, id] = loc.split(":");
  if (kind === "card") return activate(ctx, p, id);
  ctx.resolving(loc, () => (kind === "farm" ? farm(ctx, p, Number(id)) : river(ctx, p, Number(id))));
}

function farm(ctx: Ctx, p: string, index: number) {
  const { s } = ctx;
  if (index === 0) gain(s, p, "twig", 3);
  if (index === 1) {
    const options = [
      { id: "resin", label: "2 resin" },
      { id: "berry", label: "2 berries" },
    ];
    gain(s, p, ctx.pick(p, "Gain 2 resin or 2 berries", options) as Resource, 2);
  }
  if (index === 2) {
    draw(ctx, p, 1);
    gainAny(ctx, p, 1);
  }
  if (index === 3) {
    drawMeadow(ctx, p);
    s.players[p].occupied++;
  }
}

function river(ctx: Ctx, p: string, index: number) {
  const { s } = ctx;
  const tile = riverData(s.river[index]);
  if (tile.gain) for (const r of RESOURCES) gain(s, p, r, tile.gain[r] ?? 0);
  if (tile.any) gainAny(ctx, p, tile.any);
  switch (tile.effect) {
    case "greenCity":
      return activateGreens(ctx, p, 2, () => cityOf(s, p, "green"), "in your city");
    case "greenMeadow":
      return activateGreens(ctx, p, 2, () => meadowOf(s, "green"), "in the Meadow");
    case "copyWorker":
      return copyWorker(ctx, p, s.workers.map((w) => w.loc));
    case "twoFarms":
      if (discardChoice(ctx, p, "Discard 1 card to activate 2 Farm locations?", true)) {
        const locs = ctx.ask(p, "Choose 2 Farm locations", locOptions(s, FARM_LOCS.filter((l) => !ctx.busy(l))), 2, 2);
        for (const loc of locs) activateLoc(ctx, p, loc);
      }
      return;
    case "deckPlay":
      draw(ctx, p, 1);
      return offerPlay(ctx, p, reachable(s, p), { discount: 1, star: false });
    case "meadowPlay":
      // The index says to replenish only after a card has been played.
      ctx.holdMeadow++;
      drawMeadow(ctx, p);
      offerPlay(ctx, p, reachable(s, p), { discount: 1, star: false });
      ctx.holdMeadow--;
      return refill(ctx);
    case "play":
      return offerPlay(ctx, p, reachable(s, p), { discount: 2, star: false });
    case "trade":
      if (payUnits(ctx, p, "Pay 1 resource to gain 3 of any?", 1).length > 0) gainAny(ctx, p, 3);
      return;
  }
}

// Lets the player use one of these occupied locations. Events can't be copied.
export function copyWorker(ctx: Ctx, p: string, locs: Loc[]) {
  const usable = locs.filter(
    (l, i) => l.indexOf("event:") !== 0 && locs.indexOf(l) === i && !ctx.busy(l.replace("card:", "")),
  );
  const loc = ctx.pick(p, "Activate which occupied location?", locOptions(ctx.s, usable), true);
  if (loc) activateLoc(ctx, p, loc);
}

// ---------------------------------------------------------------------------
// Playing cards

// Meadow cards touching a token: the columns on either side of it.
export function meadowNear(s: DuoState, position: number): string[] {
  return s.meadow.filter((id, i): id is string => id !== null && (i % 6 === position - 1 || i % 6 === position));
}

function reachable(s: DuoState, p: string): SourcedCard[] {
  const near = [...meadowNear(s, s.sun), ...meadowNear(s, s.moon)];
  return [...from("hand", s.players[p].hand), ...from("meadow", near.filter((id, i) => near.indexOf(id) === i))];
}

export function from(source: CardSource, ids: string[]): SourcedCard[] {
  return ids.map((id) => ({ id, source }));
}

function cardSource(s: DuoState, p: string, id: string): CardSource | null {
  return reachable(s, p).filter((c) => c.id === id)[0]?.source ?? null;
}

// Cards the player could play right now with the Play a Card action.
export function playableCards(s: DuoState, p: string): string[] {
  if (s.moon >= TRACK_END) return [];
  return reachable(s, p).map((c) => c.id).filter((id) => waysToPlay(s, p, id, NO_OFFER).length > 0);
}

type Star = "crane" | "innkeeper" | "dungeon" | "trailguide";
const STARS: Star[] = ["crane", "innkeeper", "dungeon", "trailguide"];
const STAR_LABELS: Record<Star, string> = {
  crane: "Discard the Crane (3 less)",
  innkeeper: "Discard the Innkeeper (3 less)",
  dungeon: "Use the Dungeon (3 less)",
  trailguide: "Use the Trail Guide (3 less)",
};
interface Way {
  id: string;
  label: string;
  kind: "resources" | "discard" | "occupied";
  discount: number;
  star?: Star;
  courthouse?: boolean;
}

// Where an Occupied token could go to play this critter for free: a construction of the
// same color, if no card of that color has a token yet.
function homesFor(s: DuoState, p: string, card: CardData): string[] {
  if (card.type !== "critter" || s.players[p].occupied < 1) return [];
  const homes = cityOf(s, p, card.color).filter((id) => cardData(id).type === "construction");
  return homes.some((id) => s.housed.indexOf(id) !== -1) ? [] : homes;
}

// Cards in hand that could go beneath the Dungeon or Trail Guide to play `card`.
function tuckable(s: DuoState, p: string, star: Star, card: string): string[] {
  const type = star === "dungeon" ? "critter" : "construction";
  return s.players[p].hand.filter((id) => id !== card && cardData(id).type === type);
}

function starUsable(s: DuoState, p: string, star: Star, card: CardData): boolean {
  if (!has(s, p, star)) return false;
  if (star === "crane") return card.type === "construction";
  if (star === "innkeeper") return card.type === "critter";
  return (s.tucked[star] ?? []).length < 2 && tuckable(s, p, star, card.id).length > 0;
}

export function waysToPlay(s: DuoState, p: string, id: string, offer: PlayOffer): Way[] {
  const card = cardData(id);
  const ways: Way[] = [];
  if (card.discardCost) {
    if (s.players[p].hand.some((h) => h !== id)) {
      ways.push({ id: "discard", label: "Discard a card", kind: "discard", discount: 0 });
    }
  } else {
    const total = RESOURCES.reduce((n, r) => n + (card.cost[r] ?? 0), 0);
    const stars: (Star | undefined)[] = [undefined];
    if (!offer.star) stars.push(...STARS.filter((x) => starUsable(s, p, x, card)));
    const courthouse = has(s, p, "courthouse") && s.cardPoints.courthouse > 0;
    for (const star of stars) {
      if (star && offer.discount >= total) continue;
      for (const court of courthouse ? [false, true] : [false]) {
        const before = offer.discount + (star ? 3 : 0);
        if (court && before >= total) continue;
        const discount = before + (court ? 1 : 0);
        if (payments(s, p, card, discount).length === 0) continue;
        const parts = [star ? STAR_LABELS[star] : "", court ? "Spend 1 point from the Courthouse (1 less)" : ""];
        ways.push({
          id: `pay:${star ?? ""}:${court ? "court" : ""}`,
          label: parts.filter((x) => x).join(" + ") || "Pay resources",
          kind: "resources",
          discount,
          star,
          courthouse: court,
        });
      }
    }
  }
  if (homesFor(s, p, card).length > 0) {
    ways.push({ id: "occupied", label: "Use an Occupied token (free)", kind: "occupied", discount: 0 });
  }
  return ways;
}

// Why a playable card can be played: [] when its cost can simply be paid, otherwise the
// abilities that make it playable (an Occupied token, a star card, the Courthouse, the Judge).
export function playVia(s: DuoState, p: string, id: string): string[] {
  const card = cardData(id);
  const have = s.players[p].resources;
  const ways = waysToPlay(s, p, id, NO_OFFER);
  const plain = (w: Way) =>
    w.kind === "discard" ||
    (w.kind === "resources" && !w.star && !w.courthouse && RESOURCES.every((r) => (card.cost[r] ?? 0) <= have[r]));
  if (ways.some(plain)) return [];
  const names = ways.map((w) =>
    w.kind === "occupied"
      ? "an Occupied token"
      : w.star
        ? `the ${cardData(w.star).name}`
        : w.courthouse
          ? "the Courthouse"
          : "the Judge",
  );
  return names.filter((n, i) => names.indexOf(n) === i);
}

// Every affordable way to pay the card's cost after a discount of any resources.
export function payments(s: DuoState, p: string, card: CardData, discount: number): Resources[] {
  const cost = { ...noResources(), ...card.cost };
  const total = RESOURCES.reduce((n, r) => n + cost[r], 0);
  const have = s.players[p].resources;

  const all: Resources[] = [];
  const build = (i: number, left: number, pay: Resources) => {
    if (i === RESOURCES.length) {
      if (left === 0) all.push(pay);
      return;
    }
    const r = RESOURCES[i];
    for (let n = Math.min(cost[r], left); n >= 0; n--) build(i + 1, left - n, { ...pay, [r]: n });
  };
  build(0, Math.max(0, total - discount), noResources());

  const found: Resources[] = [];
  const add = (pay: Resources) => {
    const known = found.some((f) => RESOURCES.every((r) => f[r] === pay[r]));
    if (!known && RESOURCES.every((r) => pay[r] <= have[r])) found.push(pay);
  };
  all.forEach(add);
  if (has(s, p, "judge") && card.id !== "judge") {
    for (const pay of all) {
      for (const a of RESOURCES) {
        for (const b of RESOURCES) {
          if (a !== b && pay[a] > 0) add({ ...pay, [a]: pay[a] - 1, [b]: pay[b] + 1 });
        }
      }
    }
  }
  return found;
}

// Lets the player play one of these cards at a discount, if they want to.
export function offerPlay(ctx: Ctx, p: string, cards: SourcedCard[], offer: PlayOffer) {
  const options = cards.filter((c) => waysToPlay(ctx.s, p, c.id, offer).length > 0);
  const prompt = `Play a card for ${offer.discount} fewer resource${offer.discount === 1 ? "" : "s"}?`;
  const id = ctx.pick(p, prompt, cardOptions(options.map((c) => c.id)), true);
  if (id) playCard(ctx, p, id, options.filter((c) => c.id === id)[0].source, offer);
}

function playCard(ctx: Ctx, p: string, id: string, source: CardSource, offer: PlayOffer) {
  const { s } = ctx;
  const me = s.players[p];
  const card = cardData(id);
  const ways = waysToPlay(s, p, id, offer);
  const wayId = ctx.pick(p, `How do you want to play ${card.name}?`, ways.map((w) => ({ id: w.id, label: w.label })));
  const way = ways.filter((w) => w.id === wayId)[0];

  if (way.kind === "discard") {
    const others = me.hand.filter((h) => h !== id);
    discardFromHand(s, p, [ctx.pick(p, `Discard which card to play ${card.name}?`, cardOptions(others))!]);
  } else if (way.kind === "occupied") {
    const home = ctx.pick(p, "Place the Occupied token on which card?", cardOptions(homesFor(s, p, card)))!;
    me.occupied--;
    s.housed.push(home);
  } else {
    if (way.star === "crane" || way.star === "innkeeper") {
      leaveCity(s, p, way.star);
    } else if (way.star) {
      const star = way.star;
      const prompt = `Place which card beneath the ${cardData(star).name}?`;
      const under = ctx.pick(p, prompt, cardOptions(tuckable(s, p, star, id)))!;
      me.hand = me.hand.filter((h) => h !== under);
      s.tucked[star] = [...(s.tucked[star] ?? []), under];
    }
    if (way.courthouse) s.cardPoints.courthouse--;
    const choices = payments(s, p, card, way.discount);
    const options = choices.map((c, i) => ({ id: String(i), label: resourceText(c) }));
    const paid = choices[Number(ctx.pick(p, `Pay for ${card.name} with`, options))];
    for (const r of RESOURCES) me.resources[r] -= paid[r];
  }

  if (source === "hand") me.hand = me.hand.filter((h) => h !== id);
  if (source === "meadow") s.meadow = s.meadow.map((m) => (m === id ? null : m));
  if (source === "discard") s.discard = s.discard.filter((d) => d !== id);
  me.city.push(id);
  log(s, p, `played ${card.name}`);

  // Red cards wait for a worker and purple ones for the end of the game.
  if (id === "bridge" || id === "courthouse") s.cardPoints[id] = 3;
  if (id === "clocktower") s.cardPoints[id] = 2;
  // A card played from the Meadow is replaced only once it's fully resolved.
  if (card.color === "green" || card.color === "tan") {
    if (source === "meadow") ctx.holdMeadow++;
    activate(ctx, p, id);
    if (source === "meadow") ctx.holdMeadow--;
  }

  const mine = (x: string) => x !== id && has(s, p, x);
  if (source === "hand" && mine("gazette")) me.points++;
  if (source === "meadow" && mine("stargazer")) me.points++;
  if (card.type === "critter" && mine("shopkeeper")) gain(s, p, "berry", 1);
  if (card.type === "construction" && mine("masterbuilder")) {
    const r = ctx.pick(p, "Master Builder: gain 1 resource", resourceOptions(["twig", "resin", "pebble"]));
    gain(s, p, r as Resource, 1);
  }
  const foe = other(s, p);
  if (has(s, foe, card.type === "construction" ? "skybridge" : "diplomat")) s.players[foe].points++;
}

// ---------------------------------------------------------------------------
// Building blocks, also used by the card effects in effects.ts

export function activate(ctx: Ctx, p: string, id: string) {
  ctx.resolving(id, () => effect(ctx, p, id));
}

export function activateGreens(ctx: Ctx, p: string, count: number, cards: () => string[], where: string) {
  const used: string[] = [];
  for (let i = 0; i < count; i++) {
    const options = cards().filter((id) => used.indexOf(id) === -1 && !ctx.busy(id));
    const progress = count > 1 ? ` (${i + 1} of ${count})` : "";
    const id = ctx.pick(p, `Activate a green card ${where}${progress}?`, cardOptions(options), true);
    if (!id) return;
    used.push(id);
    log(ctx.s, p, `activated ${cardData(id).name}`);
    activate(ctx, p, id);
  }
}

export function activateRed(ctx: Ctx, p: string, cards: string[]) {
  const options = cardOptions(cards.filter((c) => !ctx.busy(c)));
  const id = ctx.pick(p, "Activate which red card?", options, true);
  if (!id) return;
  log(ctx.s, p, `activated ${cardData(id).name}`);
  activate(ctx, p, id);
}

export function other(s: DuoState, p: string): string {
  return p === s.hare ? s.tortoise : s.hare;
}

export function has(s: DuoState, p: string, card: string): boolean {
  return s.players[p].city.indexOf(card) !== -1;
}

export function cityOf(s: DuoState, p: string, color: Color): string[] {
  return s.players[p].city.filter((id) => cardData(id).color === color);
}

export function meadowOf(s: DuoState, color: Color): string[] {
  return s.meadow.filter((id): id is string => id !== null && cardData(id).color === color);
}

export function noResources(): Resources {
  return { twig: 0, resin: 0, pebble: 0, berry: 0 };
}

const PLURAL: Record<Resource, string> = { twig: "twigs", resin: "resin", pebble: "pebbles", berry: "berries" };
export function resourceText(r: Partial<Resources>): string {
  const parts = RESOURCES.filter((x) => r[x]).map((x) => `${r[x]} ${r[x] === 1 ? x : PLURAL[x]}`);
  return parts.join(", ") || "nothing";
}

export const cardOptions = (ids: string[]): ChoiceOption[] =>
  ids.map((id) => ({ id, label: cardData(id).name, card: id }));
export const resourceOptions = (rs: Resource[]): ChoiceOption[] => rs.map((r) => ({ id: r, label: `1 ${r}` }));
export const locOptions = (s: DuoState, locs: Loc[]): ChoiceOption[] =>
  locs.map((l) => ({ id: l, label: locName(s, l) }));

export function gain(s: DuoState, p: string, r: Resource, n: number) {
  s.players[p].resources[r] += n;
}

export function gainAny(ctx: Ctx, p: string, n: number) {
  for (let i = 1; i <= n; i++) {
    const prompt = n > 1 ? `Gain any resource (${i} of ${n})` : "Gain 1 of any resource";
    gain(ctx.s, p, ctx.pick(p, prompt, resourceOptions(RESOURCES)) as Resource, 1);
  }
}

// Optionally pays up to `max` resources, all at once. Returns what was paid.
export function payUnits(ctx: Ctx, p: string, prompt: string, max: number, types: Resource[] = RESOURCES): Resource[] {
  const me = ctx.s.players[p];
  const options: ChoiceOption[] = [];
  for (const r of types) {
    for (let i = 0; i < Math.min(max, me.resources[r]); i++) options.push({ id: `${r}:${i}`, label: `1 ${r}` });
  }
  const paid = ctx.ask(p, prompt, options, 0, max).map((id) => id.split(":")[0] as Resource);
  for (const r of paid) me.resources[r]--;
  return paid;
}

export function discardFromHand(s: DuoState, p: string, cards: string[]) {
  const me = s.players[p];
  me.hand = me.hand.filter((h) => cards.indexOf(h) === -1);
  toDiscard(s, cards);
}

function toDiscard(s: DuoState, cards: string[]) {
  s.discard.push(...cards);
  if (cards.indexOf("storehouse") !== -1) s.storehouse = noResources();
}

// Discards a card of the player's choice. Returns false if they didn't.
export function discardChoice(ctx: Ctx, p: string, prompt: string, optional: boolean): boolean {
  const id = ctx.pick(p, prompt, cardOptions(ctx.s.players[p].hand), optional);
  if (id) discardFromHand(ctx.s, p, [id]);
  return id !== null;
}

// The Crane or Innkeeper being discarded. An Occupied token on it is lost.
function leaveCity(s: DuoState, p: string, id: string) {
  const me = s.players[p];
  me.city = me.city.filter((c) => c !== id);
  s.housed = s.housed.filter((h) => h !== id);
  toDiscard(s, [id]);
  log(s, p, `discarded the ${cardData(id).name}`);
}

function drawTop(ctx: Ctx): string | null {
  const { s } = ctx;
  if (s.deck.length === 0 && s.discard.length > 0) {
    s.deck = shuffle(s, s.discard);
    s.discard = [];
    log(s, null, "The discard pile was shuffled into a new deck");
  }
  const id = s.deck.shift();
  if (!id) return null;
  ctx.revealed = true;
  return id;
}

export function draw(ctx: Ctx, p: string, n: number): string[] {
  const got: string[] = [];
  for (let i = 0; i < n; i++) {
    const id = drawTop(ctx);
    if (id) got.push(id);
  }
  ctx.s.players[p].hand.push(...got);
  return got;
}

function takeMeadow(s: DuoState, p: string, id: string) {
  const slot = s.meadow.indexOf(id);
  if (slot === -1) throw new Error("That card isn't in the Meadow");
  s.meadow[slot] = null;
  s.players[p].hand.push(id);
  log(s, p, `took ${cardData(id).name} from the Meadow`);
}

// The empty slot is filled right away, unless something is holding the Meadow back.
export function drawMeadow(ctx: Ctx, p: string): string | null {
  const cards = ctx.s.meadow.filter((m): m is string => m !== null && !ctx.busy(m));
  const id = ctx.pick(p, "Draw a card from the Meadow", cardOptions(cards));
  if (id) takeMeadow(ctx.s, p, id);
  refill(ctx);
  return id;
}

export function refill(ctx: Ctx) {
  const { s } = ctx;
  if (ctx.holdMeadow > 0) return;
  s.meadow = s.meadow.map((id) => id ?? drawTop(ctx));
}

export function log(s: DuoState, by: string | null, text: string) {
  s.log.push({ by, text });
}

// Seeded random number in [0, 1) (mulberry32).
function nextRandom(s: DuoState): number {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let x = s.seed;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

function shuffle<T>(s: DuoState, items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function parseAction(action: unknown): DuoAction {
  if (!action || typeof action !== "object") throw new Error("Invalid action");
  const a = action as Record<string, unknown>;
  const text = (key: string): string => {
    const v = a[key];
    if (typeof v !== "string") throw new Error(`Invalid action: ${key}`);
    return v;
  };
  const list = (key: string): string[] => {
    const v = a[key];
    if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) throw new Error(`Invalid action: ${key}`);
    return v as string[];
  };
  switch (a.type) {
    case "start":
      if (a.hideScores !== undefined && typeof a.hideScores !== "boolean") throw new Error("Invalid action: hideScores");
      return a.hideScores === undefined ? { type: "start" } : { type: "start", hideScores: a.hideScores as boolean };
    case "cancel":
      return { type: a.type };
    case "placeWorker":
      return { type: "placeWorker", loc: text("loc") };
    case "playCard":
      return { type: "playCard", card: text("card") };
    case "pickCard": {
      const move = text("move");
      if (move !== "sun" && move !== "moon") throw new Error("Choose the Sun or the Moon");
      return { type: "pickCard", from: text("from"), move };
    }
    case "tradeCards":
      return { type: "tradeCards", cards: list("cards") };
    case "choose":
      return { type: "choose", ids: list("ids") };
    default:
      throw new Error("Unknown action");
  }
}
