import { GameDoc } from "../../types";
import { CARD_INDEX } from "./cardIndex";
import { CARDS, EVENTS, RIVER_TILES } from "./data";
import { allLocs, newGame, parseAction, playableCards, playVia, reduce, TRACK_END, workerProblem } from "./rules";
import { journeyWinner, scorePlayer } from "./scoring";
import { COLORS, DuoAction, DuoState, RESOURCES, Resources } from "./types";

const A = "alice";
const B = "bob";

function waiting(): GameDoc<DuoState> {
  return {
    gameType: "everdellDuo",
    maxPlayers: 2,
    createdAt: 0,
    createdBy: A,
    status: "waiting",
    players: [
      { id: A, name: "Alice" },
      { id: B, name: "Bob" },
    ],
  };
}

// A started game where Alice is the Hare and to move, with both players' hands empty.
// `setup` can then place cards; `take` removes them from wherever they were dealt.
function game(setup: (s: DuoState) => void = () => {}): GameDoc<DuoState> {
  const s = newGame([A, B], 1);
  s.hare = A;
  s.tortoise = B;
  s.current = A;
  for (const p of [A, B]) {
    s.deck.push(...s.players[p].hand);
    s.players[p].hand = [];
  }
  setup(s);
  return { ...waiting(), status: "started", state: s };
}

function take(s: DuoState, id: string): string {
  s.deck = s.deck.filter((c) => c !== id);
  const slot = s.meadow.indexOf(id);
  if (slot !== -1) s.meadow[slot] = s.deck.shift()!;
  return id;
}
const hand = (s: DuoState, p: string, ...ids: string[]) => ids.forEach((id) => s.players[p].hand.push(take(s, id)));
const city = (s: DuoState, p: string, ...ids: string[]) => ids.forEach((id) => s.players[p].city.push(take(s, id)));
const give = (s: DuoState, p: string, r: Partial<Resources>) => Object.assign(s.players[p].resources, r);

// Puts a card in a Meadow slot, sending the one there to the bottom of the deck.
function putInMeadow(s: DuoState, slot: number, id: string) {
  take(s, id);
  s.deck.push(s.meadow[slot]!);
  s.meadow[slot] = id;
}

function play(g: GameDoc<DuoState>, player: string, ...actions: DuoAction[]): GameDoc<DuoState> {
  return actions.reduce((doc, a) => reduce(doc, a, player), g);
}
const choose = (...ids: string[]): DuoAction => ({ type: "choose", ids });

describe("component data", () => {
  it("has 80 unique cards, 12 green and 7 of each other color per type", () => {
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(80);
    for (const type of ["construction", "critter"]) {
      for (const color of COLORS) {
        const n = CARDS.filter((c) => c.type === type && c.color === color).length;
        expect([type, color, n]).toEqual([type, color, color === "green" ? 12 : 7]);
      }
    }
  });

  it("has 6 events in each set plus the Faire, and 20 river tiles", () => {
    for (const set of ["A", "B", "C", "D", "E"]) expect(EVENTS.filter((e) => e.set === set)).toHaveLength(6);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(31);
    expect(new Set(RIVER_TILES.map((r) => r.id)).size).toBe(20);
  });

  it("deals one Event from each set, with the Faire always last", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const ids = newGame([A, B], seed).events.map((e) => e.id);
      expect(ids).toHaveLength(6);
      expect(ids[5]).toBe("faire");
      expect(ids.slice(0, 5).map((id) => EVENTS.find((e) => e.id === id)!.set)).toEqual(
        expect.arrayContaining(["A", "B", "C", "D", "E"]),
      );
    }
  });
});

