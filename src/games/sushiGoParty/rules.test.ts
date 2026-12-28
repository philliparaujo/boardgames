import { GameDoc } from "../../types";
import { Kind } from "./data";
import { earlierCards, effOf, fruitIcons, parseAction, reduce, scoreRound } from "./rules";
import { FRUIT_CARDS, label } from "./data";
import { Played, SgpCard, SgpState } from "./types";

// --- Helpers ----------------------------------------------------------------------

function waitingGame(n: number): GameDoc<SgpState> {
  const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
  return { gameType: "sushiGoParty", maxPlayers: 8, createdAt: 0, createdBy: "p0", status: "waiting", players };
}

function startedGame(n: number, menu = "sushiGo"): GameDoc<SgpState> {
  return reduce(waitingGame(n), { type: "start", menu }, "p0");
}

function withState(game: GameDoc<SgpState>, change: (s: SgpState) => void): GameDoc<SgpState> {
  const s = JSON.parse(JSON.stringify(game.state)) as SgpState;
  change(s);
  return { ...game, state: s };
}

// A card already in front of a player, played on an earlier turn of round 1.
function played(id: number, kind: Kind, v?: string, extra: Partial<Played> = {}): Played {
  return { id, card: { id, kind, v }, turn: 0, ...extra };
}

// A scoring-only state with the given tableaus for players p0, p1, ...
function tableauState(tables: Played[][]): SgpState {
  const game = startedGame(tables.length);
  const s = game.state as SgpState;
  tables.forEach((cards, i) => {
    s.tableau[`p${i}`] = cards;
  });
  return s;
}

const scores = (tables: Played[][]) => scoreRound(tableauState(tables));

// --- Setup and validation ----------------------------------------------------------

