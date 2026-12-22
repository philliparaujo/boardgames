import { GameDoc } from "../../types";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  CITIES,
  EDGES,
  isConnectedSet,
  REGIONS,
  regionCount,
} from "./map/map";
import { emptyStock, plantCapacity, plantData, PLANT_NUMBERS } from "./plants";
import { RESOURCE_SPACES } from "./resources";
import { maxPlants } from "./rules";
import {
  buildCost,
  distancesFrom,
  endCities,
  payout,
  refillAmount,
  reduce,
  step2Cities,
} from "./rules";
import { PowerGridAction, PowerGridState } from "./types";

function makeGame(ids: string[]): GameDoc {
  return {
    gameType: "powerGrid",
    maxPlayers: 4,
    createdAt: 0,
    createdBy: ids[0],
    status: "waiting",
    players: ids.map((id) => ({ id, name: id })),
  };
}

// Most tests build in any city, so they play with all six regions. Tests of the regions use startedReal.
function startedReal(ids: string[]): GameDoc {
  return reduce(makeGame(ids), { type: "start" }, ids[0]);
}

function started(ids: string[]): GameDoc {
  const g = startedReal(ids);
  return {
    ...g,
    state: {
      ...(g.state as PowerGridState),
      regions: ["T", "N", "R", "B", "Y", "P"],
    },
  };
}

function st(g: GameDoc): PowerGridState {
  return g.state as PowerGridState;
}

// Replaces some state fields directly. Used to set up scenarios without playing them out.
function withState(g: GameDoc, patch: Partial<PowerGridState>): GameDoc {
  return { ...g, state: { ...st(g), ...patch } };
}

// Applies an action as the player whose turn it is in the current phase.
function actAsCurrent(g: GameDoc, action: PowerGridAction): GameDoc {
  return reduce(g, action, st(g).current!);
}

// Each player takes their default action (pass, or finish their turn) until the round changes or the game ends.
function finishRound(g: GameDoc): GameDoc {
  const round = st(g).round;
  for (let guard = 0; guard < 300; guard++) {
    if (g.status === "finished" || st(g).round !== round) return g;
    const s = st(g);
    const action: PowerGridAction =
      s.phase === "auction"
        ? { type: "pass" }
        : s.phase === "resources"
          ? { type: "doneResources" }
          : s.phase === "build"
            ? { type: "doneBuild" }
            : { type: "power", plants: [] };
    g = actAsCurrent(g, action);
  }
  throw new Error("round did not finish");
}

const IDS = ["alice", "bob"];

