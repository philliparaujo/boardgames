import { GameDoc, GamePlayer } from "../../types";
import {
  COLOR,
  COPIES,
  CUSTOM_MENU,
  customMenu,
  dessertDraw,
  DESSERT_KINDS,
  FRUIT_CARDS,
  FRUITS,
  fruitsOf,
  handSize,
  iconsOf,
  Kind,
  KINDS,
  label,
  MenuPreset,
  menuProblem,
  NIGIRI_COPIES,
  NIGIRI_TYPES,
  NIGIRI_VALUE,
  ONIGIRI_SHAPES,
  PRESETS,
  ROLL_COPIES,
  ROLL_ICONS,
} from "./data";
import { Bonus, Eff, Pick, Played, SgpCard, SgpState, Step, Targets, Want } from "./types";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
const ROUNDS = 3;
const LOG_LIMIT = 80;
const URAMAKI_PLACES = [8, 5, 2];
const MISO_POINTS = 3;
const ONIGIRI_SET = [0, 1, 4, 9, 16];
const DUMPLING_POINTS = [0, 1, 3, 6, 10, 15];
const FRUIT_POINTS = [-2, 0, 1, 3, 6, 10];

export type SgpAction =
  | { type: "start"; menu: string; cards?: Kind[] } // cards: only for a custom menu
  | { type: "pick"; cardId: number; targets?: Targets; bonuses?: Bonus[] }
  | { type: "menuPick"; cardId: number; targets?: Targets };

// --- Helpers ----------------------------------------------------------------------

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// What a played card is right now: a special order is whatever it copies.
export function effOf(e: Played): Eff {
  return e.as ?? { kind: e.card.kind, v: e.card.v };
}

// Round number and turn in one number. Cards played with a smaller key were played on an earlier turn.
export function turnKey(s: SgpState): number {
  return s.round * 100 + s.turn;
}

// Cards in front of a player that were played on an earlier turn of this round.
export function earlierCards(s: SgpState, pid: string): Played[] {
  return (s.tableau[pid] ?? []).filter((e) => e.turn < turnKey(s));
}

const isDessert = (k: Kind) => (DESSERT_KINDS as Kind[]).includes(k);
const isKind = (x: unknown): x is Kind => typeof x === "string" && (KINDS as readonly string[]).includes(x);
const name = (s: SgpState, pid: string) => s.names[pid] ?? "A player";
const matches = (c: SgpCard, want: Want) => c.kind === want.kind && (want.v === undefined || c.v === want.v);

function addLog(s: SgpState, text: string): void {
  s.log.push(text);
  if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
}

function findPlayed(s: SgpState, pid: string, id: number): Played | undefined {
  return (s.tableau[pid] ?? []).find((e) => e.id === id);
}

function takeFromHand(s: SgpState, pid: string, id: number): SgpCard {
  const hand = s.hands[pid];
  const at = hand.findIndex((c) => c.id === id);
  if (at < 0) throw new Error("That card isn't in your hand");
  return hand.splice(at, 1)[0];
}

// --- Parsing ----------------------------------------------------------------------

function intField(a: Record<string, unknown>, field: string): number {
  if (!Number.isInteger(a[field])) throw new Error(`Action "${String(a.type)}" needs "${field}" as a whole number`);
  return a[field] as number;
}

function parseTargets(x: unknown): Targets | undefined {
  if (x === undefined) return undefined;
  if (typeof x !== "object" || x === null) throw new Error("Malformed targets");
  const t = x as Record<string, unknown>;
  const out: Targets = {};
  if (t.copyId !== undefined) {
    if (!Number.isInteger(t.copyId)) throw new Error("copyId must be a whole number");
    out.copyId = t.copyId as number;
  }
  if (t.flipIds !== undefined) {
    if (!Array.isArray(t.flipIds) || !t.flipIds.every((n) => Number.isInteger(n))) throw new Error("flipIds must be a list of whole numbers");
    out.flipIds = t.flipIds as number[];
  }
  return out;
}

