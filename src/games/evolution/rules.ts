import { GameDoc } from "../../types";
import {
  AopAction,
  AopState,
  Card,
  EventCard,
  EnvReport,
  EventKey,
  FeedOption,
  LogKind,
  PlayerState,
  Recap,
  ScoreRow,
  Species,
  TraitGroup,
  TraitKey,
  WeatherFx,
} from "./types";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
const LOG_LIMIT = 150;
const MAX_SPECIES = 20; // species boards in the box

// f: the plant food the card adds when chosen as a food card.
// sun / snow: weather icons on the card, counted when it is revealed as a food card.
// pre: acts before the food cards are revealed.
export const TRAITS: Record<
  TraitKey,
  { n: string; c: TraitGroup; f: number; sun?: number; snow?: number; pre?: boolean; d: string }
> = {
  ambush: { n: "Ambush", c: "carn", f: -3, sun: 3, d: "Ignores Warning Call when attacking, and one defensive trait of a Migratory species." },
  burrowing: { n: "Burrowing", c: "clim", f: 5, sun: 3, d: "Can only be attacked while it is hungry. Prevents 1 heat or cold loss." },
  carnivore: { n: "Carnivore", c: "carn", f: 1, sun: 2, d: "Attacks smaller species for meat. Can never take plant food." },
  climbing: { n: "Climbing", c: "def", f: 5, d: "Only a Carnivore with Climbing can attack it." },
  cooperation: { n: "Cooperation", c: "eat", f: 0, d: "Each time it takes food, your species to its right takes 1 food from the same source." },
  herding: { n: "Defensive Herding", c: "clim", f: 5, sun: 1, d: "Only a Carnivore with a larger Population can attack it. Prevents 1 cold loss." },
  fat: { n: "Fat Tissue", c: "eat", f: 5, pre: true, d: "Can eat when full, storing food here up to its Body Size. It moves to the board before food is revealed." },
  fertile: { n: "Fertile", c: "other", f: 7, pre: true, d: "Before food is revealed, gains 1 Population if the Watering Hole has food." },
  foraging: { n: "Foraging", c: "eat", f: 7, d: "Gets 1 extra plant food whenever it takes plant food." },
  hardshell: { n: "Hard Shell", c: "def", f: 1, d: "Counts as 4 Body Size larger when a Carnivore tries to attack it." },
  horns: { n: "Horns", c: "def", f: 5, d: "A Carnivore that attacks it loses 1 Population before eating." },
  intelligence: { n: "Intelligence", c: "eat", f: -2, d: "Discard cards on your feeding turn. Carnivore: ignore 1 defence per card. Otherwise: take 2 plant food from the bank per card." },
  longneck: { n: "Long Neck", c: "eat", f: 9, pre: true, d: "Before food is revealed, takes 1 plant food from the bank." },
  pack: { n: "Pack Hunting", c: "carn", f: 3, d: "Adds its Population to its Body Size when attacking." },
  scavenger: { n: "Scavenger", c: "eat", f: 2, d: "Takes 1 meat from the bank after any Carnivore attack." },
  symbiosis: { n: "Symbiosis", c: "def", f: 1, d: "Cannot be attacked while your species to its right has a larger Body Size." },
  warning: { n: "Warning Call", c: "def", f: 1, d: "Your species next to it can only be attacked by a Carnivore with Ambush." },
  // Climate traits
  frills: { n: "Cooling Frills", c: "clim", f: 9, sun: 2, d: "Counts as 2 Body Size larger when a Carnivore tries to attack it. Prevents 3 heat loss." },
  fur: { n: "Heavy Fur", c: "clim", f: 6, snow: 1, d: "Prevents 4 cold loss. Heat losses are 1 higher." },
  hibernation: { n: "Hibernation", c: "clim", f: -3, snow: 3, d: "Up to 2 unfed Population don't count as hungry. Prevents 1 cold loss." },
  migratory: { n: "Migratory", c: "clim", f: 5, snow: 3, d: "After feeding, takes 2 plant food from the bank if the Watering Hole is empty. Prevents 1 heat/cold loss." },
  mud: { n: "Mud Wallowing", c: "clim", f: 7, sun: 3, d: "A Carnivore must discard a card to attack it. Prevents 1 heat loss." },
  nocturnal: { n: "Nocturnal", c: "clim", f: -1, sun: 3, d: "Before your feeding turns, takes 1 plant food if no Carnivore could attack it. Prevents 1 heat loss." },
};
export const TRAIT_KEYS = Object.keys(TRAITS) as TraitKey[];

// --- Climate data ----------------------------------------------------------------

export const suns = (t: TraitKey) => TRAITS[t].sun ?? 0;
export const snows = (t: TraitKey) => TRAITS[t].snow ?? 0;

// The Climate Board's track, coldest to hottest. `loss` Population is lost by species
// whose Body Size is within `sizes`. `food` is the plant food the space adds or removes
// each round: [2-3 player side, 4-6 player side]. Cool and Warm have no weather losses.
export interface Zone extends WeatherFx {
  n: string;
  food: [number, number];
}
export const ZONES: Zone[] = [
  { n: "Ice Age", kind: "cold", loss: 4, sizes: [1, 6], food: [-15, -30] },
  { n: "Freezing", kind: "cold", loss: 2, sizes: [1, 4], food: [-8, -16] },
  { n: "Cold", kind: "cold", loss: 1, sizes: [1, 2], food: [-4, -8] },
  { n: "Cool", kind: null, loss: 0, sizes: [0, 0], food: [-2, -4] },
  { n: "Temperate", kind: null, loss: 0, sizes: [0, 0], food: [0, 0] },
  { n: "Warm", kind: null, loss: 0, sizes: [0, 0], food: [2, 4] },
  { n: "Tropical", kind: "heat", loss: 1, sizes: [5, 6], food: [6, 12] },
  { n: "Hot", kind: "heat", loss: 2, sizes: [3, 6], food: [3, 6] },
  { n: "Scorching", kind: "heat", loss: 4, sizes: [1, 6], food: [-10, -20] },
];
const [ICE_AGE, FREEZING, COLD, COOL, TEMP, , TROPICAL, HOT, SCORCHING] = ZONES.map((_, i) => i);
export const TEMPERATE = TEMP;

