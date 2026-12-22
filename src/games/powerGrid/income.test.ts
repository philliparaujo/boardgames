import { emptyStock } from "./plants";
import {
  bestPowering,
  incomeFor,
  incomeTable,
  marginalGain,
  planningAdvice,
  potentialPowering,
} from "./income";
import { CITIES } from "./map/map";
import { payout } from "./rules";
import { PowerGridState, Stock } from "./types";

function stock(p: Partial<Stock>): Stock {
  return { ...emptyStock(), ...p };
}

function make(
  cities: number,
  plants: [number, Partial<Stock>][],
): PowerGridState {
  const houses: Record<string, string[]> = {};
  CITIES.slice(0, cities).forEach((c) => (houses[c.id] = ["p"]));
  return {
    order: ["p", "q"],
    houses,
    plants: { p: plants.map(([number, s]) => ({ number, stored: stock(s) })) },
  } as unknown as PowerGridState;
}

describe("income", () => {
  it("wraps payout", () => {
    expect(incomeFor(5)).toBe(payout(5));
    expect(marginalGain(5)).toBe(payout(6) - payout(5));
    const t = incomeTable();
    expect(t).toHaveLength(22);
    expect(t[0]).toEqual({ cities: 0, income: 10 });
  });

  it("caps powered cities by owned cities", () => {
    const s = make(2, [[20, { coal: 3 }]]);
    const b = bestPowering(s, "p");
    expect(b.powered).toBe(2);
    expect(b.income).toBe(payout(2));
  });

  it("ignores plants without enough tokens", () => {
    const s = make(6, [
      [10, { coal: 1 }],
      [13, {}],
    ]);
    const b = bestPowering(s, "p");
    expect(b.plants).toEqual([13]);
    expect(b.powered).toBe(1);
    expect(potentialPowering(s, "p")).toMatchObject({
      powered: 3,
      capacity: 3,
    });
  });

  it("eco plants need no tokens and hybrids take any coal/oil", () => {
    const s = make(6, [
      [12, { oil: 2 }],
      [18, {}],
    ]);
    expect(bestPowering(s, "p")).toMatchObject({
      plants: [12, 18],
      powered: 4,
    });
    expect(
      bestPowering(make(6, [[12, { coal: 1, oil: 1 }]]), "p").powered,
    ).toBe(2);
  });

  it("prefers fewer plants on ties", () => {
    const s = make(2, [
      [13, {}],
      [18, {}],
      [22, {}],
    ]);
    const b = bestPowering(s, "p");
    expect(b.powered).toBe(2);
    expect(b.plants).toHaveLength(1);
  });

  it("returns nothing powered with no plants", () => {
    expect(bestPowering(make(3, []), "p")).toEqual({
      plants: [],
      powered: 0,
      income: 10,
    });
  });

  it("gives advice", () => {
    const s = make(4, [
      [10, {}],
      [13, {}],
    ]);
    const a = planningAdvice(s, "p");
    expect(
      a.some((l) => l.includes("own 4 cities but your plants can power 3")),
    ).toBe(true);
    expect(
      a.some((l) =>
        l.includes("Plant 10 needs 2 coal tokens to run; it holds 0 now"),
      ),
    ).toBe(true);
    expect(a[a.length - 1]).toBe("Game ends at 18 cities (you have 4)");
  });
});