describe("card index", () => {
  it("has the official text of exactly the 80 cards", () => {
    expect(Object.keys(CARD_INDEX).sort()).toEqual(CARDS.map((c) => c.id).sort());
  });

  // The index's wording fixes each card's color, so check the two against each other.
  it("agrees with every card's color and discard cost", () => {
    const wording: Record<string, RegExp> = {
      green: /^When played and when activated/,
      red: /^When you place a worker here/,
      purple: /^At game end/,
    };
    for (const c of CARDS) {
      const text = CARD_INDEX[c.id];
      const color = Object.keys(wording).filter((k) => wording[k].test(text))[0];
      if (color || ["green", "red", "purple"].indexOf(c.color) !== -1) expect([c.id, c.color]).toEqual([c.id, color]);
      expect([c.id, !!c.discardCost]).toEqual([c.id, /^You must discard a card/.test(text)]);
    }
  });
});

describe("replenishing the Meadow", () => {
  it("happens right after drawing from it, so a second draw has 12 cards to choose from", () => {
    const g = game((s) => {
      city(s, A, "clocktower");
      s.cardPoints.clocktower = 2;
    });
    const first = g.state!.meadow[0]!;
    const s = play(g, A, { type: "placeWorker", loc: "farm:3" }, choose(first), choose("yes")).state!;
    expect(s.pending!.options).toHaveLength(12);
  });

  it("waits until after the card is played for the draw-and-play river tile", () => {
    const g = game((s) => {
      s.river = ["meadowPlay", "r1"];
      hand(s, A, "wanderer");
    });
    const asking = play(g, A, { type: "placeWorker", loc: "river:0" }, choose(g.state!.meadow[0]!));
    expect(asking.state!.meadow[0]).toBeNull();
    expect(play(asking, A, choose()).state!.meadow[0]).not.toBeNull();
  });
});

describe("start", () => {
  it("deals the Winter cards and asks the Tortoise to pick from the Meadow", () => {
    const g = reduce(waiting(), { type: "start" }, A);
    const s = g.state!;
    expect(g.status).toBe("started");
    expect(s.pending?.player).toBe(s.tortoise);
    const after = reduce(g, choose(s.meadow[0]!), s.tortoise).state!;
    expect(after.players[s.hare].hand).toHaveLength(3);
    expect(after.players[s.tortoise].hand).toHaveLength(4);
    expect(after.meadow.every((c) => c !== null)).toBe(true);
    expect(after.current).toBe(s.hare);
  });

  it("can only be done by the host, with 2 players", () => {
    expect(() => reduce(waiting(), { type: "start" }, B)).toThrow("host");
    expect(() => reduce({ ...waiting(), players: [{ id: A, name: "Alice" }] }, { type: "start" }, A)).toThrow("2 players");
  });
});

describe("workers", () => {
  it("gains the location's reward, moves the Sun and passes the turn", () => {
    const s = play(game(), A, { type: "placeWorker", loc: "farm:0" }).state!;
    expect(s.players[A].resources.twig).toBe(3);
    expect([s.sun, s.moon, s.current]).toEqual([1, 0, B]);
  });

  it("gains a river tile's fixed resources and the player's choice of any others", () => {
    const g = game((s) => (s.river = ["r11", "r8"]));
    const s = play(g, A, { type: "placeWorker", loc: "river:0" }, choose("pebble")).state!;
    expect(s.players[A].resources).toEqual({ twig: 1, resin: 0, pebble: 1, berry: 0 });
    const s2 = play(g, A, { type: "placeWorker", loc: "river:1" }, choose("berry"), choose("berry")).state!;
    expect(s2.players[A].resources).toEqual({ twig: 0, resin: 0, pebble: 0, berry: 2 });
  });

  it("can't use an occupied location, unless the Bridge has points", () => {
    const g = play(game((s) => city(s, B, "bridge")), A, { type: "placeWorker", loc: "farm:0" });
    expect(() => play(g, B, { type: "placeWorker", loc: "farm:0" })).toThrow("occupied");
    g.state!.cardPoints.bridge = 3;
    const s = play(g, B, { type: "placeWorker", loc: "farm:0" }).state!;
    expect(s.players[B].resources.twig).toBe(3);
    expect(s.cardPoints.bridge).toBe(2);
  });

  it("pays the owner of a red card in the other city", () => {
    const s = play(game((x) => city(x, B, "market")), A, { type: "placeWorker", loc: "card:market" }).state!;
    expect(s.players[A].resources).toEqual({ twig: 1, resin: 1, pebble: 1, berry: 1 });
    expect(s.players[B].points).toBe(1);
  });

  it("stops when the Sun is at the end or all workers are placed", () => {
    expect(() => play(game((s) => (s.sun = TRACK_END)), A, { type: "placeWorker", loc: "farm:0" })).toThrow("Sun");
    const busy = game((s) => (s.workers = ["farm:1", "farm:2", "farm:3"].map((loc) => ({ player: A, loc }))));
    expect(() => play(busy, A, { type: "placeWorker", loc: "farm:0" })).toThrow("All your workers");
  });

  it("offers to activate a Farm twice with the Clocktower", () => {
    const g = game((s) => {
      city(s, A, "clocktower");
      s.cardPoints.clocktower = 2;
    });
    const s = play(g, A, { type: "placeWorker", loc: "farm:0" }, choose("yes")).state!;
    expect(s.players[A].resources.twig).toBe(6);
    expect(s.cardPoints.clocktower).toBe(1);
  });
});