// How much each trait reduces heat and cold losses.
const HEAT_GUARD: Partial<Record<TraitKey, number>> = { burrowing: 1, frills: 3, migratory: 1, mud: 1, nocturnal: 1 };
const COLD_GUARD: Partial<Record<TraitKey, number>> = { burrowing: 1, herding: 1, fur: 4, hibernation: 1, migratory: 1 };

export const EVENTS: Record<EventKey, { n: string; d: string }> = {
  coldSnap: { n: "Cold Snap", d: "This round, the card's cold and plant food replace the space's." },
  heatWave: { n: "Heat Wave", d: "This round, the card's heat and plant food replace the space's." },
  thaw: { n: "Glacial Thaw", d: "Add 3 suns to next round's climate movement." },
  desert: { n: "Desertification", d: "No plant food is added this round. Every species larger than Body Size 1 loses 1 Body Size." },
  meteor: { n: "Meteorite", d: "No plant food is added this round, or for the rest of the game." },
  wildfire: { n: "Wildfire", d: "Species without Burrowing lose 1 Population. This round's plant food is added after feeding." },
  volcano: { n: "Volcanic Eruption", d: "After feeding, the climate marker moves to the space shown." },
};

// 15 cards per deck, built from the printed cards we know: [card, count]. Cold events sit
// on the cold side of the track, hot events on the hot side.
type EventSpec = Omit<EventCard, "id" | "deck">;
const COLD_SNAP: EventSpec = { e: "coldSnap", zone: COOL, fx: { kind: "cold", loss: 2, sizes: [1, 1], food: -5 } };
const HEAT_WAVE: EventSpec = { e: "heatWave", zone: ICE_AGE, fx: { kind: "heat", loss: 2, sizes: [4, 6], food: 10 } };
const EVENT_DECKS: Record<"hot" | "cold", [EventSpec, number][]> = {
  cold: [
    [COLD_SNAP, 4],
    [HEAT_WAVE, 4],
    [{ e: "thaw", zone: FREEZING }, 4],
    [{ e: "volcano", zone: COOL, to: COLD }, 3],
  ],
  hot: [
    [{ e: "desert", zone: HOT }, 7],
    [{ e: "wildfire", zone: TROPICAL }, 7],
    [{ e: "meteor", zone: SCORCHING }, 1],
  ],
};

// Trait cards set aside before play, by player count.
const SET_ASIDE: Record<number, number> = { 2: 88, 3: 60, 4: 30, 5: 0, 6: 0 };
export const setAside = (players: number) => SET_ASIDE[players] ?? 0;

const SYLLABLES = ["ba", "bor", "ka", "li", "mu", "zon", "tri", "ga", "pel", "dor", "vi", "snu", "rux", "tal", "mo",
  "ke", "fen", "gru", "po", "ish", "ul", "nak", "ree", "zib", "to", "wim", "yar", "ex", "quo", "lum"];

// --- Small helpers -----------------------------------------------------------------

export const has = (sp: Species, k: TraitKey) => sp.traits.some((c) => c.t === k);
export const isCarn = (sp: Species) => has(sp, "carnivore");
// Unfed Population that counts as hungry: Hibernation lets up to 2 of it go without.
export const hungryPop = (sp: Species) => Math.max(0, sp.pop - sp.food - (has(sp, "hibernation") ? 2 : 0));
export const hungry = (sp: Species) => hungryPop(sp) > 0;
// How much more food a species can take: hungry Population plus Fat Tissue space.
export function room(sp: Species): number {
  if (sp.pop <= 0) return 0;
  return Math.max(0, sp.pop - sp.food) + (has(sp, "fat") ? Math.max(0, sp.body - sp.fat) : 0);
}

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function speciesName(): string {
  const k = 2 + (Math.random() < 0.35 ? 1 : 0);
  let s = "";
  for (let i = 0; i < k; i++) s += SYLLABLES[Math.floor(Math.random() * SYLLABLES.length)];
  return s[0].toUpperCase() + s.slice(1);
}

function newSpecies(s: AopState): Species {
  return { id: s.uid++, name: speciesName(), pop: 1, body: 1, food: 0, fat: 0, traits: [] };
}

function log(s: AopState, text: string, kind: LogKind = "") {
  s.log.push({ text, kind });
  if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
}
const lab = (id: string, sp: Species) => `{${id}}'s ${sp.name}`;
// Seats in turn order, starting with the first player.
const fromFirst = (s: AopState) => s.order.map((_, k) => s.order[(s.first + k) % s.order.length]);

export function findSpecies(s: AopState, speciesId: number): { owner: string; si: number } | null {
  for (const owner of s.order) {
    const si = s.players[owner].species.findIndex((sp) => sp.id === speciesId);
    if (si >= 0) return { owner, si };
  }
  return null;
}

// --- Reducer ---------------------------------------------------------------------

// Applies one action. Throws an Error for invalid actions; the caller discards the result.
export function reduce(game: GameDoc<AopState>, action: unknown, playerId: string): GameDoc<AopState> {
  const act = parseAction(action);
  if (act.type === "start") return start(game, playerId, !!act.quick);

  if (game.status === "finished") throw new Error("The game is over");
  if (game.status !== "started" || !game.state) throw new Error("The game hasn't started");
  const s: AopState = JSON.parse(JSON.stringify(game.state));
  const me = s.players[playerId];
  if (!me) throw new Error("You aren't playing in this game");

  switch (act.type) {
    case "food":
      chooseFood(s, playerId, act.card);
      break;
    case "trait":
      playTrait(s, playerId, act.card, ownSpecies(s, playerId, act.species));
      break;
    case "newSpecies":
      addSpecies(s, playerId, act.card, act.side);
      break;
    case "grow":
      grow(s, playerId, act.card, ownSpecies(s, playerId, act.species), act.what);
      break;
    case "drop":
      dropTrait(s, playerId, ownSpecies(s, playerId, act.species), act.trait);
      break;
    case "donePlaying":
      endPlay(s, playerId);
      break;
    case "eat":
      feed(s, playerId, { k: "plant", si: ownSpecies(s, playerId, act.species) }, [], false);
      break;
    case "intel":
      feed(s, playerId, { k: "intel", si: ownSpecies(s, playerId, act.species) }, [act.card], false);
      break;
    case "attack": {
      const prey = findSpecies(s, act.prey);
      if (!prey) throw new Error("That species is gone");
      feed(
        s,
        playerId,
        { k: "attack", si: ownSpecies(s, playerId, act.species), owner: prey.owner, ti: prey.si },
        act.cards,
        !!act.ignoreHorns,
      );
      break;
    }
    case "pass":
      passFeed(s, playerId);
      break;
    case "continue":
      carryOn(s, playerId);
      break;
  }
  return { ...game, status: s.phase === "over" ? "finished" : "started", state: s };
}