describe("starting a game", () => {
  it("deals each player a hand and sets aside nothing yet", () => {
    const game = startedGame(2);
    const s = game.state as SgpState;
    expect(game.status).toBe("started");
    expect(s.round).toBe(1);
    expect(s.handSize).toBe(10);
    expect(s.order).toEqual(["p0", "p1"]);
    expect(s.hands.p0).toHaveLength(10);
    expect(s.hands.p1).toHaveLength(10);
    // 54 non-dessert cards, plus the 5 desserts shuffled in for round 1, minus 20 dealt.
    expect(s.deck).toHaveLength(54 + 5 - 20);
    expect(s.pool).toHaveLength(15);
  });

  describe("with a custom menu", () => {
    const start = (n: number, cards: unknown) => reduce(waitingGame(n), { type: "start", menu: "custom", cards }, "p0");
    const good: Kind[] = ["maki", "tempura", "eel", "miso", "chopsticks", "tea", "fruit"];

    it("plays with exactly the chosen cards", () => {
      const s = start(3, [...good].reverse()).state as SgpState;
      expect(s.menuName).toBe("Custom menu");
      expect(s.kinds).toEqual(["nigiri", ...good]);
      expect(new Set(s.base.map((c) => c.kind))).toEqual(new Set(["nigiri", ...good.slice(0, 6)]));
      expect(new Set(s.pool.map((c) => c.kind))).toEqual(new Set(["fruit"]));
      // 12 nigiri, 12 rolls, 3 x 8 appetizers and 2 x 3 specials, as in every printed menu.
      expect(s.base).toHaveLength(54);
    });

    it("needs the right number from each category", () => {
      expect(() => start(3, undefined)).toThrow(/Choose the cards/);
      expect(() => start(3, good.slice(1))).toThrow(/1 roll card/);
      expect(() => start(3, ["maki", "temaki", ...good.slice(1)])).toThrow(/1 roll card/);
      expect(() => start(3, good.filter((k) => k !== "eel"))).toThrow(/3 appetizer cards/);
      expect(() => start(3, [...good, "wasabi"])).toThrow(/2 special cards/);
      expect(() => start(3, good.slice(0, 6))).toThrow(/1 dessert card/);
    });

    it("rejects unknown, repeated and extra cards", () => {
      expect(() => start(3, [...good, "pizza"])).toThrow(/doesn't belong/);
      expect(() => start(3, [...good, "maki"])).toThrow(/doesn't belong/);
      expect(() => start(3, [...good, "nigiri"])).toThrow(/doesn't belong/);
    });

    it("keeps the limits on the number of players", () => {
      const spoon = good.map((k) => (k === "tea" ? "spoon" : k));
      expect(() => start(2, spoon)).toThrow(/2 players/);
      expect(start(3, spoon).status).toBe("started");
      const order = good.map((k) => (k === "tea" ? "specialOrder" : k));
      expect(() => start(7, order)).toThrow(/7–8 players/);
      expect(start(6, order).status).toBe("started");
    });
  });

  it("only lets the host start the game", () => {
    expect(() => reduce(waitingGame(2), { type: "start", menu: "sushiGo" }, "p1")).toThrow(/host/);
  });

  it("needs at least two players", () => {
    expect(() => reduce(waitingGame(1), { type: "start", menu: "sushiGo" }, "p0")).toThrow(/at least 2/);
  });

  it("rejects menus that a player count can't use", () => {
    expect(() => reduce(waitingGame(2), { type: "start", menu: "cutthroatCombo" }, "p0")).toThrow(/Spoon and edamame/);
    expect(() => reduce(waitingGame(7), { type: "start", menu: "dinnerForTwo" }, "p0")).toThrow(/7–8/);
    expect(() => reduce(waitingGame(3), { type: "start", menu: "nope" }, "p0")).toThrow(/Unknown menu/);
  });

  it("deals fewer cards as the table grows", () => {
    expect((startedGame(4).state as SgpState).handSize).toBe(9);
    expect((startedGame(6).state as SgpState).handSize).toBe(8);
    expect((startedGame(8).state as SgpState).handSize).toBe(7);
  });

  it("rejects malformed actions", () => {
    expect(() => parseAction({ type: "pick" })).toThrow(/cardId/);
    expect(() => parseAction({ type: "bogus" })).toThrow(/Unknown action/);
  });
});

// --- Turns --------------------------------------------------------------------------

describe("turns", () => {
  it("waits for everyone before revealing, then passes hands to the left", () => {
    let game = startedGame(3);
    const s0 = game.state as SgpState;
    const first = s0.hands.p0[0].id;
    game = reduce(game, { type: "pick", cardId: first }, "p0");
    expect((game.state as SgpState).picks.p0).toBeDefined();
    expect((game.state as SgpState).hands.p0).toHaveLength(10);
    expect(() => reduce(game, { type: "pick", cardId: first }, "p0")).toThrow(/already picked/);

    const p1Card = (game.state as SgpState).hands.p1[0].id;
    const p2Card = (game.state as SgpState).hands.p2[0].id;
    game = reduce(game, { type: "pick", cardId: p1Card }, "p1");
    game = reduce(game, { type: "pick", cardId: p2Card }, "p2");

    const s = game.state as SgpState;
    expect(s.turn).toBe(2);
    expect(s.tableau.p0.map((e) => e.id)).toEqual([first]);
    // p0's remaining hand (9 cards) goes to p1 (the next seat).
    expect(s.hands.p1).toHaveLength(9);
    expect(s.hands.p1.some((c) => c.id === first)).toBe(false);
  });

  it("rejects a card that isn't in the hand", () => {
    const game = startedGame(2);
    const others = (game.state as SgpState).hands.p1;
    expect(() => reduce(game, { type: "pick", cardId: others[0].id }, "p0")).toThrow(/isn't in your hand/);
  });

  it("discards every miso soup when two are played in one turn", () => {
    let game = withState(startedGame(2), (s) => {
      s.hands.p0 = [{ id: 900, kind: "miso" }];
      s.hands.p1 = [{ id: 901, kind: "miso" }];
    });
    game = reduce(game, { type: "pick", cardId: 900 }, "p0");
    game = reduce(game, { type: "pick", cardId: 901 }, "p1");
    const s = game.state as SgpState;
    expect(s.tableau.p0).toHaveLength(0);
    expect(s.tableau.p1).toHaveLength(0);
  });

  it("keeps a lone miso soup in front of its player", () => {
    let game = withState(startedGame(2), (s) => {
      s.hands.p0 = [{ id: 900, kind: "miso" }];
      s.hands.p1 = [{ id: 901, kind: "tea" }];
    });
    game = reduce(game, { type: "pick", cardId: 900 }, "p0");
    game = reduce(game, { type: "pick", cardId: 901 }, "p1");
    expect((game.state as SgpState).tableau.p0.map((e) => e.card.kind)).toEqual(["miso"]);
  });

  it("puts nigiri on an empty wasabi", () => {
    let game = withState(startedGame(2), (s) => {
      s.tableau.p0 = [played(50, "wasabi", undefined, { turn: 0 })];
      s.hands.p0 = [{ id: 910, kind: "nigiri", v: "salmon" }];
      s.hands.p1 = [{ id: 911, kind: "tea" }];
    });
    game = reduce(game, { type: "pick", cardId: 910 }, "p0");
    game = reduce(game, { type: "pick", cardId: 911 }, "p1");
    const cards = (game.state as SgpState).tableau.p0;
    const wasabi = cards.find((e) => e.id === 50);
    const nigiri = cards.find((e) => e.id === 910);
    expect(wasabi?.covered).toBe(true);
    expect(nigiri?.wasabiId).toBe(50);
  });

  it("scores uramaki as soon as a player reaches 10 icons", () => {
    let game = withState(startedGame(2), (s) => {
      s.tableau.p0 = [played(60, "uramaki", undefined, { turn: 0 }), played(61, "uramaki", undefined, { turn: 0 })];
      s.hands.p0 = [{ id: 920, kind: "uramaki" }];
      s.hands.p1 = [{ id: 921, kind: "tea" }];
    });
    game = reduce(game, { type: "pick", cardId: 920 }, "p0");
    game = reduce(game, { type: "pick", cardId: 921 }, "p1");
    const s = game.state as SgpState;
    expect(s.immediate.p0).toBe(8);
    expect(s.uramakiPlaces).toBe(1);
    // The scored uramaki are discarded.
    expect(s.tableau.p0.some((e) => effOf(e).kind === "uramaki")).toBe(false);
  });

  it("adds up the icons on each uramaki to reach 10", () => {
    const play = (last: string) => {
      let game = withState(startedGame(2), (s) => {
        s.tableau.p0 = [played(60, "uramaki", "3", { turn: 0 }), played(61, "uramaki", "3", { turn: 0 })];
        s.hands.p0 = [{ id: 920, kind: "uramaki", v: last }, { id: 922, kind: "tea" }];
        s.hands.p1 = [{ id: 921, kind: "tea" }, { id: 923, kind: "tea" }];
      });
      game = reduce(game, { type: "pick", cardId: 920 }, "p0");
      return reduce(game, { type: "pick", cardId: 921 }, "p1").state as SgpState;
    };
    expect(play("3").immediate.p0).toBe(0); // 9 icons
    expect(play("4").immediate.p0).toBe(8); // 10 icons
  });

  it("calls chopsticks to play a second card and returns the chopsticks to the hand", () => {
    let game = withState(startedGame(2), (s) => {
      s.tableau.p0 = [played(70, "chopsticks", undefined, { turn: 0 })];
      s.hands.p0 = [
        { id: 930, kind: "tea" },
        { id: 931, kind: "maki" },
      ];
      s.hands.p1 = [{ id: 932, kind: "tea" }];
    });
    game = reduce(
      game,
      { type: "pick", cardId: 930, bonuses: [{ type: "chopsticks", id: 70, second: 931 }] },
      "p0",
    );
    game = reduce(game, { type: "pick", cardId: 932 }, "p1");
    const s = game.state as SgpState;
    expect(s.tableau.p0.map((e) => e.card.kind).sort()).toEqual(["maki", "tea"]);
    // The chopsticks went back into p0's hand, which passed to p1.
    expect(s.hands.p1.some((c) => c.id === 70)).toBe(true);
  });

  it("uses a spoon to take a named card from the next player who has it", () => {
    let game = withState(startedGame(2), (s) => {
      s.tableau.p0 = [played(80, "spoon", undefined, { turn: 0 })];
      s.hands.p0 = [{ id: 940, kind: "tea" }];
      // p1 plays the dumpling and still holds a sashimi for the spoon to take.
      s.hands.p1 = [
        { id: 941, kind: "dumpling" },
        { id: 942, kind: "sashimi" },
      ];
    });
    game = reduce(
      game,
      { type: "pick", cardId: 940, bonuses: [{ type: "spoon", id: 80, want: { kind: "sashimi" } }] },
      "p0",
    );
    game = reduce(game, { type: "pick", cardId: 941 }, "p1");
    const s = game.state as SgpState;
    expect(s.tableau.p0.some((e) => e.card.kind === "sashimi")).toBe(true);
    // The spoon went into p1's hand, which passed to p0.
    expect(s.hands.p0.some((c) => c.id === 80)).toBe(true);
  });

  it("lets a menu's player choose from four cards", () => {
    let game = withState(startedGame(2), (s) => {
      s.hands.p0 = [{ id: 950, kind: "menu" }];
      s.hands.p1 = [{ id: 951, kind: "tea" }];
    });
    const deckBefore = (game.state as SgpState).deck.length;
    game = reduce(game, { type: "pick", cardId: 950 }, "p0");
    game = reduce(game, { type: "pick", cardId: 951 }, "p1");
    let s = game.state as SgpState;
    expect(s.pending?.pid).toBe("p0");
    expect(s.pending?.options).toHaveLength(4);
    expect(s.deck).toHaveLength(deckBefore - 4);
    expect(() => reduce(game, { type: "pick", cardId: 1 }, "p1")).toThrow(/menu choice/);

    const choice = s.pending!.options.find((c) => c.kind !== "menu")!;
    game = reduce(game, { type: "menuPick", cardId: choice.id }, "p0");
    s = game.state as SgpState;
    expect(s.pending).toBeNull();
    expect(s.tableau.p0.some((e) => e.id === choice.id)).toBe(true);
    // The three unchosen cards go back into the deck.
    expect(s.deck).toHaveLength(deckBefore - 1);
  });

  it("flips an earlier card with a takeout box, worth 2 points", () => {
    let game = withState(startedGame(2), (s) => {
      s.tableau.p0 = [played(100, "tea", undefined, { turn: 0 })];
      s.hands.p0 = [{ id: 960, kind: "takeout" }];
      s.hands.p1 = [{ id: 961, kind: "tea" }];
    });
    game = reduce(game, { type: "pick", cardId: 960, targets: { flipIds: [100] } }, "p0");
    game = reduce(game, { type: "pick", cardId: 961 }, "p1");
    expect((game.state as SgpState).tableau.p0.find((e) => e.id === 100)?.flipped).toBe(true);
  });

  it("copies an earlier card with a special order", () => {
    let game = withState(startedGame(2), (s) => {
      s.tableau.p0 = [played(110, "tea", undefined, { turn: 0 })];
      s.hands.p0 = [{ id: 970, kind: "specialOrder" }];
      s.hands.p1 = [{ id: 971, kind: "tea" }];
    });
    game = reduce(game, { type: "pick", cardId: 970, targets: { copyId: 110 } }, "p0");
    game = reduce(game, { type: "pick", cardId: 971 }, "p1");
    const copy = (game.state as SgpState).tableau.p0.find((e) => e.id === 970);
    expect(copy && effOf(copy).kind).toBe("tea");
  });

  it("refuses targets from the same turn", () => {
    const game = withState(startedGame(2), (s) => {
      s.hands.p0 = [{ id: 980, kind: "specialOrder" }];
    });
    expect(() => reduce(game, { type: "pick", cardId: 980, targets: { copyId: 980 } }, "p0")).toThrow(/earlier turn/);
  });
});

// --- Round scoring (examples from the rulebook) -------------------------------------

describe("round scoring", () => {
  it("scores onigiri by unique shapes, allowing several sets", () => {
    // Circle, triangle, and two squares: a set of 3 (9) and a set of 1 (1).
    const pts = scores([
      [
        played(1, "onigiri", "circle"),
        played(2, "onigiri", "triangle"),
        played(3, "onigiri", "square"),
        played(4, "onigiri", "square"),
      ],
      [],
    ]);
    expect(pts.p0).toBe(10);
  });

  it("scores pairs of tempura and sets of sashimi, and tofu by count", () => {
    const pts = scores([
      [played(1, "tempura"), played(2, "tempura"), played(3, "sashimi"), played(4, "sashimi"), played(5, "sashimi")],
      [played(6, "tofu"), played(7, "tofu"), played(8, "tofu")],
    ]);
    expect(pts.p0).toBe(5 + 10);
    expect(pts.p1).toBe(0);
  });

  it("scores dumplings and eels", () => {
    const dumplings = [1, 2, 3, 4, 5].map((i) => played(i, "dumpling"));
    expect(scores([dumplings, []]).p0).toBe(15);
    expect(scores([[played(1, "eel")], []]).p0).toBe(-3);
    expect(scores([[played(1, "eel"), played(2, "eel")], []]).p0).toBe(7);
  });

  it("triples nigiri on wasabi and scores flipped cards at 2 each", () => {
    const pts = scores([
      [
        played(1, "wasabi", undefined),
        played(2, "nigiri", "salmon", { wasabiId: 1 }),
        played(3, "nigiri", "squid", { flipped: true }),
      ],
      [],
    ]);
    // Salmon on wasabi: 6. The flipped squid nigiri is worth 2, not 3.
    expect(pts.p0).toBe(6 + 2);
  });

  it("gives maki 6 and 3, and ties share the places", () => {
    // Two players with 6 icons, one with 3: the top two places are 6 and 3.
    const makiTwo = [played(1, "maki"), played(2, "maki")];
    const pts = scores([makiTwo, [...makiTwo.map((c) => ({ ...c, id: c.id + 10 }))], [played(21, "maki")]]);
    expect(pts.p0).toBe(6);
    expect(pts.p1).toBe(6);
    expect(pts.p2).toBe(3);
  });

  it("counts icons, not cards, for maki", () => {
    // One 3-icon card beats two 1-icon cards.
    const pts = scores([[played(1, "maki", "3")], [played(2, "maki", "1"), played(3, "maki", "1")], [played(4, "maki", "1")]]);
    expect([pts.p0, pts.p1, pts.p2]).toEqual([6, 3, 0]);
  });

  it("has 4 egg, 5 salmon and 3 squid nigiri", () => {
    const types = (startedGame(2).state as SgpState).base.filter((c) => c.kind === "nigiri").map((c) => c.v);
    expect(["egg", "salmon", "squid"].map((v) => types.filter((t) => t === v).length)).toEqual([4, 5, 3]);
  });

  it("deals a mix of roll cards: maki with 1 to 3 icons and uramaki with 3 to 5", () => {
    const icons = (menu: string, kind: Kind) =>
      (startedGame(3, menu).state as SgpState).base.filter((c) => c.kind === kind).map((c) => c.v).sort().join("");
    expect(icons("sushiGo", "maki")).toBe("111122222333");
    expect(icons("pointsPlatter", "uramaki")).toBe("333344445555");
  });

  it("gives temaki 4 to the most and takes 4 from the fewest", () => {
    const pts = scores([[played(1, "temaki"), played(2, "temaki")], [played(3, "temaki")], []]);
    expect(pts.p0).toBe(4);
    expect(pts.p1).toBe(0);
    expect(pts.p2).toBe(-4);
  });

  it("gives no temaki penalty in a 2 player game", () => {
    const pts = scores([[played(1, "temaki")], []]);
    expect(pts.p1).toBe(0);
  });

  it("scores edamame by opponents who also have edamame, as in the rulebook example", () => {
    const pts = scores([
      [played(1, "edamame"), played(2, "edamame"), played(3, "edamame")],
      [played(4, "edamame"), played(5, "edamame")],
      [played(6, "edamame")],
    ]);
    expect(pts.p0).toBe(6);
    expect(pts.p1).toBe(4);
    expect(pts.p2).toBe(2);
  });

  it("scores tea by the largest colour set, and soy sauce for the most colours", () => {
    // Tea (maroon) with two yellow nigiri: the largest colour set is the two nigiri, so tea is worth 2, and so are the nigiri.
    const pts = scores([
      [played(1, "tea"), played(2, "nigiri", "egg"), played(3, "nigiri", "egg")],
      [played(4, "soy")],
    ]);
    expect(pts.p0).toBe(2 + 2 + 0);
    // p1 has one colour, p0 has two (maroon and yellow), so soy is worth nothing for p1.
    expect(pts.p1).toBe(0);
  });

  it("gives 4 per soy sauce to the player with the most colours", () => {
    const pts = scores([
      [played(1, "soy"), played(2, "nigiri", "egg")],
      [played(3, "wasabi")],
    ]);
    // p0 has two colours (brown, yellow) and p1 has one (yellow), so p0 gets 4 for the soy sauce.
    expect(pts.p0).toBe(4 + 1);
    expect(pts.p1).toBe(0);
  });
});

// --- Earlier cards helper -----------------------------------------------------------

describe("earlierCards", () => {
  it("only lists cards from earlier turns", () => {
    const game = startedGame(2);
    const s = game.state as SgpState;
    s.tableau.p0 = [played(1, "tea", undefined, { turn: 0 }), played(2, "tea", undefined, { turn: s.round * 100 + s.turn })];
    expect(earlierCards(s, "p0").map((e) => e.id)).toEqual([1]);
  });
});

// --- Full games -----------------------------------------------------------------------

// Plays a whole game with random picks, using targets where a card needs them.
function playRandomGame(n: number, menu: string): GameDoc<SgpState> {
  let game = startedGame(n, menu);
  for (let guard = 0; game.status !== "finished" && guard < 5000; guard++) {
    const s = game.state as SgpState;
    if (s.pending) {
      const options = s.pending.options.filter((c) => c.kind !== "menu");
      const pick = options[Math.floor(Math.random() * options.length)];
      game = reduce(game, { type: "menuPick", cardId: pick.id }, s.pending.pid);
      continue;
    }
    for (const pid of s.order) {
      const state = game.state as SgpState;
      if (state.picks[pid] || state.pending) continue;
      const hand = state.hands[pid];
      const card: SgpCard = hand[Math.floor(Math.random() * hand.length)];
      const earlier = earlierCards(state, pid);
      let targets: { copyId?: number; flipIds?: number[] } | undefined;
      if (card.kind === "specialOrder" && earlier.length > 0) targets = { copyId: earlier[0].id };
      if (card.kind === "takeout" && earlier.length > 0) targets = { flipIds: [earlier[0].id] };
      try {
        game = reduce(game, { type: "pick", cardId: card.id, targets }, pid);
      } catch {
        game = reduce(game, { type: "pick", cardId: card.id }, pid);
      }
    }
  }
  return game;
}

describe("full games", () => {
  it.each([
    [2, "dinnerForTwo"],
    [2, "sushiGo"],
    [3, "bigBanquet"],
    [5, "pointsPlatter"],
    [8, "sushiGo"],
  ])("plays a %i player game (%s) to the end", (n, menu) => {
    for (let i = 0; i < 3; i++) {
      const game = playRandomGame(n, menu);
      const s = game.state as SgpState;
      expect(game.status).toBe("finished");
      expect(s.rounds).toHaveLength(3);
      expect(s.dessertScores).toBeDefined();
      // Every dessert is either still in the pool or set aside, never both.
      const asideReal = s.order.reduce(
        (sum, p) => sum + s.aside[p].filter((e) => e.card.kind !== "specialOrder").length,
        0,
      );
      expect(s.pool.length + asideReal).toBe(15);
      for (const p of s.order) expect(Number.isFinite(s.totals[p])).toBe(true);
    }
  });
});

describe("fruit", () => {
  it("has two fruit icons on every card, 15 cards in all", () => {
    expect(FRUIT_CARDS).toHaveLength(15);
    for (const v of FRUIT_CARDS) expect(v.split("+")).toHaveLength(2);
  });

  it("counts both icons on each card", () => {
    const icons = fruitIcons([
      played(1, "fruit", "watermelon+watermelon"),
      played(2, "fruit", "watermelon+orange"),
      played(3, "pudding"),
    ]);
    expect(icons).toEqual({ watermelon: 3, orange: 1 });
  });

  it("still counts single-fruit cards from older games", () => {
    expect(fruitIcons([played(1, "fruit", "pineapple")])).toEqual({ pineapple: 1 });
  });

  it("names doubles and mixed pairs", () => {
    expect(label("fruit", "orange+orange")).toBe("Double orange");
    expect(label("fruit", "watermelon+pineapple")).toBe("Watermelon & pineapple");
  });
});