describe("map", () => {
  it("only references known cities, with no duplicate links", () => {
    const ids = CITIES.map((c) => c.id);
    const seen = new Set<string>();
    for (const e of EDGES) {
      expect(ids).toContain(e.from);
      expect(ids).toContain(e.to);
      const key = [e.from, e.to].sort().join("|");
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it("is connected", () => {
    const dist = distancesFrom([CITIES[0].id]);
    for (const c of CITIES) expect(dist[c.id]).toBeLessThan(Infinity);
  });

  it("has 42 cities with unique ids, positions on the board, and link costs from 0 to 21", () => {
    expect(CITIES).toHaveLength(42);
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(42);
    for (const c of CITIES) {
      expect(c.x).toBeGreaterThan(0);
      expect(c.x).toBeLessThan(BOARD_WIDTH);
      expect(c.y).toBeGreaterThan(0);
      expect(c.y).toBeLessThan(BOARD_HEIGHT);
    }
    for (const e of EDGES) {
      expect(e.from).not.toBe(e.to);
      expect(e.cost).toBeGreaterThanOrEqual(0);
      expect(e.cost).toBeLessThanOrEqual(21);
    }
  });
});

describe("Germany map", () => {
  it("has 6 regions of 7 cities and the 83 connections from the board", () => {
    expect(EDGES).toHaveLength(83);
    for (const r of REGIONS)
      expect(CITIES.filter((c) => c.region === r.id)).toHaveLength(7);
  });

  it("keeps cities apart so names and houses don't overlap", () => {
    for (let i = 0; i < CITIES.length; i++) {
      for (let j = i + 1; j < CITIES.length; j++) {
        const d = Math.hypot(
          CITIES[i].x - CITIES[j].x,
          CITIES[i].y - CITIES[j].y,
        );
        expect(d).toBeGreaterThanOrEqual(75);
      }
    }
  });

  it("matches some costs from the board", () => {
    const cost = (a: string, b: string) =>
      EDGES.find(
        (e) => (e.from === a && e.to === b) || (e.from === b && e.to === a),
      )?.cost;
    expect(cost("dui", "ess")).toBe(0);
    expect(cost("ham", "lub")).toBe(6);
    expect(cost("nur", "erf")).toBe(21);
    expect(cost("dui", "dus")).toBeUndefined();
  });

  it("uses 3 regions for 2 and 3 players, 4 for 4, 5 for 5 and 6", () => {
    expect([2, 3, 4, 5, 6].map(regionCount)).toEqual([3, 3, 4, 5, 5]);
  });

  it("picks touching regions at the start of the game", () => {
    for (let n = 2; n <= 6; n++) {
      for (let k = 0; k < 20; k++) {
        const ids = ["p1", "p2", "p3", "p4", "p5", "p6"].slice(0, n);
        const regions = st(startedReal(ids)).regions;
        expect(regions).toHaveLength(regionCount(n));
        expect(isConnectedSet(regions)).toBe(true);
      }
    }
  });

  it("refuses to build in a region that isn't in play, and links only through regions in play", () => {
    const g0 = withState(started(IDS), {
      round: 2,
      phase: "build",
      current: "alice",
      done: [],
      regions: ["T", "N", "R"],
    });
    expect(buildCost(st(g0), "alice", "aac")).toBe(Infinity);
    expect(() => actAsCurrent(g0, { type: "buildCity", city: "aac" })).toThrow(
      /not in a region in play/,
    );
    const g = actAsCurrent(g0, { type: "buildCity", city: "dus" });
    // Dusseldorf to Cologne is 4, but Cologne is in the blue region, which is out of play.
    expect(buildCost(st(g), "alice", "kol")).toBe(Infinity);
    // The same road works when blue is in play.
    expect(
      buildCost({ ...st(g), regions: ["T", "N", "R", "B"] }, "alice", "kol"),
    ).toBe(10 + 4);
  });
});

describe("plants (rulebook)", () => {
  it("has the 42 cards named in the rulebook", () => {
    expect(PLANT_NUMBERS).toHaveLength(42);
    expect(PLANT_NUMBERS[0]).toBe(3);
    expect(PLANT_NUMBERS).toContain(40);
    expect(PLANT_NUMBERS).toContain(42);
    expect(PLANT_NUMBERS).toContain(50);
    expect(PLANT_NUMBERS).not.toContain(41);
  });

  it("matches the examples the rulebook gives", () => {
    // 14 garbage: minimum bid 14, 2 garbage to run, supplies 2 cities, stores up to 4.
    const g14 = plantData(14);
    expect(g14.kind).toBe("garbage");
    expect(g14.inputs).toBe(2);
    expect(g14.cities).toBe(2);
    expect(plantCapacity(g14)).toBe(4);
    // 05 hybrid: 2 coal and/or oil, 1 city.
    const g5 = plantData(5);
    expect(g5.fuel).toEqual(["coal", "oil"]);
    expect(g5.inputs).toBe(2);
    expect(g5.cities).toBe(1);
    // 33 eco: no resources, supplies 4 cities.
    const g33 = plantData(33);
    expect(g33.fuel).toEqual([]);
    expect(g33.cities).toBe(4);
    // Anna's example: 07 oil (3 tokens, 2 cities), 10 coal (2, 2), 15 coal (2, 3).
    expect([plantData(7).inputs, plantData(7).cities]).toEqual([3, 2]);
    expect([plantData(10).inputs, plantData(10).cities]).toEqual([2, 2]);
    expect([plantData(15).inputs, plantData(15).cities]).toEqual([2, 3]);
  });

  it("matches the card table: nuclear is uranium, fusion needs no fuel", () => {
    expect(plantData(11).kind).toBe("uranium");
    expect(plantData(11).fuel).toEqual(["uranium"]);
    expect(plantData(50).fuel).toEqual([]);
    expect(plantData(50).cities).toBe(6);
    expect(plantData(46)).toMatchObject({
      kind: "hybrid",
      inputs: 3,
      cities: 7,
    });
    expect(plantData(20)).toMatchObject({ kind: "coal", inputs: 3, cities: 5 });
  });
});

describe("resource market (rulebook)", () => {
  it("starts with the table's market fill, and the rest of each resource in the supply", () => {
    const g = started(IDS);
    const market = (r: keyof typeof RESOURCE_SPACES) =>
      st(g).resourceSpaces[r].reduce((a, b) => a + b, 0);
    expect(market("coal")).toBe(24);
    expect(market("oil")).toBe(18);
    expect(market("garbage")).toBe(6);
    expect(market("uranium")).toBe(2);
    expect(st(g).supply).toEqual({ coal: 0, oil: 6, garbage: 18, uranium: 10 });
  });

  it("matches the rulebook's example: cheapest coal 1 and cheapest oil 3 at start", () => {
    expect(RESOURCE_SPACES.coal[0]).toBe(1);
    // Oil starts on spaces 3 to 8, so its cheapest filled space is 3.
    const firstFilledOil =
      RESOURCE_SPACES.oil[
        st(started(IDS)).resourceSpaces.oil.findIndex((n) => n > 0)
      ];
    expect(firstFilledOil).toBe(3);
  });

  it("buys the cheapest tokens first", () => {
    let g = withState(started(IDS), {
      round: 2,
      phase: "resources",
      current: "alice",
      done: [],
    });
    const s = st(g);
    g = {
      ...g,
      state: {
        ...s,
        plants: { ...s.plants, alice: [{ number: 10, stored: emptyStock() }] },
      },
    };
    g = reduce(
      g,
      { type: "buyResource", plant: 10, resource: "coal", units: 2 },
      "alice",
    );
    // Two coal from the space priced 1: 2 Elektro.
    expect(st(g).money.alice).toBe(48);
    expect(st(g).plants.alice[0].stored.coal).toBe(2);
  });

  it("refuses resources the plant can't use, and more than its capacity", () => {
    let g = withState(started(IDS), {
      round: 2,
      phase: "resources",
      current: "alice",
      done: [],
    });
    const s = st(g);
    g = {
      ...g,
      state: {
        ...s,
        plants: { ...s.plants, alice: [{ number: 10, stored: emptyStock() }] },
      },
    };
    expect(() =>
      reduce(
        g,
        { type: "buyResource", plant: 10, resource: "oil", units: 1 },
        "alice",
      ),
    ).toThrow(/can't use oil/);
    // Plant 10 holds 2 × 2 = 4 coal.
    expect(() =>
      reduce(
        g,
        { type: "buyResource", plant: 10, resource: "coal", units: 5 },
        "alice",
      ),
    ).toThrow(/holds/);
  });

  it("lets a hybrid plant take either fuel", () => {
    let g = withState(started(IDS), {
      round: 2,
      phase: "resources",
      current: "alice",
      done: [],
    });
    const s = st(g);
    g = {
      ...g,
      state: {
        ...s,
        plants: { ...s.plants, alice: [{ number: 5, stored: emptyStock() }] },
      },
    };
    g = reduce(
      g,
      { type: "buyResource", plant: 5, resource: "oil", units: 2 },
      "alice",
    );
    // Two oil from the space priced 3: 6 Elektro.
    expect(st(g).money.alice).toBe(44);
    expect(st(g).plants.alice[0].stored.oil).toBe(2);
  });
});

describe("start (rulebook setup)", () => {
  it("sets up the market: the lowest four current, the next four future, and money", () => {
    const g = started(IDS);
    const s = st(g);
    expect(g.status).toBe("started");
    expect(s.phase).toBe("auction");
    expect(s.money.alice).toBe(50);
    expect(s.market).toHaveLength(8);
    expect(s.market).toEqual([...s.market].sort((a, b) => a - b));
    expect(s.market[0]).toBeLessThan(16); // from the plug cards 03-15
    expect(s.step).toBe(1);
    expect(s.step3InDeck).toBe(true);
  });

  it("removes plug and socket cards by player count, leaving the rest in the stack", () => {
    // 2 players: 1 plug and 5 socket cards removed. Stack = 4 plugs (after the market and set-aside) - 1 + 29 - 5, plus the set-aside card on top.
    expect(st(started(IDS)).deck).toHaveLength(1 + (13 - 8 - 1 - 1) + (29 - 5));
  });

  it("gives the discount token to the smallest plant in the current market", () => {
    const s = st(started(IDS));
    expect(s.discount).toBe(s.market[0]);
  });

  it("only the host can start, and only once", () => {
    expect(() => reduce(makeGame(IDS), { type: "start" }, "bob")).toThrow(
      /host/,
    );
    expect(() => reduce(started(IDS), { type: "start" }, "alice")).toThrow(
      /already/,
    );
  });
});

describe("auction (rulebook, Phase 2)", () => {
  it("lets the nominator pay the discounted minimum (1) when nobody else bids", () => {
    let g = started(IDS);
    const nominator = st(g).current!;
    const other = st(g).order.find((p) => p !== nominator)!;
    const plant = st(g).market[0];
    g = actAsCurrent(g, { type: "nominate", plant });
    g = reduce(g, { type: "fold" }, other);
    expect(st(g).money[nominator]).toBe(49);
    expect(st(g).plants[nominator].map((p) => p.number)).toContain(plant);
  });

  it("only auctions from the current market (the lowest four)", () => {
    const g = started(IDS);
    const future = st(g).market[4];
    expect(() => actAsCurrent(g, { type: "nominate", plant: future })).toThrow(
      /current market/,
    );
  });

  it("the highest bidder pays their last bid", () => {
    let g = started(IDS);
    const nominator = st(g).current!;
    const other = st(g).order.find((p) => p !== nominator)!;
    const plant = st(g).market[1]; // not the discounted one, so the minimum is the plant's number
    g = actAsCurrent(g, { type: "nominate", plant });
    g = reduce(g, { type: "bid", amount: plant + 3 }, other);
    g = reduce(g, { type: "fold" }, nominator);
    expect(st(g).money[other]).toBe(50 - (plant + 3));
    expect(st(g).plants[other].map((p) => p.number)).toContain(plant);
  });

  it("refills the market after a purchase and keeps it sorted", () => {
    let g = started(IDS);
    const nominator = st(g).current!;
    const other = st(g).order.find((p) => p !== nominator)!;
    const plant = st(g).market[0];
    g = actAsCurrent(g, { type: "nominate", plant });
    g = reduce(g, { type: "fold" }, other);
    expect(st(g).market).toHaveLength(8);
    expect(st(g).market).not.toContain(plant);
    expect(st(g).market).toEqual([...st(g).market].sort((a, b) => a - b));
  });

  it("a player who has bought can't bid again, and passing is final", () => {
    let g = withState(started(IDS), { round: 2 });
    const nominator = st(g).current!;
    const other = st(g).order.find((p) => p !== nominator)!;
    g = actAsCurrent(g, { type: "nominate", plant: st(g).market[0] });
    g = reduce(g, { type: "fold" }, other);
    // The nominator has bought; now the other player takes a turn.
    expect(st(g).current).toBe(other);
    g = reduce(g, { type: "pass" }, other);
    expect(st(g).phase).toBe("resources");
  });

  it("in round 1 each player must buy a plant and can't pass", () => {
    const g = started(IDS);
    expect(() => actAsCurrent(g, { type: "pass" })).toThrow(/first round/);
  });

  it("rejects bids that don't rise, and bids out of turn", () => {
    let g = withState(started(IDS), { round: 2 });
    const nominator = st(g).current!;
    const other = st(g).order.find((p) => p !== nominator)!;
    const plant = st(g).market[1];
    g = actAsCurrent(g, { type: "nominate", plant });
    expect(() => reduce(g, { type: "bid", amount: plant }, other)).toThrow(
      /more than/,
    );
    expect(() =>
      reduce(g, { type: "bid", amount: plant + 1 }, nominator),
    ).toThrow(/turn/);
  });

  it("a bidder who can't outbid the price drops out", () => {
    let g = withState(started(IDS), { round: 2 });
    const nominator = st(g).current!;
    const other = st(g).order.find((p) => p !== nominator)!;
    const plant = st(g).market[1];
    g = {
      ...g,
      state: { ...st(g), money: { ...st(g).money, [other]: plant } },
    };
    g = actAsCurrent(g, { type: "nominate", plant });
    expect(st(g).auction).toBeNull();
    expect(st(g).plants[nominator].map((p) => p.number)).toContain(plant);
  });
});

describe("plant limit", () => {
  it("is four plants for 2 to 4 players and three for 5 or 6", () => {
    expect([2, 3, 4, 5, 6].map(maxPlants)).toEqual([4, 4, 4, 3, 3]);
  });

  it("makes a 5-player game scrap when buying a fourth plant", () => {
    const ids = ["a", "b", "c", "d", "e"];
    let g = withState(started(ids), { round: 2 });
    const s = st(g);
    const owned = [3, 4, 33].map((number) => ({
      number,
      stored: emptyStock(),
    }));
    g = withState(g, { current: "a", plants: { ...s.plants, a: owned } });
    g = actAsCurrent(g, { type: "nominate", plant: st(g).market[1] });
    while (st(g).auction)
      g = reduce(
        g,
        { type: "fold" },
        st(g).auction!.active[st(g).auction!.turn],
      );
    expect(st(g).pendingScrap).toBe("a");
  });
});

describe("fourth plant (rulebook: scrap one)", () => {
  it("forces a scrap, moves its tokens where they fit, and blocks other moves until done", () => {
    let g = withState(started(IDS), { round: 2 });
    const s = st(g);
    const alice = [
      { number: 5, stored: { ...emptyStock(), coal: 1 } }, // hybrid, cap 4
      { number: 33, stored: emptyStock() }, // eco
      { number: 14, stored: { ...emptyStock(), garbage: 2 } }, // garbage, cap 4
      { number: 42, stored: emptyStock() }, // coal, holds the fourth slot
    ];
    g = withState(g, { current: "alice", plants: { ...s.plants, alice } });
    const plant = st(g).market[1];
    const bob = "bob";
    g = actAsCurrent(g, { type: "nominate", plant });
    g = reduce(g, { type: "fold" }, bob);

    expect(st(g).pendingScrap).toBe("alice");
    // Bob can't act while Alice must scrap.
    expect(() => reduce(g, { type: "pass" }, bob)).toThrow(/must scrap/);
    // She can't scrap the plant she just bought.
    expect(() => reduce(g, { type: "scrap", plant }, "alice")).toThrow(
      /just bought/,
    );

    const supplyBefore = st(g).supply.garbage;
    g = reduce(g, { type: "scrap", plant: 14 }, "alice");
    expect(st(g).pendingScrap).toBeNull();
    expect(st(g).plants.alice.map((p) => p.number)).not.toContain(14);
    // Tokens are conserved: the 2 garbage are either on the remaining plants or back in the supply.
    const garbageOnPlants = st(g).plants.alice.reduce(
      (sum, p) => sum + p.stored.garbage,
      0,
    );
    expect(garbageOnPlants + st(g).supply.garbage).toBe(supplyBefore + 2);
  });

  it("moves tokens onto another plant that can store them", () => {
    let g = withState(started(IDS), { round: 2 });
    const s = st(g);
    const alice = [
      { number: 10, stored: { ...emptyStock(), coal: 2 } }, // coal, cap 4
      { number: 33, stored: emptyStock() },
      { number: 15, stored: { ...emptyStock(), coal: 1 } }, // coal, cap 4
      { number: 14, stored: emptyStock() }, // garbage, can't hold coal
    ];
    g = withState(g, { current: "alice", plants: { ...s.plants, alice } });
    const plant = st(g).market[1];
    g = actAsCurrent(g, { type: "nominate", plant });
    g = reduce(g, { type: "fold" }, "bob");
    g = reduce(g, { type: "scrap", plant: 10 }, "alice");
    // Plant 10 held 2 coal and plant 15 holds 1 with room for 3 more, so nothing returns to the supply.
    const coalOnPlants = st(g).plants.alice.reduce(
      (sum, p) => sum + p.stored.coal,
      0,
    );
    expect(coalOnPlants).toBe(3);
    expect(st(g).supply.coal).toBe(0);
  });
});

describe("building (rulebook, Phase 4)", () => {
  it("charges 10 for a first house, then connection costs", () => {
    let g = withState(started(IDS), {
      round: 2,
      phase: "build",
      current: "alice",
      done: [],
    });
    g = actAsCurrent(g, { type: "buildCity", city: "ham" });
    expect(st(g).money.alice).toBe(40);
    const linked = distancesFrom(["ham"]).lub;
    expect(buildCost(st(g), "alice", "lub")).toBe(10 + linked);
  });

  it("allows one house per city in Step 1, and two in Step 2", () => {
    let g = withState(started(IDS), {
      round: 2,
      phase: "build",
      current: "alice",
      done: [],
    });
    g = actAsCurrent(g, { type: "buildCity", city: "ham" });
    g = withState(g, { current: "bob", done: [] });
    expect(() => actAsCurrent(g, { type: "buildCity", city: "ham" })).toThrow(
      /no room in Step 1/,
    );

    g = withState(g, { step: 2 });
    expect(buildCost(st(g), "bob", "ham")).toBe(15);
    g = actAsCurrent(g, { type: "buildCity", city: "ham" });
    expect(st(g).houses.ham).toEqual(["alice", "bob"]);
  });

  it("allows three houses in Step 3, costing 20 for the third", () => {
    const g = withState(started(IDS), {
      step: 3,
      houses: { ham: ["alice", "bob"] },
    });
    expect(buildCost(g.state as PowerGridState, "carol", "ham")).toBe(20);
  });
});

describe("Step 2 and the end thresholds (rulebook)", () => {
  it("Step 2 starts at 7 cities for 2 to 5 players, 6 for 6 players", () => {
    expect(step2Cities(2)).toBe(7);
    expect(step2Cities(4)).toBe(7);
    expect(step2Cities(6)).toBe(6);
  });

  it("the end threshold is 18 for two players, 17 for three or four", () => {
    expect(endCities(2)).toBe(18);
    expect(endCities(3)).toBe(17);
    expect(endCities(4)).toBe(17);
  });

  it("starts Step 2 at the beginning of Phase 5 once a player reaches 7 cities", () => {
    const cities = CITIES.slice(0, 7);
    const houses: Record<string, string[]> = {};
    for (const c of cities) houses[c.id] = ["alice"];
    let g = withState(started(IDS), {
      round: 2,
      phase: "build",
      houses,
      current: "bob",
      done: [],
    });
    g = finishRound(g);
    expect(st(g).step).toBe(2);
    expect(st(g).market).toHaveLength(8);
  });
});

describe("bureaucracy (rulebook, Phase 5)", () => {
  it("uses the payout table, with 150 from 20 cities up", () => {
    expect(payout(0)).toBe(10);
    expect(payout(1)).toBe(22);
    expect(payout(10)).toBe(105);
    expect(payout(20)).toBe(150);
    expect(payout(25)).toBe(150);
  });

  it("uses the refill table for the player count and step", () => {
    expect(refillAmount(2, "coal", 2)).toBe(4);
    expect(refillAmount(5, "garbage", 3)).toBe(5);
    expect(refillAmount(6, "uranium", 2)).toBe(3);
  });

  it("pays the income for cities powered, and pays 10 for none", () => {
    let g = withState(started(IDS), {
      round: 2,
      phase: "bureaucracy",
      current: "alice",
      done: [],
    });
    expect(payout(0)).toBe(10);
    g = reduce(g, { type: "power", plants: [] }, "alice");
    expect(st(g).money.alice).toBe(50 + payout(0));
  });

  it("uses the tokens a plant needs and returns them to the supply", () => {
    const s = st(started(IDS));
    let g = withState(started(IDS), {
      round: 2,
      phase: "bureaucracy",
      current: "alice",
      done: [],
      plants: {
        ...s.plants,
        alice: [{ number: 10, stored: { ...emptyStock(), coal: 4 } }],
      },
      houses: { ham: ["alice"], lub: ["alice"] },
    });
    g = reduce(g, { type: "power", plants: [10] }, "alice");
    expect(st(g).plants.alice[0].stored.coal).toBe(2);
    expect(st(g).supply.coal).toBe(2);
    // Plant 10 powers 2 cities, and the player owns 2.
    expect(st(g).money.alice).toBe(50 + payout(2));
  });

  it("refuses to run a plant short of tokens", () => {
    const s = st(started(IDS));
    const g = withState(started(IDS), {
      round: 2,
      phase: "bureaucracy",
      current: "alice",
      done: [],
      plants: { ...s.plants, alice: [{ number: 10, stored: emptyStock() }] },
    });
    expect(() => reduce(g, { type: "power", plants: [10] }, "alice")).toThrow(
      /needs 2 tokens/,
    );
  });

  it("starts the next round in player order by cities, then highest plant", () => {
    const s = st(started(IDS));
    const [a, b] = s.order;
    let g = withState(started(IDS), {
      round: 2,
      phase: "bureaucracy",
      current: a,
      done: [],
      houses: { ham: [b], lub: [b], kie: [a] },
    });
    g = finishRound(g);
    expect(st(g).round).toBe(3);
    expect(st(g).order[0]).toBe(b);
  });
});

describe("Step 3 (rulebook)", () => {
  it("when the card is drawn in Phase 2, it counts as the highest plant and Step 3 begins in Phase 3", () => {
    let g = withState(started(IDS), {
      round: 2,
      deck: [],
      step3InDeck: true,
      collected: [30, 31],
    });
    const nominator = st(g).current!;
    const other = st(g).order.find((p) => p !== nominator)!;
    g = actAsCurrent(g, { type: "nominate", plant: st(g).market[0] });
    g = reduce(g, { type: "fold" }, other);
    // Now the nominator has bought; the other player passes to finish Phase 2.
    g = actAsCurrent(g, { type: "pass" });

    expect(st(g).phase).toBe("resources");
    expect(st(g).step).toBe(3);
    expect(st(g).market).toHaveLength(6);
    expect(st(g).step3InDeck).toBe(false);
    expect(st(g).collected).toEqual([]);
  });

  it("in Step 3 all six market plants are biddable", () => {
    const g = withState(started(IDS), { step: 3 });
    const plant = st(g).market[5];
    expect(() => actAsCurrent(g, { type: "nominate", plant })).not.toThrow();
  });
});

describe("the final round (rulebook, End of the game)", () => {
  it("scores by cities powered, with no income, and ends the game", () => {
    const houses: Record<string, string[]> = {};
    for (const c of CITIES.slice(0, 18)) houses[c.id] = ["alice"];
    const s = st(started(IDS));
    let g = withState(started(IDS), {
      round: 2,
      phase: "build",
      current: "bob",
      done: [],
      houses,
      plants: { ...s.plants, alice: [{ number: 33, stored: emptyStock() }] },
    });
    // Build phase: both players finish. Alice has 18 cities, the threshold for two players.
    while (st(g).phase === "build") g = actAsCurrent(g, { type: "doneBuild" });
    // Bureaucracy in the final round: each player chooses the plants that power the most cities.
    while (g.status !== "finished" && st(g).phase === "bureaucracy") {
      const pid = st(g).current!;
      g = reduce(
        g,
        { type: "power", plants: pid === "alice" ? [33] : [] },
        pid,
      );
    }
    expect(g.status).toBe("finished");
    expect(st(g).results!.winners).toEqual(["alice"]);
    // Money doesn't change in the final scoring round.
    expect(st(g).money.alice).toBe(50);
  });
});

describe("random games", () => {
  // Deterministic random numbers so a failure can be reproduced.
  function seeded(seed: number): () => number {
    let x = seed;
    return () => {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      return x / 0x80000000;
    };
  }

  // Tries candidate actions in random order and applies the first one the rules accept.
  function playRandomAction(g: GameDoc, rnd: () => number): GameDoc {
    const s = st(g);
    const candidates: { pid: string; action: PowerGridAction }[] = [];
    const pick = <T>(items: T[]): T => items[Math.floor(rnd() * items.length)];
    const resources: ("coal" | "oil" | "garbage" | "uranium")[] = [
      "coal",
      "oil",
      "garbage",
      "uranium",
    ];

    if (s.pendingScrap) {
      const owned = s.plants[s.pendingScrap] ?? [];
      for (const op of owned)
        candidates.push({
          pid: s.pendingScrap,
          action: { type: "scrap", plant: op.number },
        });
    } else if (s.phase === "auction") {
      if (s.auction) {
        const bidder = s.auction.active[s.auction.turn];
        candidates.push({
          pid: bidder,
          action: {
            type: "bid",
            amount: s.auction.price + 1 + Math.floor(rnd() * 6),
          },
        });
        candidates.push({ pid: bidder, action: { type: "fold" } });
      } else {
        const row = s.step === 3 ? s.market : s.market.slice(0, 4);
        candidates.push({
          pid: s.current!,
          action: { type: "nominate", plant: pick(row) },
        });
        candidates.push({ pid: s.current!, action: { type: "pass" } });
      }
    } else if (s.phase === "resources") {
      for (const op of s.plants[s.current!] ?? []) {
        const data = plantData(op.number);
        if (data.fuel.length === 0) continue;
        candidates.push({
          pid: s.current!,
          action: {
            type: "buyResource",
            plant: op.number,
            resource: pick(data.fuel),
            units: 1 + Math.floor(rnd() * 3),
          },
        });
      }
      candidates.push({
        pid: s.current!,
        action: {
          type: "buyResource",
          plant: 0,
          resource: pick(resources),
          units: 1,
        },
      });
      candidates.push({ pid: s.current!, action: { type: "doneResources" } });
    } else if (s.phase === "build") {
      candidates.push({
        pid: s.current!,
        action: { type: "buildCity", city: pick(CITIES).id },
      });
      candidates.push({ pid: s.current!, action: { type: "doneBuild" } });
    } else {
      const runnable = (s.plants[s.current!] ?? [])
        .filter((op) => storedAtLeast(op, plantData(op.number).inputs))
        .map((op) => op.number);
      candidates.push({
        pid: s.current!,
        action: { type: "power", plants: runnable },
      });
      candidates.push({
        pid: s.current!,
        action: { type: "power", plants: [] },
      });
    }

    for (const c of candidates) {
      try {
        return reduce(g, c.action, c.pid);
      } catch {
        // Not legal here; try the next candidate.
      }
    }
    throw new Error(`no legal action in ${s.phase}`);
  }

  function storedAtLeast(
    op: { stored: Record<string, number> },
    n: number,
  ): boolean {
    return Object.values(op.stored).reduce((a, b) => a + b, 0) >= n;
  }

  function checkInvariants(s: PowerGridState) {
    for (const p of s.order) {
      expect(s.money[p]).toBeGreaterThanOrEqual(0);
      // One over the limit is allowed only while that player is scrapping.
      expect((s.plants[p] ?? []).length).toBeLessThanOrEqual(
        maxPlants(s.order.length) + (s.pendingScrap === p ? 1 : 0),
      );
    }
    for (const c of CITIES) {
      const houses = s.houses[c.id] ?? [];
      expect(houses.length).toBeLessThanOrEqual(s.step);
      expect(new Set(houses).size).toBe(houses.length);
    }
    expect(s.market.length).toBeLessThanOrEqual(8);
    for (const r of ["coal", "oil", "garbage", "uranium"] as const) {
      expect(s.supply[r]).toBeGreaterThanOrEqual(0);
      for (const n of s.resourceSpaces[r]) expect(n).toBeGreaterThanOrEqual(0);
    }
  }

  for (const [seed, players] of [
    [1, 2],
    [7, 3],
    [42, 4],
    [5, 5],
    [9, 6],
  ] as [number, number][]) {
    it(`plays a full game to the end (seed ${seed}, ${players} players)`, () => {
      const rnd = seeded(seed);
      const spy = jest.spyOn(Math, "random").mockImplementation(rnd);
      try {
        const ids = ["p1", "p2", "p3", "p4", "p5", "p6"].slice(0, players);
        let g = startedReal(ids);
        for (let step = 0; step < 100000 && g.status !== "finished"; step++) {
          g = playRandomAction(g, rnd);
          checkInvariants(st(g));
        }
        expect(g.status).toBe("finished");
        expect(st(g).results!.winners.length).toBeGreaterThan(0);
      } finally {
        spy.mockRestore();
      }
    });
  }
});