function ownSpecies(s: AopState, playerId: string, speciesId: number): number {
  const si = s.players[playerId].species.findIndex((sp) => sp.id === speciesId);
  if (si < 0) throw new Error("That isn't one of your species");
  return si;
}

// Checks the shape of an incoming action and returns it typed. Throws a clear error otherwise.
export function parseAction(action: unknown): AopAction {
  if (typeof action !== "object" || action === null) throw new Error("Malformed action");
  const a = action as Record<string, unknown>;
  const int = (field: string): number => {
    if (!Number.isInteger(a[field])) throw new Error(`Action "${String(a.type)}" needs "${field}" as a whole number`);
    return a[field] as number;
  };
  switch (a.type) {
    case "start":
      return { type: "start", quick: a.quick === true };
    case "food":
      return { type: "food", card: int("card") };
    case "trait":
      return { type: "trait", card: int("card"), species: int("species") };
    case "newSpecies":
      if (a.side !== "L" && a.side !== "R") throw new Error('Action "newSpecies" needs "side" as "L" or "R"');
      return { type: "newSpecies", card: int("card"), side: a.side };
    case "grow":
      if (a.what !== "pop" && a.what !== "body") throw new Error('Action "grow" needs "what" as "pop" or "body"');
      return { type: "grow", card: int("card"), species: int("species"), what: a.what };
    case "drop":
      return { type: "drop", species: int("species"), trait: int("trait") };
    case "eat":
      return { type: "eat", species: int("species") };
    case "intel":
      return { type: "intel", species: int("species"), card: int("card") };
    case "attack": {
      const cards = a.cards ?? [];
      if (!Array.isArray(cards) || !cards.every((c) => Number.isInteger(c))) {
        throw new Error('Action "attack" needs "cards" as a list of card ids');
      }
      return { type: "attack", species: int("species"), prey: int("prey"), cards, ignoreHorns: a.ignoreHorns === true };
    }
    case "donePlaying":
    case "pass":
    case "continue":
      return { type: a.type };
    default:
      throw new Error(`Unknown action type: ${String(a.type)}`);
  }
}

// --- Setup and rounds ------------------------------------------------------------

function start(game: GameDoc<AopState>, playerId: string, quick: boolean): GameDoc<AopState> {
  if (game.status !== "waiting") throw new Error("The game has already started");
  if (playerId !== game.createdBy) throw new Error("Only the host can start the game");
  const n = game.players.length;
  if (n < MIN_PLAYERS) throw new Error(`Need at least ${MIN_PLAYERS} players to start`);
  if (n > MAX_PLAYERS) throw new Error(`At most ${MAX_PLAYERS} players can play`);

  const s: AopState = {
    order: game.players.map((p) => p.id),
    players: {},
    deck: [],
    discard: [],
    wh: 0,
    first: Math.floor(Math.random() * n),
    turn: 0,
    passStreak: 0,
    round: 0,
    phase: "food",
    finalRound: false,
    endNext: false,
    maxTraits: n === 2 ? 3 : 4,
    quick: n === 6 || quick,
    revealed: [],
    log: [],
    uid: 1,
    result: null,
    climate: TEMPERATE,
    bigBoard: n >= 4,
    events: [],
    eventDecks: { hot: [], cold: [] },
    eventDiscard: [],
    thaw: 0,
    meteor: false,
    pendingFood: 0,
    volcano: null,
    env: null,
    ready: [],
    fallen: [],
    recap: null,
    bankStart: {},
  };
  for (const t of TRAIT_KEYS) {
    const count = t === "carnivore" ? 17 : 7;
    for (let i = 0; i < count; i++) s.deck.push({ id: s.uid++, t });
  }
  shuffle(s.deck);
  const aside = setAside(n);
  s.deck.splice(0, aside);
  for (const deck of ["cold", "hot"] as const) {
    for (const [spec, count] of EVENT_DECKS[deck]) {
      for (let i = 0; i < count; i++) s.eventDecks[deck].push({ ...JSON.parse(JSON.stringify(spec)), id: s.uid++, deck });
    }
    shuffle(s.eventDecks[deck]);
  }
  for (const id of s.order) {
    s.players[id] = { species: [], hand: [], screen: 0, foodCard: null, done: false, acted: false };
  }
  log(s, `{${s.order[s.first]}} is randomly chosen as first player.`);
  if (aside) log(s, `${aside} trait cards are set aside for ${n} players.`);
  log(s, `Each species holds at most ${s.maxTraits} traits. The climate starts Temperate.`);
  if (s.quick) log(s, "Quick play: everyone plays cards at the same time.");
  for (const deck of ["cold", "hot"] as const) drawEvent(s, deck, false);
  startRound(s);
  return { ...game, status: "started", state: s };
}

function refill(s: AopState) {
  s.deck = shuffle(s.discard);
  s.discard = [];
  log(s, "The draw deck ran out. The discard pile is shuffled into a new draw deck.", "warn");
}

// Returns true if the draw deck ran out while drawing.
function drawCards(s: AopState, pl: PlayerState, k: number): boolean {
  let ran = false;
  for (let i = 0; i < k; i++) {
    if (!s.deck.length && s.discard.length) refill(s);
    if (!s.deck.length) break;
    pl.hand.push(s.deck.pop()!);
    if (!s.deck.length) {
      ran = true;
      if (s.discard.length) refill(s);
    }
  }
  return ran;
}

