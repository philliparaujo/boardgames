import { GameDoc, GamePlayer } from "../../types";
import { CITIES, EDGES, cityName, pickRegions } from "./map/map";
import {
  emptyStock,
  plantCapacity,
  plantData,
  PLANT_NUMBERS,
  PLUG_NUMBERS,
  SOCKET_NUMBERS,
  storedTotal,
} from "./plants";
import {
  quote,
  RESOURCE_SPACES,
  resupply,
  startingSpaces,
  startingSupply,
  take,
  tokensIn,
} from "./resources";
import {
  OwnedPlant,
  Phase,
  PowerGridAction,
  PowerGridState,
  Resource,
  RESOURCES,
  Results,
  Score,
} from "./types";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
const START_MONEY = 50;
// A player owns at most three plants with five or six players, and four with fewer. Buying one more
// forces a scrap (rulebook, Phase 2).
export function maxPlants(playerCount: number): number {
  return playerCount >= 5 ? 3 : 4;
}
// House prices for the first, second and third house in a city (rulebook, Phase 4).
const SLOT_COST = [10, 15, 20];
// The current market is the four lowest plants. In Step 3 every plant in the market is biddable.
const CURRENT_ROW = 4;
// Placeholder for the Step 3 card while it sits in the market during Phase 2.
const STEP3_CARD = 999;
const LOG_LIMIT = 40;

// Plants removed at setup (rulebook, setup 9): plug cards and socket cards by player count.
const REMOVED: Record<number, { plug: number; socket: number }> = {
  2: { plug: 1, socket: 5 },
  3: { plug: 2, socket: 6 },
  4: { plug: 1, socket: 3 },
  5: { plug: 0, socket: 0 },
  6: { plug: 0, socket: 0 },
};

// Cities that start Step 2 (rulebook, Step 2) and the cities that end the game (rulebook, End).
export function step2Cities(playerCount: number): number {
  return playerCount === 6 ? 6 : 7;
}
export function endCities(playerCount: number): number {
  if (playerCount === 2) return 18;
  if (playerCount <= 4) return 17;
  if (playerCount === 5) return 15;
  return 14;
}

// Resupply tokens per step, by player count (resource refill table supplied by the user).
// Each resource is [step 1, step 2, step 3].
const REFILL: Record<number, Record<Resource, [number, number, number]>> = {
  2: {
    coal: [3, 4, 3],
    oil: [2, 2, 4],
    garbage: [1, 2, 3],
    uranium: [1, 1, 1],
  },
  3: {
    coal: [4, 6, 3],
    oil: [2, 3, 4],
    garbage: [1, 2, 3],
    uranium: [1, 1, 1],
  },
  4: {
    coal: [5, 6, 4],
    oil: [3, 4, 5],
    garbage: [2, 3, 4],
    uranium: [1, 2, 2],
  },
  5: {
    coal: [5, 7, 5],
    oil: [4, 5, 6],
    garbage: [3, 3, 5],
    uranium: [2, 3, 2],
  },
  6: {
    coal: [7, 9, 6],
    oil: [5, 6, 7],
    garbage: [3, 5, 6],
    uranium: [2, 3, 3],
  },
};

export function refillAmount(
  playerCount: number,
  r: Resource,
  step: 1 | 2 | 3,
): number {
  const n = Math.min(6, Math.max(2, playerCount));
  return REFILL[n][r][step - 1];
}

// Income by cities powered (rulebook, Payment summary, from the table supplied by the user).
// Index = cities powered. Index 21 and above pays the same as 20.
const PAYOUT = [
  10, 22, 33, 44, 54, 64, 73, 82, 90, 98, 105, 112, 118, 124, 129, 134, 138,
  142, 145, 148, 150,
];

export function payout(cities: number): number {
  return PAYOUT[Math.min(cities, PAYOUT.length - 1)];
}

export function housesAllowed(step: 1 | 2 | 3): number {
  return step;
}