describe("events", () => {
  const withEvent = (id: string, setup: (s: DuoState) => void) =>
    game((s) => {
      s.events[0] = { id, claimedBy: null };
      setup(s);
    });

  it("needs the listed cards, then gives the tile and the board reward", () => {
    const g = withEvent("bountifulharvest", (s) => city(s, A, "mine", "barn", "harbor"));
    expect(() => play(g, A, { type: "placeWorker", loc: "event:0" })).toThrow("requirements");
    city(g.state!, A, "farmer");
    const s = play(g, A, { type: "placeWorker", loc: "event:0" }).state!;
    expect(s.events[0].claimedBy).toBe(A);
    expect(s.players[A].resources.twig).toBe(1);
    expect(scorePlayer(s, A).events).toBe(5);
    expect(workerProblem(s, B, "event:0")).toContain("already");
  });

  it("marks exactly the placeholder Events with a *", () => {
    for (const e of EVENTS) {
      expect([e.name, /\*$/.test(e.name)]).toEqual([e.name, e.source === "placeholder"]);
      expect(e.id).not.toContain("*");
    }
  });

  it("can need cards of one color other than green", () => {
    const g = withEvent("edgeofthemap", (s) => city(s, A, "mine", "barn", "farmer", "inn", "market", "wall"));
    expect(workerProblem(g.state!, A, "event:0")).toContain("requirements");
    city(g.state!, A, "shepherd");
    expect(workerProblem(g.state!, A, "event:0")).toBeNull();
  });

  it("can count the hand, the whole city and all resources", () => {
    const g = withEvent("farshoretreaty", (s) => hand(s, A, "mine", "barn", "inn", "wall", "king"));
    const s = g.state!;
    expect(workerProblem(s, A, "event:0")).toContain("requirements");
    hand(s, A, "queen");
    expect(workerProblem(s, A, "event:0")).toBeNull();

    s.events[0].id = "balloontour";
    city(s, A, "farmer", "miller", "monk", "baker", "doctor", "bard", "judge");
    expect(workerProblem(s, A, "event:0")).toContain("requirements");
    city(s, A, "fool");
    expect(workerProblem(s, A, "event:0")).toBeNull();

    s.events[0].id = "foedefeated";
    s.players[A].city = ["farmer"];
    give(s, A, { twig: 2, resin: 1, berry: 1 });
    expect(workerProblem(s, A, "event:0")).toContain("requirements"); // 5, below 6
    give(s, A, { pebble: 1 });
    expect(workerProblem(s, A, "event:0")).toBeNull();
    city(s, B, "miller");
    give(s, B, { twig: 5 });
    expect(workerProblem(s, A, "event:0")).toContain("requirements"); // tie
  });

  it("needs more than the opponent, the minimum, and at least one of each", () => {
    const g = withEvent("tourism", (s) => {
      city(s, A, "farmer");
      give(s, A, { berry: 3 });
    });
    expect(workerProblem(g.state!, A, "event:0")).toBeNull();
    give(g.state!, B, { berry: 4 });
    expect(workerProblem(g.state!, A, "event:0")).toContain("requirements"); // tie
    give(g.state!, B, { berry: 0 });
    give(g.state!, A, { berry: 2 });
    expect(workerProblem(g.state!, A, "event:0")).toContain("requirements"); // below 4
    g.state!.players[A].city = [];
    give(g.state!, A, { berry: 9 });
    expect(workerProblem(g.state!, A, "event:0")).toContain("requirements"); // no critter
  });
});