// Reveals the next event of a deck into its zone, reshuffling that deck's discards if needed.
function drawEvent(s: AopState, deck: "hot" | "cold", fresh: boolean) {
  if (!s.eventDecks[deck].length) {
    s.eventDecks[deck] = shuffle(s.eventDiscard.filter((c) => c.deck === deck));
    s.eventDiscard = s.eventDiscard.filter((c) => c.deck !== deck);
  }
  const card = s.eventDecks[deck].pop();
  if (!card) return;
  s.events.push({ card, fresh });
  log(s, `Event revealed in ${ZONES[card.zone].n}: ${eventName(card)}.`);
}

export const fxText = (fx: WeatherFx) => {
  if (!fx.kind) return "no weather losses";
  const [lo, hi] = fx.sizes;
  const sizes = lo === 1 && hi === 6 ? "every Body Size" : lo === hi ? `Body Size ${lo}` : `Body Size ${lo}–${hi}`;
  return `${sizes} loses ${fx.loss} to the ${fx.kind}`;
};

export const eventName = (c: EventCard) =>
  `${EVENTS[c.e].n}${c.to !== undefined ? ` (to ${ZONES[c.to].n})` : ""}${c.fx ? ` (${fxText(c.fx)}, ${signed(c.fx.food)} food)` : ""}`;

function startRound(s: AopState) {
  s.round++;
  s.revealed = [];
  s.passStreak = 0;
  s.fallen = [];
  s.recap = null;
  s.ready = [];
  for (const ev of s.events) ev.fresh = false;
  if (s.endNext) {
    s.finalRound = true;
    s.endNext = false;
  }
  log(s, `Round ${s.round}`, "head");
  for (const id of fromFirst(s)) {
    const pl = s.players[id];
    if (!pl.species.length) {
      const sp = newSpecies(s);
      pl.species.push(sp);
      log(s, `{${id}} gets a new species, the ${sp.name}.`);
    }
  }
  for (const id of fromFirst(s)) {
    const pl = s.players[id];
    if (drawCards(s, pl, 4 + pl.species.length)) s.finalRound = true;
  }
  for (const id of s.order) Object.assign(s.players[id], { foodCard: null, done: false, acted: false });
  s.bankStart = Object.fromEntries(s.order.map((id) => [id, s.players[id].screen]));
  if (s.finalRound) log(s, "This is the final round.", "warn");
  s.phase = "food";
  s.turn = s.first;
}

function takeCard(pl: PlayerState, id: number): Card | null {
  const i = pl.hand.findIndex((c) => c.id === id);
  return i < 0 ? null : pl.hand.splice(i, 1)[0];
}

function chooseFood(s: AopState, id: string, cardId: number) {
  const pl = s.players[id];
  if (s.phase !== "food") throw new Error("It isn't time to choose a food card");
  if (pl.foodCard) throw new Error("You already placed your food card");
  const c = takeCard(pl, cardId);
  if (!c) throw new Error("That card isn't in your hand");
  pl.foodCard = c;
  log(s, `{${id}} places a food card on the Watering Hole.`);
  if (s.order.every((o) => s.players[o].foodCard || !s.players[o].hand.length)) startPlay(s);
}

function startPlay(s: AopState) {
  s.phase = "play";
  s.turn = s.first;
  for (const id of s.order) s.players[id].done = false;
  log(s, s.quick ? "Everyone plays cards." : `Play cards, starting with {${s.order[s.first]}}.`);
}

// --- Play cards ------------------------------------------------------------------

export const playing = (s: AopState, id: string) =>
  s.phase === "play" && !!s.players[id] && !s.players[id].done && (s.quick || s.order[s.turn] === id);
const totalSpecies = (s: AopState) => s.order.reduce((a, id) => a + s.players[id].species.length, 0);
export const canNewSpecies = (s: AopState) => totalSpecies(s) < MAX_SPECIES;

export function canTrait(s: AopState, id: string, si: number, t: TraitKey): boolean {
  const sp = s.players[id].species[si];
  return !!sp && sp.traits.length < s.maxTraits && !has(sp, t);
}

function requirePlaying(s: AopState, id: string) {
  if (s.phase !== "play") throw new Error("It isn't time to play cards");
  if (!playing(s, id)) throw new Error(s.players[id].done ? "You're done playing cards this round" : "It's not your turn");
}

function handCard(pl: PlayerState, cardId: number): Card {
  const c = pl.hand.find((x) => x.id === cardId);
  if (!c) throw new Error("That card isn't in your hand");
  return c;
}

function playTrait(s: AopState, id: string, cardId: number, si: number) {
  requirePlaying(s, id);
  const pl = s.players[id];
  const c = handCard(pl, cardId);
  const sp = pl.species[si];
  if (has(sp, c.t)) throw new Error(`The ${sp.name} already has ${TRAITS[c.t].n}`);
  if (sp.traits.length >= s.maxTraits) throw new Error(`A species can have at most ${s.maxTraits} traits`);
  takeCard(pl, cardId);
  sp.traits.push({ id: c.id, t: c.t, hidden: true });
  log(s, `{${id}} plays a face-down trait on the ${sp.name}.`);
}

function addSpecies(s: AopState, id: string, cardId: number, side: "L" | "R") {
  requirePlaying(s, id);
  if (!canNewSpecies(s)) throw new Error("There are no species boards left");
  const pl = s.players[id];
  handCard(pl, cardId);
  const c = takeCard(pl, cardId)!;
  s.discard.push(c);
  const sp = newSpecies(s);
  if (side === "L") pl.species.unshift(sp);
  else pl.species.push(sp);
  log(s, `{${id}} discards ${TRAITS[c.t].n} to evolve a new species, the ${sp.name}, on the ${side === "L" ? "left" : "right"}.`);
}

function grow(s: AopState, id: string, cardId: number, si: number, what: "pop" | "body") {
  requirePlaying(s, id);
  const pl = s.players[id];
  const sp = pl.species[si];
  const label = what === "pop" ? "Population" : "Body Size";
  if (sp[what] >= 6) throw new Error(`${label} can't go above 6`);
  handCard(pl, cardId);
  const c = takeCard(pl, cardId)!;
  s.discard.push(c);
  sp[what]++;
  log(s, `{${id}} discards ${TRAITS[c.t].n}: the ${sp.name} grows to ${label} ${sp[what]}.`);
}

