import { GameDoc } from "../../types";
import { buildPots, raiseLimits, reduce, startHand, toCall } from "./rules";
import { HoldemAction, HoldemState } from "./types";

type Game = GameDoc<HoldemState>;

function waiting(ids: string[]): Game {
  return {
    gameType: "texasHoldem",
    maxPlayers: 8,
    createdAt: 0,
    createdBy: ids[0],
    status: "waiting",
    players: ids.map((id) => ({ id, name: id.toUpperCase() })),
  };
}

// A hand dealt with the given stacks and cards. The first player has the button.
// Heads-up the button posts the small blind; otherwise the next two players post.
function deal(
  stacks: Record<string, number>,
  holes: Record<string, string> = {},
  board = "2c 7d 9h Js 4s",
  bigBlind = 20,
): Game {
  jest.spyOn(Math, "random").mockReturnValue(0);
  const ids = Object.keys(stacks);
  const g = reduce(waiting(ids), { type: "start", startingChips: 1000, bigBlind }, ids[0]) as Game;
  const s = g.state!;
  for (const id of ids) s.seats[id].chips = stacks[id];
  s.hand = 0;
  s.log = [];
  startHand(s, true);
  for (const [id, cards] of Object.entries(holes)) s.seats[id].hole = cards.split(" ");
  const b = board.split(" ");
  s.deck = ["3h", b[0], b[1], b[2], "3d", b[3], "3s", b[4]]; // burns, flop, turn, river
  return g;
}

const go = (g: Game, id: string, action: HoldemAction) => reduce(g, action, id) as Game;
const chips = (g: Game) => Object.fromEntries(g.state!.order.map((id) => [id, g.state!.seats[id].chips]));