describe("playing cards", () => {
  it("pays the cost, activates the card and moves the Moon", () => {
    const g = game((s) => {
      hand(s, A, "mine");
      give(s, A, { twig: 1, resin: 1 });
    });
    const s = play(g, A, { type: "playCard", card: "mine" }).state!;
    expect(s.players[A].resources).toEqual({ twig: 0, resin: 0, pebble: 1, berry: 0 });
    expect(s.players[A].city).toEqual(["mine"]);
    expect([s.sun, s.moon, s.current]).toEqual([0, 1, B]);
  });

  it("says when a card is only playable through an ability", () => {
    const g = (berries: number) =>
      game((s) => {
        hand(s, A, "historian");
        city(s, A, "innkeeper");
        give(s, A, { berry: berries });
      }).state!;
    expect(playableCards(g(1), A)).toContain("historian");
    expect(playVia(g(1), A, "historian")).toEqual(["the Innkeeper"]);
    expect(playVia(g(4), A, "historian")).toEqual([]);
  });

  it("hides scores by default, unless the host turns that off", () => {
    expect(reduce(waiting(), { type: "start" }, A).state!.hideScores).toBe(true);
    expect(reduce(waiting(), { type: "start", hideScores: false }, A).state!.hideScores).toBe(false);
    expect(parseAction({ type: "start", hideScores: false })).toEqual({ type: "start", hideScores: false });
  });

  it("only reaches Meadow cards next to the Sun or Moon", () => {
    const setup = (slot: number) =>
      game((s) => {
        putInMeadow(s, slot, "mine");
        give(s, A, { twig: 1, resin: 1 });
        s.sun = 2;
        s.moon = 4;
      });
    const reachable = Array.from({ length: 12 }, (_, i) => i).filter(
      (i) => playableCards(setup(i).state!, A).indexOf("mine") !== -1,
    );
    expect(reachable).toEqual([1, 2, 3, 4, 7, 8, 9, 10]);
    const s = play(setup(1), A, { type: "playCard", card: "mine" }).state!;
    expect(s.meadow[1]).not.toBeNull();
    expect(s.meadow).not.toContain("mine");
  });

  it("rejects cards the player can't afford", () => {
    expect(() => play(game((s) => hand(s, A, "mine")), A, { type: "playCard", card: "mine" })).toThrow("can't pay");
  });

  it("plays a critter free with an Occupied token, once per color", () => {
    const g = game((s) => {
      city(s, A, "mine", "barn");
      hand(s, A, "miller", "farmer");
      s.players[A].occupied = 2;
    });
    const g2 = play(g, A, { type: "playCard", card: "miller" }, choose("mine"));
    expect(g2.state!.housed).toEqual(["mine"]);
    expect(g2.state!.players[A].occupied).toBe(1);
    g2.state!.current = A;
    give(g2.state!, A, { berry: 0 });
    expect(playableCards(g2.state!, A)).not.toContain("farmer");
  });

  it("lets the Judge swap one resource of the cost", () => {
    const g = game((s) => {
      city(s, A, "judge");
      hand(s, A, "mine");
      give(s, A, { twig: 2 });
    });
    expect(play(g, A, { type: "playCard", card: "mine" }).state!.players[A].resources.twig).toBe(0);
  });

  it("combines a star ability with the Courthouse, but not two star abilities", () => {
    const g = game((s) => {
      city(s, A, "crane", "courthouse", "dungeon");
      s.cardPoints.courthouse = 3;
      hand(s, A, "ferry", "farmer"); // Ferry costs 4
    });
    const asking = play(g, A, { type: "playCard", card: "ferry" });
    expect(asking.state!.pending!.options.map((o) => o.id)).toEqual(["pay:crane:court", "pay:dungeon:court"]);
    const s = play(asking, A, choose("pay:crane:court")).state!;
    expect(s.players[A].city).not.toContain("crane");
    expect(s.discard).toContain("crane");
    expect(s.cardPoints.courthouse).toBe(2);
  });

  it("uses the Dungeon at most twice", () => {
    const g = game((s) => {
      city(s, A, "dungeon");
      s.tucked.dungeon = [take(s, "king"), take(s, "queen")];
      hand(s, A, "mine", "farmer");
    });
    expect(playableCards(g.state!, A)).toEqual([]);
  });

  it("triggers the opponent's Sky Bridge and the player's own blue cards", () => {
    const g = game((s) => {
      city(s, B, "skybridge", "diplomat");
      city(s, A, "gazette", "masterbuilder", "stargazer");
      hand(s, A, "mine");
      give(s, A, { twig: 1, resin: 1 });
    });
    const s = play(g, A, { type: "playCard", card: "mine" }, choose("twig")).state!;
    expect(s.players[B].points).toBe(1);
    expect(s.players[A].points).toBe(1);
    expect(s.players[A].resources.twig).toBe(1);
  });
});