function parseWant(x: unknown): Want {
  if (typeof x !== "object" || x === null) throw new Error("A spoon needs a card to ask for");
  const w = x as Record<string, unknown>;
  if (!isKind(w.kind)) throw new Error("Unknown card to ask for");
  if (w.v !== undefined && typeof w.v !== "string") throw new Error("Variant must be text");
  return { kind: w.kind, v: w.v as string | undefined };
}

function parseBonuses(x: unknown): Bonus[] | undefined {
  if (x === undefined) return undefined;
  if (!Array.isArray(x)) throw new Error("bonuses must be a list");
  return x.map((raw): Bonus => {
    if (typeof raw !== "object" || raw === null) throw new Error("Malformed bonus");
    const b = raw as Record<string, unknown>;
    if (b.type === "chopsticks") {
      if (!Number.isInteger(b.id) || !Number.isInteger(b.second)) throw new Error("Chopsticks need an id and a second card");
      return { type: "chopsticks", id: b.id as number, second: b.second as number, targets: parseTargets(b.targets) };
    }
    if (b.type === "spoon") {
      if (!Number.isInteger(b.id)) throw new Error("A spoon needs an id");
      return { type: "spoon", id: b.id as number, want: parseWant(b.want), targets: parseTargets(b.targets) };
    }
    throw new Error(`Unknown bonus: ${String(b.type)}`);
  });
}

// Checks the shape of an incoming action and returns it typed. Throws a clear error otherwise.
export function parseAction(action: unknown): SgpAction {
  if (typeof action !== "object" || action === null) throw new Error("Malformed action");
  const a = action as Record<string, unknown>;
  switch (a.type) {
    case "start":
      if (typeof a.menu !== "string") throw new Error('Action "start" needs a menu');
      return a.menu === CUSTOM_MENU ? { type: "start", menu: a.menu, cards: customMenu(a.cards).cards } : { type: "start", menu: a.menu };
    case "pick":
      return {
        type: "pick",
        cardId: intField(a, "cardId"),
        targets: parseTargets(a.targets),
        bonuses: parseBonuses(a.bonuses),
      };
    case "menuPick":
      return { type: "menuPick", cardId: intField(a, "cardId"), targets: parseTargets(a.targets) };
    default:
      throw new Error(`Unknown action type: ${String(a.type)}`);
  }
}

// --- Entry point ------------------------------------------------------------------

// Applies one action. Throws an Error for invalid actions; the caller discards the result.
export function reduce(game: GameDoc<SgpState>, action: unknown, playerId: string): GameDoc<SgpState> {
  const act = parseAction(action);
  if (act.type === "start") return start(game, playerId, act.menu, act.cards);

  if (game.status === "finished" || game.state?.done) throw new Error("The game is over");
  if (game.status !== "started" || !game.state) throw new Error("The game hasn't started");
  const s = clone(game.state);
  if (!s.order.includes(playerId)) throw new Error("You aren't playing in this game");

  if (act.type === "pick") pick(s, playerId, act);
  else menuPick(s, playerId, act);

  return { ...game, status: s.done ? "finished" : "started", state: s };
}

function start(game: GameDoc<SgpState>, playerId: string, menuId: string, cards?: Kind[]): GameDoc<SgpState> {
  if (game.status !== "waiting") throw new Error("The game has already started");
  if (playerId !== game.createdBy) throw new Error("Only the host can start the game");
  const n = game.players.length;
  if (n < MIN_PLAYERS) throw new Error(`Need at least ${MIN_PLAYERS} players to start`);
  const preset = menuId === CUSTOM_MENU ? customMenu(cards) : PRESETS.find((p) => p.id === menuId);
  if (!preset) throw new Error("Unknown menu");
  const problem = menuProblem(preset, n);
  if (problem) throw new Error(problem);
  return { ...game, status: "started", state: newState(preset, game.players) };
}

// --- Setup ------------------------------------------------------------------------