// Applies one action. Throws an Error for invalid actions; the caller discards the result.
export function reduce(
  game: GameDoc,
  action: unknown,
  playerId: string,
): GameDoc {
  const act = parseAction(action);

  if (act.type === "start") return start(game, playerId);

  if (game.status !== "started" || !game.state) {
    throw new Error("The game hasn't started");
  }
  const s = clone(game.state as PowerGridState);

  if (s.pendingScrap !== null && act.type !== "scrap") {
    throw new Error(`${nameOf(s, s.pendingScrap)} must scrap a plant first`);
  }

  switch (act.type) {
    case "nominate":
      requirePhase(s, "auction");
      requireCurrent(s, playerId);
      if (s.auction) throw new Error("An auction is already running");
      nominate(s, playerId, act.plant);
      break;
    case "pass":
      requirePhase(s, "auction");
      requireCurrent(s, playerId);
      if (s.auction) throw new Error("Finish the auction first");
      if (s.round === 1)
        throw new Error(
          "Each player must buy a power plant in the first round",
        );
      s.done.push(playerId);
      log(s, playerId, "passes and leaves the auction phase");
      endTurn(s);
      break;
    case "bid":
      requireBidder(s, playerId);
      bid(s, playerId, act.amount);
      break;
    case "fold":
      requireBidder(s, playerId);
      fold(s, playerId);
      break;
    case "scrap":
      if (s.pendingScrap !== playerId)
        throw new Error("Nothing for you to scrap");
      scrap(s, playerId, act.plant);
      break;
    case "buyResource":
      requirePhase(s, "resources");
      requireCurrent(s, playerId);
      buyResource(s, playerId, act.plant, act.resource, act.units);
      break;
    case "doneResources":
      requirePhase(s, "resources");
      requireCurrent(s, playerId);
      s.done.push(playerId);
      endTurn(s);
      break;
    case "buildCity":
      requirePhase(s, "build");
      requireCurrent(s, playerId);
      buildCity(s, playerId, act.city);
      break;
    case "doneBuild":
      requirePhase(s, "build");
      requireCurrent(s, playerId);
      s.done.push(playerId);
      endTurn(s);
      break;
    case "power":
      requirePhase(s, "bureaucracy");
      requireCurrent(s, playerId);
      power(s, playerId, act.plants);
      s.done.push(playerId);
      endTurn(s);
      break;
  }

  return { ...game, status: s.results ? "finished" : "started", state: s };
}

export function parseAction(action: unknown): PowerGridAction {
  if (!action || typeof action !== "object") throw new Error("Invalid action");
  const a = action as Record<string, unknown>;
  switch (a.type) {
    case "start":
    case "pass":
    case "fold":
    case "doneResources":
    case "doneBuild":
      return { type: a.type };
    case "nominate":
      return { type: "nominate", plant: wholeNumber(a, "plant") };
    case "scrap":
      return { type: "scrap", plant: wholeNumber(a, "plant") };
    case "bid":
      return { type: "bid", amount: wholeNumber(a, "amount") };
    case "buyResource": {
      const resource = a.resource;
      if (
        resource !== "coal" &&
        resource !== "oil" &&
        resource !== "garbage" &&
        resource !== "uranium"
      ) {
        throw new Error("Choose a resource");
      }
      return {
        type: "buyResource",
        plant: wholeNumber(a, "plant"),
        resource,
        units: wholeNumber(a, "units"),
      };
    }
    case "buildCity":
      if (typeof a.city !== "string") throw new Error("Choose a city");
      return { type: "buildCity", city: a.city };
    case "power":
      if (
        !Array.isArray(a.plants) ||
        !a.plants.every((n) => Number.isInteger(n))
      ) {
        throw new Error("Choose plants to run");
      }
      return { type: "power", plants: a.plants as number[] };
    default:
      throw new Error("Unknown action");
  }
}

function wholeNumber(a: Record<string, unknown>, key: string): number {
  const v = a[key];
  if (typeof v !== "number" || !Number.isInteger(v))
    throw new Error(`${key} must be a whole number`);
  return v;
}

// ---- Setup (rulebook, Preparation) ----