describe("every card", () => {
  it.each(CARDS.map((c) => c.id))("%s can be played", (id) => {
    const g = game((s) => {
      hand(s, A, id, id === "mine" ? "barn" : "mine");
      give(s, A, { twig: 9, resin: 9, pebble: 9, berry: 9 });
    });
    const s = play(g, A, { type: "playCard", card: id }).state!;
    expect(s.players[A].city).toContain(id);
  });
});

describe("choices", () => {
  const peddling = () =>
    game((s) => {
      hand(s, A, "peddler");
      give(s, A, { berry: 2, twig: 1 });
    });

  it("can be cancelled until something hidden is revealed", () => {
    const g = peddling();
    const asking = play(g, A, { type: "playCard", card: "peddler" });
    expect(asking.state!.pending!.prompt).toContain("Peddler");
    expect(play(asking, A, { type: "cancel" }).state).toEqual(g.state);

    const drawn = play(game(), A, { type: "placeWorker", loc: "farm:2" });
    expect(() => play(drawn, A, { type: "cancel" })).toThrow("taken back");
  });

  it("rejects invalid answers, other actions and other players", () => {
    const asking = play(peddling(), A, { type: "playCard", card: "peddler" });
    expect(() => play(asking, A, choose("berry:0"))).toThrow("options");
    expect(() => play(asking, A, { type: "placeWorker", loc: "farm:0" })).toThrow("current choice");
    expect(() => play(asking, B, choose("twig:0"))).toThrow("other player");
    const s = play(asking, A, choose("twig:0"), choose("pebble"), choose("resin")).state!;
    expect(s.players[A].resources).toEqual({ twig: 0, resin: 1, pebble: 1, berry: 0 });
  });

  it("doesn't let Conductor and the copy-worker tile loop", () => {
    const g = game((s) => {
      city(s, A, "conductor");
      s.river = ["copyWorker", "r1"];
    });
    const s = play(g, A, { type: "placeWorker", loc: "card:conductor" }, choose("river:0")).state!;
    expect(s.pending).toBeNull(); // its own worker is the only one, and it's being resolved
    expect(s.players[A].points).toBe(1);
  });
});