function dropTrait(s: AopState, id: string, si: number, idx: number) {
  requirePlaying(s, id);
  const pl = s.players[id];
  const sp = pl.species[si];
  if (!sp.traits[idx]) throw new Error("That trait isn't there");
  const c = sp.traits.splice(idx, 1)[0];
  s.discard.push({ id: c.id, t: c.t });
  if (c.t === "fat" && sp.fat > 0) {
    pl.screen += sp.fat;
    sp.fat = 0;
  }
  log(s, `{${id}} removes ${TRAITS[c.t].n} from the ${sp.name}.`);
}

function endPlay(s: AopState, id: string) {
  requirePlaying(s, id);
  s.players[id].done = true;
  log(s, `{${id}} is done playing cards.`, "pass");
  if (s.quick) {
    if (s.order.every((o) => s.players[o].done)) reveal(s);
  } else {
    s.turn = (s.turn + 1) % s.order.length;
    if (s.turn === s.first) reveal(s);
  }
}

// --- Food ------------------------------------------------------------------------

function put(sp: Species, a: number) {
  const b = Math.min(a, Math.max(0, sp.pop - sp.food));
  sp.food += b;
  a -= b;
  if (a > 0 && has(sp, "fat")) sp.fat += Math.min(a, sp.body - sp.fat);
}

// One "take" of food, with its Foraging and Cooperation follow-ups. Returns the amount taken.
function take(s: AopState, id: string, si: number, n: number, kind: "plant" | "meat", src: "wh" | "bank", via = ""): number {
  const pl = s.players[id];
  const sp = pl.species[si];
  if (!sp || sp.pop <= 0) return 0;
  if (kind === "plant" && isCarn(sp)) return 0;
  const amt = Math.min(n, room(sp), src === "wh" ? s.wh : Infinity);
  if (amt <= 0) return 0;
  put(sp, amt);
  if (src === "wh") s.wh -= amt;
  let bonus = 0;
  if (kind === "plant" && has(sp, "foraging") && sp.food < sp.pop && (src !== "wh" || s.wh > 0)) {
    put(sp, 1);
    bonus = 1;
    if (src === "wh") s.wh--;
  }
  log(
    s,
    `${via ? via + ": " : ""}${lab(id, sp)} takes ${amt + bonus} ${kind}${src === "bank" ? " from the bank" : ""}${bonus ? " (Foraging +1)" : ""}.`,
    kind,
  );
  if (has(sp, "cooperation") && si + 1 < pl.species.length) take(s, id, si + 1, 1, kind, src, "Cooperation");
  return amt + bonus;
}

function reveal(s: AopState) {
  for (const id of s.order) for (const sp of s.players[id].species) for (const c of sp.traits) c.hidden = false;
  log(s, "All new traits are flipped face-up.");
  for (const id of fromFirst(s)) {
    const pl = s.players[id];
    for (const sp of pl.species) {
      if (has(sp, "fertile") && s.wh > 0 && sp.pop < 6) {
        sp.pop++;
        log(s, `Fertile: ${lab(id, sp)} grows to Population ${sp.pop}.`);
      }
    }
    for (const sp of pl.species) {
      if (has(sp, "fat") && sp.fat > 0) {
        const m = Math.min(sp.fat, sp.pop - sp.food);
        if (m > 0) {
          sp.fat -= m;
          sp.food += m;
          log(s, `Fat Tissue: ${lab(id, sp)} eats ${m} stored food.`);
        }
      }
    }
    pl.species.forEach((sp, si) => {
      if (has(sp, "longneck")) take(s, id, si, 1, "plant", "bank", "Long Neck");
    });
  }
  s.revealed = fromFirst(s)
    .filter((id) => s.players[id].foodCard)
    .map((id) => ({ by: id, t: s.players[id].foodCard!.t }));
  const sum = s.revealed.reduce((a, r) => a + TRAITS[r.t].f, 0);
  for (const id of s.order) {
    const pl = s.players[id];
    if (pl.foodCard) s.discard.push(pl.foodCard);
    pl.foodCard = null;
  }
  log(
    s,
    `Food cards: ${s.revealed.map((r) => `${TRAITS[r.t].n} (${signed(TRAITS[r.t].f)})`).join(", ")}. Total ${signed(sum)}.`,
    "plant",
  );
  modifyEnvironment(s, sum);
  s.phase = "climate";
  s.ready = [];
}

// --- Pauses ----------------------------------------------------------------------

// A player has read the climate or results step. Once everyone has, the game moves on.
function carryOn(s: AopState, id: string) {
  if (s.phase !== "climate" && s.phase !== "results") throw new Error("There's nothing to continue");
  if (s.ready.includes(id)) return;
  s.ready.push(id);
  if (!s.order.every((o) => s.ready.includes(o))) return;
  s.ready = [];
  if (s.phase === "climate") startFeeding(s);
  else {
    s.first = (s.first + 1) % s.order.length;
    startRound(s);
  }
}

function startFeeding(s: AopState) {
  s.phase = "feed";
  s.turn = s.first;
  s.passStreak = 0;
  for (const id of s.order) s.players[id].acted = false;
  log(s, `Feeding starts with {${s.order[s.first]}}.`);
  settleFeed(s);
}

// Takes Population from a species, remembering why if it is the last.
function wound(s: AopState, owner: string, sp: Species, n: number, fate: string) {
  sp.pop -= n;
  trim(s.players[owner], sp);
  if (sp.pop <= 0) sp.fate = fate;
}

export const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

// --- Modify Environment ------------------------------------------------------------

// Population a species loses to the weather, after its traits' protection.
export function weatherLoss(sp: Species, z: WeatherFx): number {
  if (!z.kind) return 0;
  let loss = sp.body >= z.sizes[0] && sp.body <= z.sizes[1] ? z.loss : 0;
  if (z.kind === "heat" && has(sp, "fur")) loss++;
  const guard = z.kind === "heat" ? HEAT_GUARD : COLD_GUARD;
  for (const c of sp.traits) loss -= guard[c.t] ?? 0;
  return Math.max(0, loss);
}