function newState(preset: MenuPreset, players: GamePlayer[]): SgpState {
  const order = players.map((p) => p.id);
  let id = 1;
  const base: SgpCard[] = [];
  const pool: SgpCard[] = [];
  for (const v of NIGIRI_TYPES) for (let i = 0; i < NIGIRI_COPIES[v]; i++) base.push({ id: id++, kind: "nigiri", v });
  for (const kind of preset.cards) {
    const count = COPIES[kind] ?? 0;
    // The icons on each roll card, e.g. four 1s, five 2s and three 3s for maki.
    const icons = (ROLL_ICONS[kind] ?? []).flatMap((v, i) => Array<string>(ROLL_COPIES[kind]?.[i] ?? 0).fill(v));
    for (let i = 0; i < count; i++) {
      const card: SgpCard = { id: id++, kind };
      if (kind === "onigiri") card.v = ONIGIRI_SHAPES[i % ONIGIRI_SHAPES.length];
      if (icons.length) card.v = icons[i];
      if (kind === "fruit") card.v = FRUIT_CARDS[i % FRUIT_CARDS.length];
      (isDessert(kind) ? pool : base).push(card);
    }
  }

  const s: SgpState = {
    menu: preset.id,
    menuName: preset.name,
    kinds: ["nigiri", ...preset.cards],
    handSize: handSize(order.length),
    order,
    names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    base,
    pool,
    round: 0,
    turn: 1,
    deck: [],
    hands: {},
    picks: {},
    reveal: {},
    tableau: {},
    aside: {},
    queue: [],
    pending: null,
    misoThisTurn: [],
    uramakiPlaces: 0,
    immediate: {},
    rounds: [],
    totals: {},
    done: false,
    log: [],
  };
  for (const p of order) {
    s.tableau[p] = [];
    s.aside[p] = [];
    s.immediate[p] = 0;
    s.totals[p] = 0;
  }
  beginRound(s, 1);
  return s;
}

// Shuffles the round's desserts into the deck and deals each player a hand.
function beginRound(s: SgpState, round: number): void {
  const drawn = shuffle(s.pool).slice(0, dessertDraw(s.order.length, round));
  s.round = round;
  s.turn = 1;
  s.picks = {};
  s.reveal = {};
  s.queue = [];
  s.pending = null;
  s.misoThisTurn = [];
  s.uramakiPlaces = 0;
  s.deck = shuffle([...s.base, ...drawn]);
  s.hands = {};
  for (const p of s.order) {
    s.hands[p] = s.deck.splice(0, s.handSize);
    s.tableau[p] = [];
    s.immediate[p] = 0;
  }
  addLog(s, `Round ${round} begins. Each player is dealt ${s.handSize} cards.`);
}

// --- Picks ------------------------------------------------------------------------

// Checks what a card's targets point at. Special orders copy and takeout boxes flip cards from earlier turns.
function checkTargets(s: SgpState, pid: string, card: SgpCard, targets: Targets | undefined): void {
  if (!targets) return;
  if (targets.copyId !== undefined) {
    if (card.kind !== "specialOrder") throw new Error("Only a special order copies a card");
    const target = earlierCards(s, pid).find((e) => e.id === targets.copyId);
    if (!target) throw new Error("A special order can only copy a card you played on an earlier turn");
  }
  if (targets.flipIds && targets.flipIds.length > 0) {
    if (card.kind !== "takeout") throw new Error("Only a takeout box flips cards");
    const seen = new Set<number>();
    for (const id of targets.flipIds) {
      const e = earlierCards(s, pid).find((x) => x.id === id);
      if (!e || e.flipped || seen.has(id)) throw new Error("A takeout box can only flip cards you played on earlier turns");
      seen.add(id);
    }
  }
}