describe("Texas Hold'em rules", () => {
  afterEach(() => jest.restoreAllMocks());

  it("only lets the host start, with 2 or more players", () => {
    expect(() => reduce(waiting(["a", "b"]), { type: "start" }, "b")).toThrow("Only the host");
    expect(() => reduce(waiting(["a"]), { type: "start" }, "a")).toThrow("at least 2");
    const g = reduce(waiting(["a", "b", "c"]), { type: "start" }, "a") as Game;
    expect(g.status).toBe("started");
    for (const id of ["a", "b", "c"]) expect(g.state!.seats[id].hole).toHaveLength(2);
    expect(g.state!.deck).toHaveLength(46);
  });

  it("posts the blinds and starts left of the big blind", () => {
    const g = deal({ a: 1000, b: 1000, c: 1000 });
    const s = g.state!;
    expect([s.dealer, s.smallBlindSeat, s.bigBlindSeat, s.current]).toEqual(["a", "b", "c", "a"]);
    expect(chips(g)).toEqual({ a: 1000, b: 990, c: 980 });
    expect(toCall(s, "a")).toBe(20);
  });

  it("heads-up, the button posts the small blind, acts first before the flop and last after", () => {
    let g = deal({ a: 1000, b: 1000 });
    expect([g.state!.smallBlindSeat, g.state!.bigBlindSeat, g.state!.current]).toEqual(["a", "b", "a"]);
    g = go(g, "a", { type: "call" });
    expect(g.state!.current).toBe("b"); // the big blind's option
    g = go(g, "b", { type: "check" });
    expect(g.state!.street).toBe("flop");
    expect(g.state!.board).toEqual(["2c", "7d", "9h"]);
    expect(g.state!.current).toBe("b");
  });

  it("gives the big blind the option to raise when everyone just calls", () => {
    let g = deal({ a: 1000, b: 1000, c: 1000 });
    g = go(g, "a", { type: "call" });
    g = go(g, "b", { type: "call" });
    expect(g.state!.current).toBe("c");
    expect(raiseLimits(g.state!, "c")).toEqual({ min: 40, max: 1000 });
    g = go(g, "c", { type: "check" });
    expect(g.state!.street).toBe("flop");
    expect(g.state!.current).toBe("b"); // first player left of the button
  });

  it("awards the pot when everyone else folds, returning the uncalled bet", () => {
    let g = deal({ a: 1000, b: 1000, c: 1000 });
    g = go(g, "a", { type: "fold" });
    g = go(g, "b", { type: "fold" });
    expect(g.state!.street).toBe("done");
    expect(g.state!.result!.byFold).toBe(true);
    expect(g.state!.result!.pots).toEqual([{ amount: 20, winners: ["c"], hand: undefined }]);
    expect(chips(g)).toEqual({ a: 1000, b: 990, c: 1010 });
  });

  it("records everyone's chips at the start and after each hand", () => {
    jest.spyOn(Math, "random").mockReturnValue(0);
    let g = reduce(waiting(["a", "b", "c"]), { type: "start" }, "a") as Game;
    expect(g.state!.history).toEqual([{ hand: 0, chips: { a: 1000, b: 1000, c: 1000 } }]);
    while (g.state!.street !== "done") g = go(g, g.state!.current!, { type: "fold" });
    expect(g.state!.history).toHaveLength(2);
    expect(g.state!.history![1]).toEqual({ hand: 1, chips: chips(g) });
    g = go(g, "b", { type: "nextHand" });
    expect(g.state!.history).toHaveLength(2); // nothing new until that hand ends
  });

  it("enforces the minimum raise", () => {
    let g = deal({ a: 1000, b: 1000, c: 1000 });
    expect(() => go(g, "a", { type: "raise", to: 30 })).toThrow("The smallest raise is to 40");
    g = go(g, "a", { type: "raise", to: 60 });
    expect(g.state!.minRaise).toBe(40);
    expect(() => go(g, "b", { type: "raise", to: 90 })).toThrow("The smallest raise is to 100");
    expect(() => go(g, "b", { type: "raise", to: 1001 })).toThrow("only have 1000");
    g = go(g, "b", { type: "raise", to: 100 });
    expect(g.state!.currentBet).toBe(100);
  });

  it("lets a player go all-in for less than a minimum raise, without reopening the betting", () => {
    let g = deal({ a: 1000, b: 80, c: 1000 });
    g = go(g, "a", { type: "raise", to: 60 });
    g = go(g, "b", { type: "allIn" }); // to 80: only 20 more, short of a full raise
    expect(g.state!.currentBet).toBe(80);
    expect(g.state!.minRaise).toBe(40);
    expect(raiseLimits(g.state!, "c")).toEqual({ min: 120, max: 1000 }); // c hasn't acted yet
    g = go(g, "c", { type: "call" });
    expect(g.state!.current).toBe("a");
    expect(raiseLimits(g.state!, "a")).toBeNull();
    expect(() => go(g, "a", { type: "raise", to: 200 })).toThrow("can't raise now");
    g = go(g, "a", { type: "call" });
    expect(g.state!.street).toBe("flop");
  });

  it("rejects moves out of turn and illegal checks", () => {
    const g = deal({ a: 1000, b: 1000, c: 1000 });
    expect(() => go(g, "b", { type: "fold" })).toThrow("not your turn");
    expect(() => go(g, "a", { type: "check" })).toThrow("20 to call");
    expect(() => go(g, "z", { type: "fold" })).toThrow("aren't playing");
    expect(() => go(g, "a", { type: "nextHand" })).toThrow("still being played");
  });

  it("splits main and side pots between all-in players", () => {
    let g = deal({ a: 1000, b: 100, c: 300 }, { a: "Qc Qd", b: "Ac Ad", c: "Kc Kd" });
    g = go(g, "a", { type: "allIn" });
    g = go(g, "b", { type: "allIn" });
    // So far: c's big blind in a pot all three share, and b's all-in matched by a.
    expect(buildPots(g.state!)).toEqual({
      pots: [
        { amount: 60, eligible: ["a", "b", "c"] },
        { amount: 160, eligible: ["a", "b"] },
      ],
      returned: { a: 900 },
    });
    g = go(g, "c", { type: "allIn" });
    // Everyone is all-in: the board runs out and the hand ends.
    expect(g.state!.street).toBe("done");
    expect(g.state!.board).toEqual(["2c", "7d", "9h", "Js", "4s"]);
    expect(g.state!.result!.pots).toEqual([
      { amount: 300, winners: ["b"], hand: "Pair of aces" },
      { amount: 400, winners: ["c"], hand: "Pair of kings" },
    ]);
    expect(chips(g)).toEqual({ a: 700, b: 300, c: 400 });
    expect(g.state!.result!.shown.a.hand).toBe("Pair of queens");
  });

  it("splits a tied pot, giving the odd chip to the first winner left of the button", () => {
    let g = deal({ a: 1000, b: 1000, c: 1000 }, { a: "2d 3d", c: "2h 3h" }, "As Ks Qs Js Ts", 10);
    g = go(g, "a", { type: "call" });
    g = go(g, "b", { type: "fold" });
    g = go(g, "c", { type: "check" });
    for (let street = 0; street < 3; street++) {
      g = go(g, "c", { type: "check" });
      g = go(g, "a", { type: "check" });
    }
    expect(g.state!.result!.pots).toEqual([{ amount: 25, winners: ["a", "c"], hand: "Royal flush" }]);
    expect(chips(g)).toEqual({ a: 1002, b: 995, c: 1003 });
    expect(g.state!.result!.won).toEqual({ a: 12, c: 13 });
  });

  it("heads-up, only asks the button to match a short big blind", () => {
    let g = deal({ a: 1000, b: 15 });
    expect(g.state!.seats.b.allIn).toBe(true);
    expect(toCall(g.state!, "a")).toBe(5);
    g = go(g, "a", { type: "call" });
    expect(g.state!.street).toBe("done");
    expect(g.state!.board).toHaveLength(5);
  });

  it("ends the game when one player has every chip", () => {
    let g = deal({ a: 1000, b: 30 }, { a: "Ac Ad", b: "7c 2d" }, "Kh 9s 4d 3c Jh");
    g = go(g, "a", { type: "allIn" });
    g = go(g, "b", { type: "call" });
    expect(chips(g)).toEqual({ a: 1030, b: 0 });
    expect(g.state!.winner).toBe("a");
    expect(g.status).toBe("finished");
    expect(() => go(g, "a", { type: "nextHand" })).toThrow("The game is over");
  });

  it("moves the button for the next hand and skips players with no chips", () => {
    let g = deal({ a: 1000, b: 1000, c: 1000 });
    g = go(g, "a", { type: "fold" });
    g = go(g, "b", { type: "fold" });
    g.state!.seats.b.chips = 0;
    g = go(g, "a", { type: "nextHand" });
    const s = g.state!;
    expect(s.hand).toBe(2);
    expect(s.dealer).toBe("c");
    expect([s.smallBlindSeat, s.bigBlindSeat, s.current]).toEqual(["c", "a", "c"]);
    expect(s.seats.b.hole).toEqual([]);
    expect(s.seats.b.folded).toBe(true);
    expect(s.result).toBeNull();
  });

  it.each([2, 3, 5, 8])("plays random games with %i players without losing chips or stalling", (n) => {
    const ids = "abcdefgh".slice(0, n).split("");
    for (let gameNo = 0; gameNo < 5; gameNo++) {
      let g = reduce(waiting(ids), { type: "start", startingChips: 500, bigBlind: 50 }, "a") as Game;
      let moves = 0;
      while (g.status !== "finished") {
        if (++moves > 5000) throw new Error("Game didn't finish");
        const s = g.state!;
        const total = s.order.reduce((t, id) => t + s.seats[id].chips + s.seats[id].committed, 0);
        // Between hands, committed chips have been paid out, so only stacks count.
        const stacks = s.order.reduce((t, id) => t + s.seats[id].chips, 0);
        expect(s.street === "done" ? stacks : total).toBe(500 * n);
        if (s.street === "done") {
          g = go(g, ids[moves % n], { type: "nextHand" });
          continue;
        }
        const id = s.current!;
        const limits = raiseLimits(s, id);
        const r = Math.random();
        const action: HoldemAction =
          r < 0.15
            ? { type: "fold" }
            : r < 0.3 && limits
              ? { type: "raise", to: limits.min + Math.floor(Math.random() * (limits.max - limits.min + 1)) }
              : r < 0.4
                ? { type: "allIn" }
                : toCall(s, id) > 0
                  ? { type: "call" }
                  : { type: "check" };
        try {
          g = go(g, id, action);
        } catch (err) {
          // The only move picked here that can be refused: all-in when no one can call a raise.
          if (action.type !== "allIn") throw err;
          g = go(g, id, { type: "fold" });
        }
      }
      const s = g.state!;
      expect(s.seats[s.winner!].chips).toBe(500 * n);
    }
  });

  it("deals a fresh deck with no repeated cards each hand", () => {
    const g = reduce(waiting(["a", "b", "c", "d", "e", "f", "g", "h"]), { type: "start" }, "a") as Game;
    const s = g.state!;
    const all = [...s.deck, ...s.order.flatMap((id) => s.seats[id].hole)];
    expect(new Set(all).size).toBe(52);
  });
});