function start(game: GameDoc, playerId: string): GameDoc {
  if (game.status !== "waiting")
    throw new Error("The game has already started");
  if (playerId !== game.createdBy)
    throw new Error("Only the host can start the game");
  if (game.players.length < MIN_PLAYERS)
    throw new Error(`Need at least ${MIN_PLAYERS} players to start`);
  if (game.players.length > MAX_PLAYERS)
    throw new Error(`At most ${MAX_PLAYERS} players can play`);

  const ids = game.players.map((p: GamePlayer) => p.id);
  const names: Record<string, string> = {};
  const money: Record<string, number> = {};
  const plants: Record<string, OwnedPlant[]> = {};
  for (const p of game.players) {
    names[p.id] = p.name;
    money[p.id] = START_MONEY;
    plants[p.id] = [];
  }

  // Step 8: draw eight plug cards for the market; one more plug card is set aside for the top of the stack.
  const plugs = shuffle(PLUG_NUMBERS);
  const market = plugs.slice(0, 8).sort((a, b) => a - b);
  const setAside = plugs[8];
  const remainingPlugs = plugs.slice(9);

  // Step 9: remove plug and socket cards by player count, face down in the box.
  const removal = REMOVED[ids.length] ?? { plug: 0, socket: 0 };
  const plugsLeft = remainingPlugs.slice(removal.plug);
  const socketsLeft = shuffle(SOCKET_NUMBERS).slice(removal.socket);
  const stack = shuffle([...plugsLeft, ...socketsLeft]);

  const s: PowerGridState = {
    round: 1,
    phase: "auction",
    step: 1,
    order: shuffle(ids),
    current: null,
    names,
    money,
    houses: {},
    regions: pickRegions(ids.length),
    plants,
    market,
    discount: null,
    deck: [setAside, ...stack],
    step3InDeck: true,
    collected: [],
    resourceSpaces: startingSpaces(),
    // Tokens not on the market start in the supply.
    supply: startingSupply(startingSpaces()),
    done: [],
    boughtThisRound: [],
    auction: null,
    pendingScrap: null,
    justBought: null,
    step3Next: false,
    step3Arrived: false,
    finalRound: false,
    finalPowered: {},
    results: null,
    log: [],
  };
  log(s, null, "Round 1 begins.");
  startPhase(s, "auction");
  return { ...game, status: "started", state: s };
}

// ---- Phase 2: auction ----

function currentRow(s: PowerGridState): number[] {
  return s.step === 3 ? s.market : s.market.slice(0, CURRENT_ROW);
}

function nominate(s: PowerGridState, pid: string, plant: number): void {
  if (!currentRow(s).includes(plant)) {
    throw new Error(
      `Only the current market can be auctioned; plant ${plant} isn't in it`,
    );
  }
  const minBid = s.discount === plant ? 1 : plant;
  if (s.money[pid] < minBid)
    throw new Error(`You can't afford the minimum bid of ${minBid}`);

  // Players who have bought or passed this phase are out of the auction.
  const active = s.order.filter((p) => !s.done.includes(p));
  const nominatorIdx = active.indexOf(pid);
  if (nominatorIdx < 0) throw new Error("You can't bid this phase");

  s.auction = {
    plant,
    price: minBid,
    leader: pid,
    active,
    turn: (nominatorIdx + 1) % active.length,
  };
  log(s, pid, `auctions plant ${plant} (minimum bid ${minBid})`);
  settleAuction(s);
}

function requireBidder(s: PowerGridState, pid: string): void {
  if (s.phase !== "auction" || !s.auction)
    throw new Error("There's no auction running");
  if (s.auction.active[s.auction.turn] !== pid)
    throw new Error("It's not your turn to bid");
}

function bid(s: PowerGridState, pid: string, amount: number): void {
  const a = s.auction!;
  if (amount <= a.price) throw new Error(`Bid more than ${a.price}`);
  if (amount > s.money[pid]) throw new Error("You don't have that much money");
  a.leader = pid;
  a.price = amount;
  a.turn = (a.turn + 1) % a.active.length;
  log(s, pid, `bids ${amount} on plant ${a.plant}`);
  settleAuction(s);
}

function fold(s: PowerGridState, pid: string): void {
  const a = s.auction!;
  if (pid === a.leader) throw new Error("You are the high bidder");
  a.active.splice(a.turn, 1);
  if (a.turn >= a.active.length) a.turn = 0;
  log(s, pid, `passes on plant ${a.plant}`);
  settleAuction(s);
}

// Moves past anyone who can't act, and ends the auction once one bidder is left.
function settleAuction(s: PowerGridState): void {
  const a = s.auction!;
  for (;;) {
    if (a.active.length === 1) return resolveAuction(s);
    const bidder = a.active[a.turn];
    if (bidder === a.leader) {
      a.turn = (a.turn + 1) % a.active.length;
      continue;
    }
    if (s.money[bidder] <= a.price) {
      a.active.splice(a.turn, 1);
      if (a.turn >= a.active.length) a.turn = 0;
      log(s, bidder, `can't outbid ${a.price} and drops out`);
      continue;
    }
    return;
  }
}