export const zoneFood = (s: AopState, zone: number) => ZONES[zone].food[s.bigBoard ? 1 : 0];

// After the food cards are revealed: move the climate, resolve an event, apply the
// weather and add the round's plant food.
function modifyEnvironment(s: AopState, cardFood: number) {
  const sun = s.revealed.reduce((a, r) => a + suns(r.t), 0) + s.thaw;
  const snow = s.revealed.reduce((a, r) => a + snows(r.t), 0);
  s.thaw = 0;
  const from = s.climate;
  if (sun > snow) s.climate = Math.min(ZONES.length - 1, s.climate + 1);
  else if (snow > sun) s.climate = Math.max(0, s.climate - 1);
  const moved = s.climate === from ? "stays" : s.climate > from ? "warms to" : "cools to";
  log(s, `Climate: ${sun} sun${sun === 1 ? "" : "s"}, ${snow} snowflake${snow === 1 ? "" : "s"}. The climate ${moved} ${ZONES[s.climate].n}.`, "head");

  const space = ZONES[s.climate];
  let fx: WeatherFx = space;
  let fxFood = zoneFood(s, s.climate);
  let label = space.n;
  let noFood = false;
  let wildfire = false;
  const losses: EnvReport["losses"] = [];
  const k = s.events.findIndex((ev) => ev.card.zone === s.climate && !ev.fresh);
  const event = k >= 0 ? s.events.splice(k, 1)[0].card : null;
  if (event) {
    s.eventDiscard.push(event);
    log(s, `Event: ${eventName(event)}. ${EVENTS[event.e].d}`, "warn");
    switch (event.e) {
      case "coldSnap":
      case "heatWave":
        if (event.fx) {
          fx = event.fx;
          fxFood = event.fx.food;
          label = EVENTS[event.e].n;
        }
        break;
      case "thaw":
        s.thaw = 3;
        break;
      case "desert":
        noFood = true;
        for (const id of fromFirst(s)) {
          for (const sp of s.players[id].species) {
            sp.body = Math.max(1, sp.body - 1);
            sp.fat = Math.min(sp.fat, sp.body); // Fat Tissue stores at most the Body Size
          }
        }
        break;
      case "meteor":
        s.meteor = true;
        break;
      case "wildfire":
        wildfire = true;
        for (const id of fromFirst(s)) {
          for (const sp of s.players[id].species) {
            if (has(sp, "burrowing")) continue;
            wound(s, id, sp, 1, "burned in the Wildfire");
            losses.push({ owner: id, name: sp.name, lost: 1, why: "Wildfire" });
            log(s, `Wildfire: ${lab(id, sp)} loses 1 Population.`, "warn");
          }
        }
        break;
      case "volcano":
        s.volcano = event.to ?? s.climate;
        break;
    }
    drawEvent(s, event.deck, true);
  }

  if (fx.kind) {
    for (const id of fromFirst(s)) {
      for (const sp of s.players[id].species) {
        if (sp.pop <= 0) continue;
        const loss = Math.min(sp.pop, weatherLoss(sp, fx));
        if (!loss) continue;
        wound(s, id, sp, loss, `killed by the ${fx.kind}`);
        losses.push({ owner: id, name: sp.name, lost: loss, why: `${label} ${fx.kind}` });
        log(s, `${label}: ${lab(id, sp)} loses ${loss} Population to the ${fx.kind}.`, "warn");
      }
    }
  }
  removeExtinct(s);

  const food = cardFood + fxFood;
  if (fxFood && !s.meteor && !noFood) log(s, `${label}: ${signed(fxFood)} plant food.`, "plant");
  if (s.meteor) log(s, "Meteorite: no plant food is added.", "warn");
  else if (noFood) log(s, "Desertification: no plant food is added this round.", "warn");
  else if (wildfire) {
    s.pendingFood = food;
    log(s, `Wildfire: ${signed(food)} plant food waits until after feeding.`, "warn");
  }
  const before = s.wh;
  if (!s.meteor && !noFood && !wildfire) s.wh = Math.max(0, s.wh + food);
  log(s, `The Watering Hole holds ${s.wh} plant food.`, "plant");
  s.env = {
    suns: sun,
    snows: snow,
    from,
    to: s.climate,
    label,
    event: event ? event.e : null,
    food: fxFood,
    cards: cardFood,
    added: s.wh - before,
    losses,
  };
}

// --- Feeding ---------------------------------------------------------------------

// null if this attack is impossible; otherwise the defensive traits that block it.
export function attackInfo(
  s: AopState,
  hunter: string,
  si: number,
  owner: string,
  ti: number,
): { need: TraitKey[]; mud: boolean; horns: boolean } | null {
  if (hunter === owner && si === ti) return null;
  const a = s.players[hunter].species[si];
  const D = s.players[owner];
  const t = D.species[ti];
  if (!a || !t || t.pop <= 0 || a.pop <= 0) return null;
  const eff = a.body + (has(a, "pack") ? a.pop : 0);
  if (eff <= t.body) return null;
  const need: TraitKey[] = [];
  // Hard Shell (+4) and Cooling Frills (+2): ignore as few of them as the attack needs.
  const shell = has(t, "hardshell") ? 4 : 0;
  const frills = has(t, "frills") ? 2 : 0;
  if (eff <= t.body + shell + frills) {
    if (frills && eff > t.body + shell) need.push("frills");
    else if (shell && eff > t.body + frills) need.push("hardshell");
    else {
      if (shell) need.push("hardshell");
      if (frills) need.push("frills");
    }
  }
  if (has(t, "burrowing") && !hungry(t)) need.push("burrowing");
  if (has(t, "climbing") && !has(a, "climbing")) need.push("climbing");
  if (has(t, "herding") && a.pop <= t.pop) need.push("herding");
  const L = D.species[ti - 1];
  const R = D.species[ti + 1];
  if (has(t, "symbiosis") && R && R.body > t.body) need.push("symbiosis");
  if (!has(a, "ambush") && ((L && has(L, "warning")) || (R && has(R, "warning")))) need.push("warning");
  // Ambush gets past one defensive trait of a Migratory species.
  if (has(a, "ambush") && has(t, "migratory") && need.length) need.shift();
  return { need, mud: has(t, "mud"), horns: has(t, "horns") };
}

