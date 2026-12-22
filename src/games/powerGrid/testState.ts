import { PowerGridState } from "./types";

// Minimal state fixture for the shell component tests.
export function fixtureState(
  over: Partial<PowerGridState> = {},
): PowerGridState {
  return {
    round: 2,
    phase: "auction",
    step: 1,
    order: ["a", "b", "c"],
    current: "a",
    names: {},
    money: { a: 50, b: 40, c: 30 },
    houses: { ber: ["a"] },
    regions: ["T", "N", "R"],
    plants: {
      a: [{ number: 4, stored: { coal: 2, oil: 0, garbage: 0, uranium: 0 } }],
      b: [],
      c: [],
    },
    market: [],
    discount: null,
    deck: [],
    step3InDeck: true,
    collected: [],
    resourceSpaces: { coal: [], oil: [], garbage: [], uranium: [] },
    supply: { coal: 0, oil: 0, garbage: 0, uranium: 0 },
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
    ...over,
  };
}