function pick(s: SgpState, pid: string, act: Extract<SgpAction, { type: "pick" }>): void {
  if (s.pending) throw new Error("Waiting for a menu choice to be made");
  if (s.picks[pid]) throw new Error("You've already picked a card this turn");
  const main = s.hands[pid].find((c) => c.id === act.cardId);
  if (!main) throw new Error("That card isn't in your hand");
  checkTargets(s, pid, main, act.targets);

  const bonuses = act.bonuses ?? [];
  const bonusIds = new Set<number>();
  const seconds = new Set<number>([main.id]);
  for (const b of bonuses) {
    if (bonusIds.has(b.id)) throw new Error("Each card can only be used once a turn");
    bonusIds.add(b.id);
    const entry = findPlayed(s, pid, b.id);
    if (b.type === "chopsticks") {
      if (!entry || effOf(entry).kind !== "chopsticks" || entry.flipped || entry.turn >= turnKey(s)) {
        throw new Error("Chopsticks must be in front of you, played on an earlier turn");
      }
      const second = s.hands[pid].find((c) => c.id === b.second);
      if (!second || seconds.has(b.second)) throw new Error("Pick a different card from your hand for the chopsticks");
      seconds.add(b.second);
      checkTargets(s, pid, second, b.targets);
    } else {
      if (!entry || effOf(entry).kind !== "spoon" || entry.flipped || entry.turn >= turnKey(s)) {
        throw new Error("A spoon must be in front of you, played on an earlier turn");
      }
      if (!s.kinds.includes(b.want.kind)) throw new Error("That card isn't in this game");
      checkTargets(s, pid, { id: -1, kind: b.want.kind }, b.targets);
    }
  }

  s.picks[pid] = { cardId: main.id, targets: act.targets, bonuses: bonuses.length ? bonuses : undefined } as Pick;
  if (s.order.every((p) => s.picks[p])) resolveTurn(s);
}

// --- Resolving a turn -------------------------------------------------------------

function resolveTurn(s: SgpState): void {
  const plays: Step[] = [];
  const chops: Step[] = [];
  const spoons: Step[] = [];
  s.reveal = {};
  for (const pid of s.order) {
    const pk = s.picks[pid];
    const card = takeFromHand(s, pid, pk.cardId);
    s.reveal[pid] = [];
    plays.push({ t: "play", pid, card, targets: pk.targets });
    for (const b of pk.bonuses ?? []) {
      if (b.type === "chopsticks") chops.push({ t: "chop", pid, id: b.id, second: b.second, targets: b.targets });
      else spoons.push({ t: "spoon", pid, id: b.id, want: b.want, targets: b.targets });
    }
  }
  s.picks = {};
  s.queue = [...plays, ...chops, ...spoons];
  runQueue(s);
}

// Works through the queue until it's empty or a menu needs a choice.
function runQueue(s: SgpState): void {
  while (s.queue.length > 0) {
    const step = s.queue.shift() as Step;
    if (step.t === "play") {
      if (playCard(s, step.pid, step.card, step.targets)) return;
    } else if (step.t === "chop") {
      applyChopsticks(s, step.pid, step.id, step.second, step.targets);
    } else {
      applySpoon(s, step.pid, step.id, step.want, step.targets);
    }
  }
  finishTurn(s);
}

