import { GameDoc } from "../../types";
import { chipBreakdown } from "./Chips";
import { reduce } from "./rules";
import { holdemSounds } from "./sounds";
import { HoldemAction, HoldemState } from "./types";

type Game = GameDoc<HoldemState>;

// Three players: a has the button, b posts the small blind, c the big blind, a acts first.
function started(): Game {
  jest.spyOn(Math, "random").mockReturnValue(0);
  const g = reduce(
    {
      gameType: "texasHoldem",
      maxPlayers: 8,
      createdAt: 0,
      createdBy: "a",
      status: "waiting",
      players: ["a", "b", "c"].map((id) => ({ id, name: id })),
    },
    { type: "start" },
    "a",
  );
  jest.restoreAllMocks();
  return g;
}

const go = (g: Game, id: string, action: HoldemAction) => reduce(g, action, id);
const heard = (before: Game, after: Game, me: string) => holdemSounds(before.state!, after.state!, me);

describe("holdemSounds", () => {
  it("is silent for the first state and for a copy of the same state", () => {
    const g = started();
    expect(holdemSounds(null, g.state!, "a")).toEqual([]);
    expect(holdemSounds(g.state!, JSON.parse(JSON.stringify(g.state)), "a")).toEqual([]);
  });

  it("plays chips for a call and chimes for the next player", () => {
    const g0 = started();
    const g1 = go(g0, "a", { type: "call" });
    expect(heard(g0, g1, "a")).toEqual(["chips"]);
    expect(heard(g0, g1, "b")).toEqual(["chips", "yourTurn"]);
  });

  it("plays fold, check, the flop and all-in", () => {
    const g0 = started();
    const g1 = go(g0, "a", { type: "fold" });
    expect(heard(g0, g1, "a")).toEqual(["fold"]);
    const g2 = go(g1, "b", { type: "call" });
    const g3 = go(g2, "c", { type: "check" });
    expect(heard(g2, g3, "a")).toEqual(["check", "flop"]);
    const g4 = go(g3, "b", { type: "allIn" });
    expect(heard(g3, g4, "a")).toEqual(["allIn"]);
  });

  it("plays the remaining cards and the pot when everyone is all-in", () => {
    const g0 = started();
    const g1 = go(g0, "a", { type: "allIn" });
    const g2 = go(g1, "b", { type: "fold" });
    // Aces for a against 7-2 for c, on a board that helps neither.
    g2.state!.seats.a.hole = ["Ac", "Ad"];
    g2.state!.seats.c.hole = ["7c", "2d"];
    g2.state!.deck = ["3h", "Kh", "9s", "4d", "3d", "3c", "3s", "Jh"];
    const g3 = go(g2, "c", { type: "call" });
    expect(Object.keys(g3.state!.result!.won)).toEqual(["a"]);
    const sounds = heard(g2, g3, "c");
    // c's call is for all their chips, so it sounds like an all-in.
    expect(sounds.slice(0, 4)).toEqual(["allIn", "flop", "card", "card"]);
    expect(sounds).toContain("pot");
    expect(heard(g2, g3, "a")).toContain("win");
  });

  it("plays the deal for a new hand", () => {
    const g0 = started();
    const g1 = go(go(g0, "a", { type: "fold" }), "b", { type: "fold" });
    const g2 = go(g1, "c", { type: "nextHand" });
    expect(heard(g1, g2, "c")[0]).toBe("deal");
  });
});

describe("chipBreakdown", () => {
  it("uses the fewest chips", () => {
    expect(chipBreakdown(1630).map((c) => [c.value, c.count])).toEqual([
      [1000, 1],
      [500, 1],
      [100, 1],
      [25, 1],
      [5, 1],
    ]);
    expect(chipBreakdown(13).map((c) => [c.value, c.count])).toEqual([
      [5, 2],
      [1, 3],
    ]);
    expect(chipBreakdown(0)).toEqual([]);
  });
});