describe("picking and trading cards", () => {
  it("draws from the deck or anywhere in the Meadow, moving either token", () => {
    const g = game();
    const id = g.state!.meadow[11]!;
    const s = play(g, A, { type: "pickCard", from: id, move: "moon" }).state!;
    expect(s.players[A].hand).toEqual([id]);
    expect(s.meadow[11]).not.toBeNull();
    expect(s.moon).toBe(1);
    const s2 = play(g, A, { type: "pickCard", from: "deck", move: "sun" }).state!;
    expect(s2.sun).toBe(1);
  });

  it("trades 2 cards for a resource without ending the turn", () => {
    const g = game((s) => hand(s, A, "mine", "barn"));
    expect(() => play(g, A, { type: "tradeCards", cards: ["mine"] })).toThrow("pairs");
    const s = play(g, A, { type: "tradeCards", cards: ["mine", "barn"] }, choose("pebble")).state!;
    expect(s.players[A].resources.pebble).toBe(1);
    expect(s.discard).toEqual(["mine", "barn"]);
    expect(s.current).toBe(A);
  });
});

describe("seasons", () => {
  it("starts Spring with production, new river tiles and the Tortoise to move", () => {
    const g = game((s) => {
      s.sun = TRACK_END;
      s.moon = TRACK_END - 1;
      s.workers = [{ player: B, loc: "farm:0" }];
      city(s, A, "mine");
      city(s, B, "teahouse", "farmer");
    });
    const river = g.state!.river;
    const asking = play(g, A, { type: "pickCard", from: "deck", move: "moon" });
    expect(asking.state!.pending!.player).toBe(B);
    const s = play(asking, B, choose("berry")).state!;
    expect([s.season, s.sun, s.moon, s.current]).toEqual([1, 0, 0, B]);
    expect(s.workers).toEqual([]);
    expect(s.river).not.toEqual(river);
    expect(s.players[A].resources.pebble).toBe(1);
    expect(s.players[A].hand).toHaveLength(2);
    expect(s.players[B].points).toBe(2);
    expect(s.players[B].resources.berry).toBe(1);
  });

  it("ends the game after Autumn", () => {
    const g = game((s) => {
      s.season = 3;
      s.sun = TRACK_END;
      s.moon = TRACK_END - 1;
      city(s, A, "king");
    });
    const end = play(g, A, { type: "pickCard", from: "deck", move: "moon" });
    expect(end.status).toBe("finished");
    const score = end.state!.results!.scores[0];
    // King 2, Journey 5, and the King's 2 for the Journey.
    expect(score).toMatchObject({ id: A, cards: 2, purple: 2, journey: 5, total: 9 });
    expect(end.state!.results!.winners).toEqual([A]);
  });
});

describe("scoring", () => {
  it("counts purple cards, tokens left on cards and Occupied tokens", () => {
    const s = game((x) => {
      city(x, A, "castle", "theater", "palace", "evertree", "bridge", "mine");
      x.cardPoints.bridge = 2;
      x.players[A].points = 4;
      x.players[A].occupied = 1;
      x.housed = ["mine"];
    }).state!;
    // Castle 6 constructions, Theater 2x2, Palace 1 color (purple) with 3+, Ever Tree 4 purple x2.
    expect(scorePlayer(s, A)).toMatchObject({ purple: 6 + 4 + 2 + 8, tokens: 6 });
    expect(journeyWinner(s)).toBe(A);
  });
});

describe("parseAction", () => {
  it("rejects malformed actions", () => {
    expect(() => parseAction(null)).toThrow();
    expect(() => parseAction({ type: "nope" })).toThrow("Unknown");
    expect(() => parseAction({ type: "pickCard", from: "deck", move: "up" })).toThrow("Sun or the Moon");
    expect(() => parseAction({ type: "choose", ids: [1] })).toThrow("ids");
    expect(parseAction({ type: "choose", ids: ["a"], extra: 1 })).toEqual({ type: "choose", ids: ["a"] });
  });
});