// Cards an attack costs: one per defensive trait ignored, plus one for Mud Wallowing.
export const attackCost = (o: { need: TraitKey[]; mud: boolean }) => o.need.length + (o.mud ? 1 : 0);

// Every way `id` could feed right now (empty when it isn't their feeding turn).
export function feedOptions(s: AopState, id: string): FeedOption[] {
  const out: FeedOption[] = [];
  if (s.phase !== "feed" || s.order[s.turn] !== id) return out;
  const pl = s.players[id];
  pl.species.forEach((sp, si) => {
    if (room(sp) <= 0) return;
    const h = hungry(sp);
    if (!isCarn(sp)) {
      if (s.wh > 0) out.push({ k: "plant", si, forced: h });
      if (has(sp, "intelligence") && pl.hand.length) out.push({ k: "intel", si, forced: false });
      return;
    }
    const intel = has(sp, "intelligence");
    for (const owner of s.order) {
      s.players[owner].species.forEach((_, ti) => {
        const inf = attackInfo(s, id, si, owner, ti);
        if (!inf) return;
        if (inf.need.length && !intel) return;
        const cost = attackCost(inf);
        if (cost > pl.hand.length) return;
        out.push({ k: "attack", si, owner, ti, need: inf.need, mud: inf.mud, horns: inf.horns, intel, forced: h && !cost });
      });
    }
  });
  return out;
}

// You may pass only if none of your hungry species can eat.
export const canPass = (s: AopState, id: string) => !feedOptions(s, id).some((o) => o.forced);

function trim(pl: PlayerState, sp: Species) {
  if (sp.food > sp.pop) {
    pl.screen += sp.food - sp.pop;
    sp.food = sp.pop;
  }
}

function removeExtinct(s: AopState) {
  for (const id of s.order) {
    const pl = s.players[id];
    for (let i = pl.species.length - 1; i >= 0; i--) {
      const sp = pl.species[i];
      if (sp.pop > 0) continue;
      pl.screen += sp.food + sp.fat;
      const k = sp.traits.length;
      for (const c of sp.traits) s.discard.push({ id: c.id, t: c.t });
      pl.species.splice(i, 1);
      s.fallen.push({ owner: id, name: sp.name, body: sp.body, traits: sp.traits.map((c) => c.t), fate: sp.fate ?? "died out" });
      log(s, `${lab(id, sp)} goes extinct.`, "warn");
      if (k) {
        const ran = drawCards(s, pl, k);
        log(s, `{${id}} draws ${k} card${k > 1 ? "s" : ""} for its lost traits.`);
        if (ran && !s.finalRound) {
          s.endNext = true;
          log(s, "The deck was reshuffled after an extinction: next round is the last.", "warn");
        }
      }
    }
  }
}

function attack(s: AopState, hunter: string, si: number, owner: string, ti: number, negs: TraitKey[]) {
  const A = s.players[hunter];
  const D = s.players[owner];
  const a = A.species[si];
  const t = D.species[ti];
  const ignored = negs.length ? ` (Intelligence ignores ${negs.map((k) => TRAITS[k].n).join(", ")})` : "";
  log(s, `${lab(hunter, a)} attacks ${lab(owner, t)}${ignored}.`, "meat");
  if (has(t, "horns") && !negs.includes("horns")) {
    wound(s, hunter, a, 1, `gored by the Horns of ${lab(owner, t)}`);
    log(s, `Horns: ${lab(hunter, a)} loses 1 Population.`, "meat");
  }
  wound(s, owner, t, 1, `hunted by ${lab(hunter, a)}`);
  if (a.pop > 0) take(s, hunter, si, t.body, "meat", "bank");
  const start = s.order.indexOf(hunter);
  for (let k = 0; k < s.order.length; k++) {
    const q = s.order[(start + k) % s.order.length];
    s.players[q].species.forEach((sp, x) => {
      if (has(sp, "scavenger") && sp.pop > 0) take(s, q, x, 1, "meat", "bank", "Scavenger");
    });
  }
  removeExtinct(s);
}

function discardFromHand(s: AopState, pl: PlayerState, ids: number[]): Card[] {
  if (new Set(ids).size !== ids.length) throw new Error("Choose different cards");
  for (const id of ids) handCard(pl, id);
  const cards = ids.map((id) => takeCard(pl, id)!);
  s.discard.push(...cards);
  return cards;
}

type FeedChoice = { k: "plant" | "intel"; si: number } | { k: "attack"; si: number; owner: string; ti: number };

function feed(s: AopState, id: string, o: FeedChoice, cards: number[], ignoreHorns: boolean) {
  if (s.phase !== "feed") throw new Error("It isn't the feeding phase");
  if (s.order[s.turn] !== id) throw new Error("It's not your feeding turn");
  const pl = s.players[id];
  const m = feedOptions(s, id).find(
    (x) => x.k === o.k && x.si === o.si && (x.k !== "attack" || (o.k === "attack" && x.owner === o.owner && x.ti === o.ti)),
  );
  if (!m) {
    const sp = pl.species[o.si];
    if (o.k === "plant") throw new Error(s.wh <= 0 ? "The Watering Hole is empty" : `The ${sp.name} can't eat plant food now`);
    if (o.k === "intel") throw new Error(`The ${sp.name} can't use Intelligence now`);
    throw new Error(`The ${sp.name} can't attack that species`);
  }
  if (m.k === "intel") {
    const [c] = discardFromHand(s, pl, cards);
    log(s, `{${id}} discards ${TRAITS[c.t].n} for Intelligence.`);
    take(s, id, m.si, 2, "plant", "bank", "Intelligence");
    // Intelligence doesn't use up the feeding turn, unless nothing is left to do with it.
    pl.acted = true;
    if (feedOptions(s, id).length) return;
    pl.acted = false;
    s.passStreak = 0;
    return nextFeed(s);
  }
  if (m.k === "plant") take(s, id, m.si, 1, "plant", "wh");
  else {
    const negs = [...m.need];
    if (ignoreHorns && m.horns && m.intel) negs.push("horns");
    const cost = negs.length + (m.mud ? 1 : 0);
    if (cards.length !== cost) {
      throw new Error(
        `This attack needs ${cost} card${cost === 1 ? "" : "s"} discarded${m.mud ? " (one for Mud Wallowing)" : " for Intelligence"}`,
      );
    }
    discardFromHand(s, pl, cards);
    if (m.mud) log(s, `Mud Wallowing: {${id}} discards a card to attack.`);
    attack(s, id, m.si, m.owner, m.ti, negs);
  }
  pl.acted = false;
  s.passStreak = 0;
  nextFeed(s);
}