// Plays a card now. Returns true when a menu is waiting for its player's choice.
function playCard(s: SgpState, pid: string, card: SgpCard, targets?: Targets): boolean {
  const who = name(s, pid);
  if (!s.reveal[pid]) s.reveal[pid] = [];
  s.reveal[pid].push({ kind: card.kind, v: card.v });
  if (card.kind === "menu") {
    const options = s.deck.splice(0, Math.min(4, s.deck.length));
    if (options.length === 0) {
      addLog(s, `${who} plays a menu, but the deck is empty.`);
      return false;
    }
    s.pending = { pid, options };
    addLog(s, `${who} plays a menu and looks at ${options.length} cards.`);
    return true;
  }
  if (card.kind === "takeout") {
    const ids = targets?.flipIds ?? [];
    let flipped = 0;
    for (const id of ids) {
      const e = findPlayed(s, pid, id);
      if (e && !e.flipped && e.turn < turnKey(s)) {
        e.flipped = true;
        flipped++;
      }
    }
    addLog(s, `${who} plays a takeout box and flips ${flipped} earlier card${flipped === 1 ? "" : "s"}.`);
    return false;
  }
  if (card.kind === "specialOrder") {
    const target = targets?.copyId !== undefined ? findPlayed(s, pid, targets.copyId) : undefined;
    if (!target || target.turn >= turnKey(s)) {
      addLog(s, `${who}'s special order has nothing to copy, so it's discarded.`);
      return false;
    }
    const copied = effOf(target);
    const entry: Played = { id: card.id, card, as: copied, turn: turnKey(s) };
    if (target.flipped) entry.flipped = true;
    place(s, pid, entry);
    addLog(s, `${who} plays a special order copying ${label(copied.kind, copied.v)}.`);
    return false;
  }
  place(s, pid, { id: card.id, card, turn: turnKey(s) });
  addLog(s, `${who} plays ${label(card.kind, card.v)}.`);
  return false;
}

// Puts a card in front of a player, applying the placement rules: nigiri go on wasabi, miso is tracked for the turn.
function place(s: SgpState, pid: string, entry: Played): void {
  const eff = effOf(entry);
  if (entry.card.kind === "specialOrder" && isDessert(eff.kind)) {
    // A special order that copies a dessert is set aside now and scored at game end.
    s.aside[pid].push(entry);
    return;
  }
  if (eff.kind === "nigiri") {
    const wasabi = s.tableau[pid].find((e) => effOf(e).kind === "wasabi" && !e.covered && !e.flipped);
    if (wasabi) {
      wasabi.covered = true;
      entry.wasabiId = wasabi.id;
    }
  }
  if (eff.kind === "miso") s.misoThisTurn.push(entry.id);
  s.tableau[pid].push(entry);
}

function applyChopsticks(s: SgpState, pid: string, id: number, secondId: number, targets?: Targets): void {
  const list = s.tableau[pid] ?? [];
  const at = list.findIndex((e) => e.id === id);
  const entry = at >= 0 ? list[at] : undefined;
  const second = s.hands[pid].find((c) => c.id === secondId);
  if (!entry || effOf(entry).kind !== "chopsticks" || entry.flipped || entry.turn >= turnKey(s) || !second) {
    addLog(s, `${name(s, pid)}'s chopsticks can't be used right now.`);
    return;
  }
  list.splice(at, 1);
  s.hands[pid].push(entry.card); // the chopsticks go back into the hand, to be passed on
  takeFromHand(s, pid, second.id);
  s.queue.unshift({ t: "play", pid, card: second, targets });
  addLog(s, `${name(s, pid)} calls chopsticks!`);
}

function applySpoon(s: SgpState, pid: string, id: number, want: Want, targets?: Targets): void {
  const list = s.tableau[pid] ?? [];
  const at = list.findIndex((e) => e.id === id);
  const entry = at >= 0 ? list[at] : undefined;
  if (!entry || effOf(entry).kind !== "spoon" || entry.flipped || entry.turn >= turnKey(s)) {
    addLog(s, `${name(s, pid)}'s spoon can't be used right now.`);
    return;
  }
  list.splice(at, 1);
  const n = s.order.length;
  const i = s.order.indexOf(pid);
  // The first player to the left (the next seat along the pass) who holds the card gives it up.
  for (let k = 1; k < n; k++) {
    const victim = s.order[(i + k) % n];
    const hand = s.hands[victim];
    const found = hand.findIndex((c) => matches(c, want));
    if (found >= 0) {
      const [card] = hand.splice(found, 1);
      hand.push(entry.card); // the spoon goes into the victim's hand
      s.queue.unshift({ t: "play", pid, card, targets });
      addLog(s, `${name(s, pid)} takes ${label(card.kind, card.v)} from ${name(s, victim)} with a spoon!`);
      return;
    }
  }
  addLog(s, `${name(s, pid)} asks for ${label(want.kind, want.v)}, but no one has it. The spoon is discarded.`);
}