function resolveAuction(s: PowerGridState): void {
  const a = s.auction!;
  const winner = a.leader;
  s.money[winner] -= a.price;
  s.plants[winner] = [
    ...s.plants[winner],
    { number: a.plant, stored: emptyStock() },
  ].sort((x, y) => x.number - y.number);
  s.market = s.market.filter((n) => n !== a.plant);
  if (s.discount === a.plant) s.discount = null;
  if (!s.boughtThisRound.includes(winner)) s.boughtThisRound.push(winner);
  if (!s.done.includes(winner)) s.done.push(winner);
  s.justBought = a.plant;
  log(s, winner, `buys plant ${a.plant} for ${a.price}`);
  s.auction = null;
  replenish(s, "auction");

  if (s.plants[winner].length > maxPlants(s.order.length)) {
    // One plant too many: the player scraps one of their others before play goes on.
    s.pendingScrap = winner;
    log(s, winner, `owns ${s.plants[winner].length} plants and must scrap one`);
    return;
  }
  // The auctioning player's turn is over; the next player takes theirs.
  endTurn(s);
}

function scrap(s: PowerGridState, pid: string, plant: number): void {
  if (plant === s.justBought)
    throw new Error("You can't scrap the plant you just bought");
  const owned = s.plants[pid];
  const idx = owned.findIndex((p) => p.number === plant);
  if (idx < 0) throw new Error(`You don't own plant ${plant}`);
  const [gone] = owned.splice(idx, 1);

  // Tokens move to the remaining plants that can store them. The rest go back to the supply.
  for (const r of RESOURCES) {
    let left = gone.stored[r];
    for (const other of owned) {
      if (left === 0) break;
      const data = plantData(other.number);
      if (!data.fuel.includes(r)) continue;
      const room = plantCapacity(data) - storedTotal(other.stored);
      const move = Math.min(room, left);
      other.stored[r] += move;
      left -= move;
    }
    s.supply[r] += left;
  }

  s.pendingScrap = null;
  s.justBought = null;
  log(s, pid, `scraps plant ${plant}`);
  endTurn(s);
}

// ---- Market and the plant stack ----

type DrawResult = number | "STEP3" | null;

function drawPlant(s: PowerGridState): DrawResult {
  if (s.deck.length > 0) return s.deck.shift()!;
  if (s.step3InDeck) return "STEP3";
  return null;
}

// Puts one replacement into the market. `ctx` is "auction" during Phase 2 (where the discount
// rule applies) or "bureau" during Phase 5.
function replenish(s: PowerGridState, ctx: "auction" | "bureau"): void {
  for (;;) {
    const d = drawPlant(s);
    if (d === null) return;
    if (d === "STEP3") {
      onStep3Drawn(s, ctx);
      return;
    }
    if (ctx === "auction" && s.discount !== null && d < s.discount) {
      // The first replacement below the discounted plant is removed, and so is the token.
      log(
        s,
        null,
        `plant ${d} is drawn below the discounted plant and is removed; the discount ends`,
      );
      s.discount = null;
      continue;
    }
    s.market = [...s.market, d].sort((a, b) => a - b);
    return;
  }
}

function onStep3Drawn(s: PowerGridState, ctx: "auction" | "bureau"): void {
  s.step3InDeck = false;
  // The plants placed under the Step 3 card are shuffled into a new stack.
  s.deck = shuffle(s.collected);
  s.collected = [];
  if (ctx === "auction") {
    // Phase 2: the card counts as the highest plant. It leaves the game at the end of the phase.
    s.market = [...s.market, STEP3_CARD].sort((a, b) => a - b);
    s.step3Arrived = true;
    log(s, null, "The Step 3 card is drawn.");
  } else {
    // Phase 5: the card and the lowest current plant leave the game. Step 3 starts next round.
    s.step3Next = true;
    if (s.market.length > 0) s.market = s.market.slice(1);
    log(s, null, "The Step 3 card is drawn. Step 3 starts next round.");
  }
}

// ---- Turn and phase flow ----

function phaseOrder(s: PowerGridState): string[] {
  // Phases 3 and 4 go in reverse player order.
  return s.phase === "resources" || s.phase === "build"
    ? [...s.order].reverse()
    : s.order;
}