function passFeed(s: AopState, id: string) {
  if (s.phase !== "feed") throw new Error("It isn't the feeding phase");
  if (s.order[s.turn] !== id) throw new Error("It's not your feeding turn");
  if (!canPass(s, id)) throw new Error("A hungry species of yours can eat, so you must feed");
  const pl = s.players[id];
  s.passStreak = pl.acted ? 0 : s.passStreak + 1;
  pl.acted = false;
  log(s, `{${id}} passes.`, "pass");
  nextFeed(s);
}

function nextFeed(s: AopState) {
  if (s.passStreak >= s.order.length) return endFeeding(s);
  s.turn = (s.turn + 1) % s.order.length;
  settleFeed(s);
}

// True if some Carnivore could attack this species right now without discarding cards.
function exposed(s: AopState, owner: string, ti: number): boolean {
  return s.order.some((id) =>
    s.players[id].species.some((sp, si) => {
      if (!isCarn(sp)) return false;
      const inf = attackInfo(s, id, si, owner, ti);
      return !!inf && attackCost(inf) === 0;
    }),
  );
}

// Nocturnal: before a feeding turn, each hungry Nocturnal species of that player that no
// Carnivore can attack takes 1 plant food. Returns true if any did.
function nocturnalFeed(s: AopState, id: string): boolean {
  const pl = s.players[id];
  let fed = false;
  pl.species.forEach((sp, si) => {
    // Hibernation only lets you ignore unfed Population, so any unfed Population can feed here.
    if (!has(sp, "nocturnal") || isCarn(sp) || sp.food >= sp.pop || s.wh <= 0 || exposed(s, id, si)) return;
    if (take(s, id, si, 1, "plant", "wh", "Nocturnal")) fed = true;
  });
  return fed;
}

// A feeding turn begins: Nocturnal species eat first. Players with nothing at all to do
// then pass automatically, so nobody waits on them.
function settleFeed(s: AopState) {
  while (s.phase === "feed") {
    const id = s.order[s.turn];
    if (nocturnalFeed(s, id)) s.passStreak = 0;
    if (feedOptions(s, id).length) return;
    s.passStreak++;
    if (s.passStreak >= s.order.length) return endFeeding(s);
    s.turn = (s.turn + 1) % s.order.length;
  }
}

function endFeeding(s: AopState) {
  log(s, "Feeding ends.");
  if (s.pendingFood) {
    s.wh = Math.max(0, s.wh + s.pendingFood);
    log(s, `Wildfire: ${signed(s.pendingFood)} plant food reaches the Watering Hole, which now holds ${s.wh}.`, "plant");
    s.pendingFood = 0;
  }
  if (s.wh <= 0) {
    for (const id of fromFirst(s)) {
      s.players[id].species.forEach((sp, si) => {
        if (has(sp, "migratory")) take(s, id, si, 2, "plant", "bank", "Migratory"); // a Carnivore gets nothing
      });
    }
  }
  const fed: Recap["fed"] = [];
  for (const id of s.order) {
    for (const sp of s.players[id].species) {
      const lost = hungryPop(sp);
      if (lost > 0) {
        wound(s, id, sp, lost, "starved");
        log(s, sp.pop ? `${lab(id, sp)} starves: ${lost} Population lost.` : `${lab(id, sp)} found no food.`, "warn");
      }
      if (sp.pop > 0) fed.push({ owner: id, name: sp.name, ate: sp.food, lost, pop: sp.pop });
    }
  }
  removeExtinct(s);
  for (const id of s.order) {
    const pl = s.players[id];
    for (const sp of pl.species) {
      pl.screen += sp.food;
      sp.food = 0;
    }
  }
  const banked = () => Object.fromEntries(s.order.map((id) => [id, s.players[id].screen - (s.bankStart[id] ?? 0)]));
  if (s.finalRound) {
    finish(s);
    s.recap = { fed, banked: banked() };
    return;
  }
  if (s.volcano !== null) {
    s.climate = s.volcano;
    s.volcano = null;
    log(s, `Volcanic Eruption: the climate marker moves to ${ZONES[s.climate].n}.`, "warn");
  }
  s.recap = { fed, banked: banked() };
  s.phase = "results";
  s.ready = [];
}

export function scores(s: AopState): ScoreRow[] {
  const rows = s.order.map((id) => {
    const pl = s.players[id];
    const pop = pl.species.reduce((a, sp) => a + sp.pop, 0);
    const traits = pl.species.reduce((a, sp) => a + sp.traits.length, 0);
    const food = pl.screen + pl.species.reduce((a, sp) => a + sp.fat, 0);
    return { id, food, pop, traits, total: food + pop + traits, rank: 0 };
  });
  const cmp = (a: ScoreRow, b: ScoreRow) => b.total - a.total || b.traits - a.traits || b.pop - a.pop;
  rows.sort(cmp);
  rows.forEach((r, k) => {
    r.rank = k && cmp(rows[k - 1], r) === 0 ? rows[k - 1].rank : k + 1;
  });
  return rows;
}

function finish(s: AopState) {
  for (const id of s.order) {
    const pl = s.players[id];
    for (const sp of pl.species) {
      pl.screen += sp.fat;
      sp.fat = 0;
    }
  }
  s.phase = "over";
  s.result = scores(s);
  const w = s.result.filter((r) => r.rank === 1);
  log(
    s,
    w.length > 1
      ? `Game over: a tie between ${w.map((r) => `{${r.id}}`).join(" and ")}.`
      : `Game over: {${w[0].id}} wins with ${w[0].total} points.`,
    "head",
  );
}