function menuPick(s: SgpState, pid: string, act: Extract<SgpAction, { type: "menuPick" }>): void {
  if (!s.pending) throw new Error("No menu is waiting for a choice");
  if (s.pending.pid !== pid) throw new Error("Only the player who played the menu can choose from it");
  const options = s.pending.options;
  const card = options.find((c) => c.id === act.cardId);
  if (!card) throw new Error("Choose one of the menu cards");
  if (card.kind === "menu") throw new Error("You can't choose another menu");
  checkTargets(s, pid, card, act.targets);
  s.deck = shuffle([...s.deck, ...options.filter((c) => c.id !== card.id)]);
  s.pending = null;
  s.queue.unshift({ t: "play", pid, card, targets: act.targets });
  runQueue(s);
}

// After every card is resolved: discard miso if there was more than one, settle uramaki, pass the hands.
function finishTurn(s: SgpState): void {
  if (s.misoThisTurn.length > 1) {
    for (const pid of s.order) s.tableau[pid] = s.tableau[pid].filter((e) => !s.misoThisTurn.includes(e.id));
    addLog(s, "Two or more miso soups were played this turn, so they're all discarded.");
  }
  s.misoThisTurn = [];
  settleUramaki(s);

  const n = s.order.length;
  const next: Record<string, SgpCard[]> = {};
  s.order.forEach((pid, i) => {
    next[s.order[(i + 1) % n]] = s.hands[pid];
  });
  s.hands = next;

  s.turn += 1;
  if (s.turn > s.handSize) endRound(s);
}

// --- Uramaki ----------------------------------------------------------------------

// Icons from uramaki still in front of a player (flipped cards no longer count).
function uramakiIcons(s: SgpState, pid: string): number {
  return (s.tableau[pid] ?? []).reduce((sum, e) => {
    if (e.flipped) return sum;
    const eff = effOf(e);
    return sum + (eff.kind === "uramaki" ? iconsOf(eff.kind, eff.v) : 0);
  }, 0);
}

// Players who reached 10 icons this turn take the next places. Ties share a place and skip the next.
function settleUramaki(s: SgpState): void {
  let k = s.uramakiPlaces;
  let candidates = s.order
    .filter((p) => uramakiIcons(s, p) >= 10)
    .sort((a, b) => uramakiIcons(s, b) - uramakiIcons(s, a));
  while (candidates.length > 0 && k < URAMAKI_PLACES.length) {
    const top = uramakiIcons(s, candidates[0]);
    const group = candidates.filter((p) => uramakiIcons(s, p) === top);
    candidates = candidates.filter((p) => !group.includes(p));
    for (const p of group) {
      s.immediate[p] += URAMAKI_PLACES[k];
      // Scored uramaki are discarded. Flipped cards stay, worth 2 points at round end.
      s.tableau[p] = s.tableau[p].filter((e) => e.flipped || effOf(e).kind !== "uramaki");
      addLog(s, `${name(s, p)} gets ${URAMAKI_PLACES[k]} points for uramaki.`);
    }
    k += group.length > 1 ? 2 : 1;
  }
  s.uramakiPlaces = k;
}

// At round end, the player with the most uramaki takes the next unclaimed place. Ties all score it.
function settleRoundUramaki(s: SgpState): void {
  const k = s.uramakiPlaces;
  if (k >= URAMAKI_PLACES.length) return;
  const most = Math.max(0, ...s.order.map((p) => uramakiIcons(s, p)));
  if (most <= 0) return;
  for (const p of s.order) {
    if (uramakiIcons(s, p) === most) {
      s.immediate[p] += URAMAKI_PLACES[k];
      addLog(s, `${name(s, p)} has the most uramaki and scores ${URAMAKI_PLACES[k]} points.`);
    }
  }
  s.uramakiPlaces = k + 1;
}

// --- Scoring ----------------------------------------------------------------------