function startPhase(s: PowerGridState, phase: Phase): void {
  s.phase = phase;
  s.done = [];
  s.auction = null;
  if (phase === "auction") {
    // The discount token goes on the smallest plant in the current market (rulebook, Phase 2).
    s.discount = s.market.length > 0 ? s.market[0] : null;
    s.boughtThisRound = [];
  }
  if (
    phase === "bureaucracy" &&
    !s.finalRound &&
    s.step === 1 &&
    maxCities(s) >= step2Cities(s.order.length)
  ) {
    startStep2(s);
  }
  s.current = phaseOrder(s)[0];
  log(s, null, `${phaseName(phase)} phase`);
}

// Step 2 starts at the beginning of Phase 5. The lowest plant is removed and replaced, once.
function startStep2(s: PowerGridState): void {
  s.step = 2;
  if (s.market.length > 0) {
    const low = s.market[0];
    s.market = s.market.slice(1);
    log(s, null, `Step 2 begins. Plant ${low} leaves the game.`);
  }
  replenish(s, "bureau");
}

function nextCurrent(s: PowerGridState): string | null {
  const list = phaseOrder(s);
  const i = s.current ? list.indexOf(s.current) : -1;
  for (let k = 1; k <= list.length; k++) {
    const p = list[(i + k) % list.length];
    if (!s.done.includes(p)) return p;
  }
  return null;
}

function endTurn(s: PowerGridState): void {
  const next = nextCurrent(s);
  if (next !== null) s.current = next;
  else advancePhase(s);
}

function advancePhase(s: PowerGridState): void {
  switch (s.phase) {
    case "auction":
      return finishAuctionPhase(s);
    case "resources":
      return startPhase(s, "build");
    case "build":
      return finishBuildPhase(s);
    case "bureaucracy":
      return endRound(s);
  }
}

function finishAuctionPhase(s: PowerGridState): void {
  if (s.discount !== null) {
    // A discounted plant nobody bought leaves the game, and a replacement is drawn.
    log(s, null, `plant ${s.discount} wasn't bought and leaves the game`);
    s.market = s.market.filter((n) => n !== s.discount);
    s.discount = null;
    replenish(s, "auction");
  }
  if (s.step3Arrived) {
    // Step 3 starts before Phase 3: the card and the lowest current plant leave the game.
    s.step3Arrived = false;
    s.market = s.market.filter((n) => n !== STEP3_CARD);
    if (s.market.length > 0) s.market = s.market.slice(1);
    s.step = 3;
    log(s, null, "Step 3 begins.");
  }
  if (s.round === 1) {
    // Once only, the player order is redetermined after the first auction (rulebook, Phase 2).
    s.order = nextOrder(s);
    log(s, null, "Player order is redetermined.");
  }
  startPhase(s, "resources");
}

function finishBuildPhase(s: PowerGridState): void {
  if (maxCities(s) >= endCities(s.order.length)) {
    s.finalRound = true;
    log(s, null, "The end threshold is reached. This is the final round.");
  }
  startPhase(s, "bureaucracy");
}

function endRound(s: PowerGridState): void {
  if (s.finalRound) {
    s.results = finalResults(s);
    const top = s.results.winners.map((w) => nameOf(s, w)).join(" and ");
    log(
      s,
      null,
      `Game over. ${top} ${s.results.winners.length > 1 ? "tie" : "wins"}.`,
    );
    return;
  }

  // Resupply the resource market from the supply, using the current step's amounts.
  const n = s.order.length;
  for (const r of RESOURCES) {
    const want = Math.min(refillAmount(n, r, s.step), s.supply[r]);
    const placed = resupply(s.resourceSpaces, r, want);
    s.supply[r] -= placed;
  }

  // Update the plant market.
  if (s.step < 3) {
    if (s.market.length > 0) s.collected.push(s.market[s.market.length - 1]);
    s.market = s.market.slice(0, -1);
    replenish(s, "bureau");
  } else {
    if (s.market.length > 0) s.market = s.market.slice(1);
    replenish(s, "bureau");
  }

  if (s.step3Next) {
    s.step = 3;
    s.step3Next = false;
    log(s, null, "Step 3 begins.");
  }

  s.order = nextOrder(s);
  s.round += 1;
  startPhase(s, "auction");
  log(s, null, `Round ${s.round} begins. ${nameOf(s, s.current)} goes first.`);
}