// Random full games: every state must be legal, storable, and never stuck.
describe("simulation", () => {
  let seed = 7;
  const rand = (n: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor((seed / 0x80000000) * n);
  };
  const oneOf = <T,>(items: T[]): T => items[rand(items.length)];

  function randomMove(s: DuoState): { by: string; action: DuoAction } {
    if (s.pending) {
      const { player, options, min, max } = s.pending;
      const pool = options.map((o) => o.id);
      // Mostly take optional effects, so that deep chains get covered.
      let n = min + rand(max - min + 1);
      if (n === 0 && rand(3) > 0) n = 1;
      const ids: string[] = [];
      while (ids.length < n) ids.push(pool.splice(rand(pool.length), 1)[0]);
      return { by: player, action: { type: "choose", ids } };
    }
    const p = s.current!;
    const me = s.players[p];
    const plays = playableCards(s, p);
    const locs = allLocs(s).filter((l) => !workerProblem(s, p, l));
    const events = locs.filter((l) => l.indexOf("event:") === 0);
    if (events.length > 0) return { by: p, action: { type: "placeWorker", loc: events[0] } };
    if (plays.length > 0 && rand(4) > 0) return { by: p, action: { type: "playCard", card: oneOf(plays) } };
    if (locs.length > 0 && rand(5) > 0) return { by: p, action: { type: "placeWorker", loc: oneOf(locs) } };
    if (me.hand.length > 6) return { by: p, action: { type: "tradeCards", cards: me.hand.slice(0, 2) } };
    const move = s.sun >= TRACK_END ? "moon" : s.moon >= TRACK_END ? "sun" : oneOf<"sun" | "moon">(["sun", "moon"]);
    const meadow = s.meadow.filter((c): c is string => c !== null);
    return { by: p, action: { type: "pickCard", from: oneOf(["deck", ...meadow]), move } };
  }

  // Firestore can't store undefined, or arrays directly inside arrays.
  function checkStorable(v: unknown, inArray = false): void {
    if (v === undefined) throw new Error("undefined in state");
    if (Array.isArray(v)) {
      if (inArray) throw new Error("nested array in state");
      v.forEach((x) => checkStorable(x, true));
    } else if (v && typeof v === "object") Object.values(v).forEach((x) => checkStorable(x));
  }

  function checkState(s: DuoState) {
    checkStorable(s);
    for (const p of [s.hare, s.tortoise]) {
      const me = s.players[p];
      for (const r of RESOURCES) if (!(me.resources[r] >= 0)) throw new Error(`${r}: ${me.resources[r]}`);
      if (me.occupied < 0 || me.points < 0) throw new Error("negative tokens");
      if (s.workers.filter((w) => w.player === p).length > 3) throw new Error("too many workers");
    }
    if (Object.values(s.cardPoints).some((n) => n < 0)) throw new Error("negative card points");
    if (s.pending) return; // a card can be between places in the middle of an action
    const cards = [
      ...s.deck,
      ...s.discard,
      ...s.meadow.filter((c) => c !== null),
      ...s.players[s.hare].hand,
      ...s.players[s.hare].city,
      ...s.players[s.tortoise].hand,
      ...s.players[s.tortoise].city,
      ...Object.values(s.tucked).reduce((a, b) => a.concat(b), []),
    ];
    if (cards.length !== 80 || new Set(cards).size !== 80) throw new Error(`cards: ${cards.length}`);
  }

  it("plays 300 random games to the end", () => {
    // Starting a game shuffles with Math.random; seed it so every run plays the same games.
    const random = jest.spyOn(Math, "random").mockImplementation(() => rand(1000000) / 1000000);
    for (let i = 0; i < 300; i++) {
      let g = reduce(waiting(), { type: "start" }, A);
      let steps = 0;
      const moves: string[] = [];
      try {
        while (g.status !== "finished") {
          const { by, action } = randomMove(g.state!);
          moves.push(`${by} ${JSON.stringify(action)}`);
          const before = JSON.stringify(g);
          const next = reduce(g, action, by);
          if (JSON.stringify(g) !== before) throw new Error("the reducer changed its input");
          g = next;
          checkState(g.state!);
          if (++steps > 2000) throw new Error("game doesn't end");
        }
      } catch (err) {
        throw new Error(`game ${i}: ${(err as Error).message}\n${moves.slice(-8).join("\n")}`);
      }
    }
    random.mockRestore();
  });
});