// Awards values to the players with the highest distinct counts (ties share a place; a place needs a count above 0).
function rankAward(counts: Record<string, number>, values: number[]): Record<string, number> {
  const out: Record<string, number> = {};
  const levels = Array.from(new Set(Object.values(counts).filter((c) => c > 0))).sort((a, b) => b - a);
  levels.slice(0, values.length).forEach((level, i) => {
    for (const p of Object.keys(counts)) if (counts[p] === level) out[p] = (out[p] ?? 0) + values[i];
  });
  return out;
}

const allSame = (values: number[]) => values.every((v) => v === values[0]);

function onigiriPoints(shapes: string[]): number {
  const left: Record<string, number> = {};
  for (const sh of shapes) left[sh] = (left[sh] ?? 0) + 1;
  let total = 0;
  for (;;) {
    const have = Object.keys(left).filter((k) => left[k] > 0);
    if (have.length === 0) break;
    total += ONIGIRI_SET[have.length];
    for (const k of have) left[k]--;
  }
  return total;
}

// Scores the round for every player. Desserts and uramaki placings are handled elsewhere.
export function scoreRound(s: SgpState): Record<string, number> {
  const order = s.order;
  const live = (p: string) => s.tableau[p].filter((e) => !e.flipped);
  const count = (p: string, kind: Kind) => live(p).filter((e) => effOf(e).kind === kind).length;
  const pts: Record<string, number> = {};
  for (const p of order) pts[p] = s.immediate[p] ?? 0;

  // Flipped cards are worth 2 each.
  for (const p of order) pts[p] += 2 * s.tableau[p].filter((e) => e.flipped).length;

  // Cards that score on their own.
  for (const p of order) {
    let total = 0;
    for (const e of live(p)) {
      const eff = effOf(e);
      if (eff.kind === "nigiri") total += (NIGIRI_VALUE[eff.v ?? "egg"] ?? 0) * (e.wasabiId !== undefined ? 3 : 1);
      if (eff.kind === "miso") total += MISO_POINTS;
    }
    const tempura = count(p, "tempura");
    const sashimi = count(p, "sashimi");
    const tofu = count(p, "tofu");
    const eel = count(p, "eel");
    total += Math.floor(tempura / 2) * 5;
    total += Math.floor(sashimi / 3) * 10;
    total += tofu === 1 ? 2 : tofu === 2 ? 6 : 0;
    total += DUMPLING_POINTS[Math.min(count(p, "dumpling"), 5)];
    total += eel === 1 ? -3 : eel >= 2 ? 7 : 0;
    const shapes = live(p)
      .filter((e) => effOf(e).kind === "onigiri")
      .map((e) => effOf(e).v ?? "");
    total += onigiriPoints(shapes);

    // Edamame: 1 per opponent with edamame, up to 4 each. Worth nothing if only you have any.
    const withEdamame = order.filter((q) => count(q, "edamame") > 0).length;
    const edamame = count(p, "edamame");
    if (edamame > 0 && withEdamame > 1) total += Math.min(4, withEdamame - 1) * edamame;

    // Tea: 1 per card in your largest colour set.
    const colours: Record<string, number> = {};
    for (const e of live(p)) {
      const c = COLOR[effOf(e).kind];
      colours[c] = (colours[c] ?? 0) + 1;
    }
    const largest = Math.max(0, ...Object.values(colours));
    total += largest * count(p, "tea");
    pts[p] += total;
  }

  // Maki rolls: most and second most (by icons). Temaki: most, and fewest loses points.
  const makiIcons = (p: string) =>
    live(p).reduce((sum, e) => {
      const eff = effOf(e);
      return sum + (eff.kind === "maki" ? iconsOf(eff.kind, eff.v) : 0);
    }, 0);
  const maki = Object.fromEntries(order.map((p) => [p, makiIcons(p)]));
  const makiAward = rankAward(maki, order.length <= 5 ? [6, 3] : [6, 4, 2]);
  const temaki = Object.fromEntries(order.map((p) => [p, count(p, "temaki")]));
  const temakiAward = rankAward(temaki, [4]);
  for (const p of order) {
    pts[p] += (makiAward[p] ?? 0) + (temakiAward[p] ?? 0);
  }
  // Everyone tied means no one is "fewest", so no penalty.
  if (order.length > 2 && !allSame(order.map((p) => temaki[p]))) {
    const fewest = Math.min(...order.map((p) => temaki[p]));
    for (const p of order) if (temaki[p] === fewest) pts[p] -= 4;
  }

  // Soy sauce: if you have the most colours, 4 for each soy sauce you played.
  const colourCount = (p: string) => new Set(live(p).map((e) => COLOR[effOf(e).kind])).size;
  const most = Math.max(...order.map(colourCount));
  for (const p of order) {
    const soy = count(p, "soy");
    if (soy > 0 && colourCount(p) === most) pts[p] += 4 * soy;
  }

  // Miso soup is already scored above, and spoons, chopsticks, wasabi and an empty special order score nothing.
  return pts;
}