// ---- Phase 3: resources ----

function buyResource(
  s: PowerGridState,
  pid: string,
  plantNumber: number,
  resource: Resource,
  units: number,
): void {
  const owned = (s.plants[pid] ?? []).find((p) => p.number === plantNumber);
  if (!owned) throw new Error(`You don't own plant ${plantNumber}`);
  const data = plantData(plantNumber);
  if (!data.fuel.includes(resource))
    throw new Error(`Plant ${plantNumber} can't use ${resource}`);
  if (units < 1) throw new Error("Buy at least one token");

  const cap = plantCapacity(data);
  if (storedTotal(owned.stored) + units > cap) {
    throw new Error(
      `Plant ${plantNumber} holds ${cap} tokens and has ${cap - storedTotal(owned.stored)} free`,
    );
  }
  const q = quote(s.resourceSpaces, resource, units);
  if (!q)
    throw new Error(
      `Only ${tokensIn(s.resourceSpaces, resource)} ${resource} left in the market`,
    );
  if (q.cost > s.money[pid])
    throw new Error(
      `${units} ${resource} costs ${q.cost}; you have ${s.money[pid]}`,
    );

  s.money[pid] -= q.cost;
  take(s.resourceSpaces, resource, q.takes);
  owned.stored[resource] += units;
  log(s, pid, `buys ${units} ${resource} for ${q.cost}`);
}

// ---- Phase 4: building ----

export function ownedCities(s: PowerGridState, pid: string): string[] {
  return CITIES.map((c) => c.id).filter((id) =>
    (s.houses[id] ?? []).includes(pid),
  );
}

export function maxCities(s: PowerGridState): number {
  return Math.max(0, ...s.order.map((p) => ownedCities(s, p).length));
}

function cityRegion(id: string): string {
  return CITIES.find((c) => c.id === id)?.region ?? "";
}

// Cheapest link cost from any of `sources` to every city (Dijkstra over the map).
// Only cities in the regions in play (`regions`, when given) can be linked.
export function distancesFrom(
  sources: string[],
  regions?: string[],
): Record<string, number> {
  const inPlay = (id: string) => !regions || regions.includes(cityRegion(id));
  const dist: Record<string, number> = {};
  const visited: Record<string, boolean> = {};
  for (const c of CITIES) dist[c.id] = Infinity;
  for (const src of sources) dist[src] = 0;

  for (let i = 0; i < CITIES.length; i++) {
    let best: string | null = null;
    for (const c of CITIES) {
      if (visited[c.id]) continue;
      if (best === null || dist[c.id] < dist[best]) best = c.id;
    }
    if (best === null || dist[best] === Infinity) break;
    visited[best] = true;
    for (const e of EDGES) {
      const other = e.from === best ? e.to : e.to === best ? e.from : null;
      if (
        other !== null &&
        inPlay(other) &&
        inPlay(best) &&
        dist[best] + e.cost < dist[other]
      ) {
        dist[other] = dist[best] + e.cost;
      }
    }
  }
  return dist;
}

// Cost of linking a city to the player's network. Zero for the first city (no network yet).
export function connectionCost(
  s: PowerGridState,
  pid: string,
  cityId: string,
): number {
  const owned = ownedCities(s, pid);
  if (owned.length === 0) return 0;
  return distancesFrom(owned, s.regions)[cityId];
}

// Full cost of the next house in `cityId`, or Infinity if the city has no room this step.
export function buildCost(
  s: PowerGridState,
  pid: string,
  cityId: string,
): number {
  const houses = s.houses[cityId] ?? [];
  if (!s.regions.includes(cityRegion(cityId))) return Infinity;
  if (houses.length >= housesAllowed(s.step)) return Infinity;
  return SLOT_COST[houses.length] + connectionCost(s, pid, cityId);
}

function buildCity(s: PowerGridState, pid: string, cityId: string): void {
  if (!CITIES.some((c) => c.id === cityId)) throw new Error("Unknown city");
  if (!s.regions.includes(cityRegion(cityId)))
    throw new Error(`${cityName(cityId)} is not in a region in play`);
  const houses = s.houses[cityId] ?? [];
  if (houses.includes(pid))
    throw new Error(`You already have a house in ${cityName(cityId)}`);
  if (houses.length >= housesAllowed(s.step))
    throw new Error(`${cityName(cityId)} has no room in Step ${s.step}`);
  const cost = buildCost(s, pid, cityId);
  if (s.money[pid] < cost)
    throw new Error(`Building in ${cityName(cityId)} costs ${cost}`);

  s.money[pid] -= cost;
  s.houses[cityId] = [...houses, pid];
  log(s, pid, `builds in ${cityName(cityId)} for ${cost}`);
}