// Round end: settles the last uramaki place, scores the round, sets desserts aside and clears the table.
function endRound(s: SgpState): void {
  settleRoundUramaki(s);
  const points = scoreRound(s);
  for (const p of s.order) s.totals[p] += points[p];
  s.rounds.push({ round: s.round, points });

  for (const p of s.order) {
    for (const e of s.tableau[p]) {
      if (!e.flipped && isDessert(effOf(e).kind)) {
        s.aside[p].push(e);
        if (e.card.kind !== "specialOrder") s.pool = s.pool.filter((c) => c.id !== e.card.id);
      }
    }
    s.tableau[p] = [];
  }
  addLog(s, `Round ${s.round} is over.`);

  if (s.round < ROUNDS) beginRound(s, s.round + 1);
  else endGame(s);
}

// Game end: desserts are scored, then the winner is the highest total (ties: most desserts).
function endGame(s: SgpState): void {
  s.done = true;
  const order = s.order;
  const desserts: Record<string, number> = Object.fromEntries(order.map((p) => [p, 0]));
  const countOf = (p: string, kind: Kind, v?: string) =>
    s.aside[p].filter((e) => effOf(e).kind === kind && (v === undefined || effOf(e).v === v)).length;

  const pudding = Object.fromEntries(order.map((p) => [p, countOf(p, "pudding")]));
  const puddingAward = rankAward(pudding, [6]);
  for (const p of order) desserts[p] += puddingAward[p] ?? 0;
  if (order.length > 2 && !allSame(order.map((p) => pudding[p]))) {
    const fewest = Math.min(...order.map((p) => pudding[p]));
    for (const p of order) if (pudding[p] === fewest) desserts[p] -= 6;
  }

  for (const p of order) {
    desserts[p] += Math.floor(countOf(p, "greenTea") / 4) * 12;
    const icons = fruitIcons(s.aside[p]);
    for (const f of FRUITS) desserts[p] += FRUIT_POINTS[Math.min(icons[f] ?? 0, 5)];
  }

  for (const p of order) s.totals[p] += desserts[p];
  s.dessertScores = desserts;
  addLog(s, "The game is over.");
}

// Fruit icons per type among a player's kept desserts. Each fruit card shows two icons.
export function fruitIcons(entries: Played[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries) {
    const eff = effOf(e);
    if (eff.kind !== "fruit") continue;
    for (const f of fruitsOf(eff.v)) out[f] = (out[f] ?? 0) + 1;
  }
  return out;
}

// Players with the highest total win. Ties are broken by the most desserts.
export function winnersOf(s: SgpState): string[] {
  const best = Math.max(...s.order.map((p) => s.totals[p]));
  const tied = s.order.filter((p) => s.totals[p] === best);
  const desserts = (p: string) => s.aside[p].length;
  const most = Math.max(...tied.map(desserts));
  return tied.filter((p) => desserts(p) === most);
}