// ---- Phase 5: bureaucracy ----

function power(s: PowerGridState, pid: string, plantNumbers: number[]): void {
  if (new Set(plantNumbers).size !== plantNumbers.length)
    throw new Error("Each plant can run once");
  const owned = s.plants[pid] ?? [];
  let cities = 0;
  const running: { op: OwnedPlant; inputs: number; fuel: Resource[] }[] = [];
  for (const n of plantNumbers) {
    const op = owned.find((p) => p.number === n);
    if (!op) throw new Error(`You don't own plant ${n}`);
    const data = plantData(n);
    if (storedTotal(op.stored) < data.inputs)
      throw new Error(`Plant ${n} needs ${data.inputs} tokens to run`);
    running.push({ op, inputs: data.inputs, fuel: data.fuel });
    cities += data.cities;
  }

  // Tokens used go back to the supply, not the market.
  for (const { op, inputs, fuel } of running) {
    let left = inputs;
    for (const r of fuel) {
      const t = Math.min(op.stored[r], left);
      op.stored[r] -= t;
      s.supply[r] += t;
      left -= t;
    }
  }

  const powered = Math.min(cities, ownedCities(s, pid).length);
  if (s.finalRound) {
    s.finalPowered[pid] = powered;
    log(s, pid, `can power ${powered} cities`);
  } else {
    const income = payout(powered);
    s.money[pid] += income;
    log(
      s,
      pid,
      `powers ${powered} ${powered === 1 ? "city" : "cities"} and earns ${income}`,
    );
  }
}

function finalResults(s: PowerGridState): Results {
  const scores: Score[] = s.order.map((p) => ({
    id: p,
    cities: ownedCities(s, p).length,
    capacity: s.finalPowered[p] ?? 0,
    money: s.money[p],
  }));
  scores.sort((a, b) => b.capacity - a.capacity || b.money - a.money);
  const top = scores[0];
  const winners = scores
    .filter((x) => x.capacity === top.capacity && x.money === top.money)
    .map((x) => x.id);
  return { scores, winners };
}

// Phase 1: most cities first, then the highest-numbered plant, then the old order.
function nextOrder(s: PowerGridState): string[] {
  const cities = (p: string) => ownedCities(s, p).length;
  const top = (p: string) =>
    Math.max(0, ...(s.plants[p] ?? []).map((x) => x.number));
  return [...s.order].sort((a, b) => {
    if (cities(a) !== cities(b)) return cities(b) - cities(a);
    if (top(a) !== top(b)) return top(b) - top(a);
    return s.order.indexOf(a) - s.order.indexOf(b);
  });
}

// ---- Helpers ----

function requirePhase(s: PowerGridState, phase: Phase): void {
  if (s.phase !== phase)
    throw new Error(`That can only be done in the ${phaseName(phase)} phase`);
}

function requireCurrent(s: PowerGridState, pid: string): void {
  if (s.current !== pid) throw new Error("It's not your turn");
}

function phaseName(phase: Phase): string {
  switch (phase) {
    case "auction":
      return "Auction";
    case "resources":
      return "Resources";
    case "build":
      return "Building";
    case "bureaucracy":
      return "Bureaucracy";
  }
}

function nameOf(s: PowerGridState, pid: string | null): string {
  return pid === null ? "Nobody" : (s.names[pid] ?? pid);
}

const LOG_TEXT_MAX = 200;

function log(s: PowerGridState, by: string | null, text: string): void {
  const line = by === null ? text : `${nameOf(s, by)} ${text}`;
  s.log.push({ by, text: line.slice(0, LOG_TEXT_MAX) });
  if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// Fisher-Yates shuffle. Uses Math.random, like the other games, so the result comes from the server transaction.
export function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Exposed for tests and the view.
export const CONSTANTS = {
  START_MONEY,
  maxPlants,
  STEP3_CARD,
  CURRENT_ROW,
  SLOT_COST,
  RESOURCE_SPACES,
  PLANT_NUMBERS,
};
