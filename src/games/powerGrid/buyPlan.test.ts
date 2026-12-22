import { startingSpaces } from "./resources";
import {
  canAddToken,
  costBreakdown,
  fillPlan,
  maxAffordable,
  nothingToBuy,
  previewCost,
  purchaseActions,
  shortPlants,
  slotLayout,
  upcomingPrices,
} from "./buyPlan";
import { emptyStock } from "./plants";
import { PowerGridState } from "./types";

const spaces = () => {
  const s = startingSpaces();
  s.coal = s.coal.map(() => 0);
  s.coal[0] = 2; // two coal at price 1
  s.coal[1] = 3; // three at price 2
  return s;
};

describe("buyPlan", () => {
  it("previews per-token prices", () => {
    const p = previewCost(spaces(), "coal", 3)!;
    expect(p.prices).toEqual([1, 1, 2]);
    expect(p.cost).toBe(4);
    expect(costBreakdown(p.prices)).toBe("1 + 1 + 2 = 4");
    expect(previewCost(spaces(), "coal", 99)).toBeNull();
    expect(upcomingPrices(spaces(), "coal", 2, 3)).toEqual([2, 2, 2]);
  });

  it("limits by room, stock and money", () => {
    expect(maxAffordable(spaces(), "coal", 100, 4)).toBe(4);
    expect(maxAffordable(spaces(), "coal", 100, 10)).toBe(5);
    expect(maxAffordable(spaces(), "coal", 3, 10)).toBe(2);
    expect(maxAffordable(spaces(), "coal", 0, 10)).toBe(0);
  });

  it("explains why a token can't be added", () => {
    const owned = { number: 5, stored: { ...emptyStock(), coal: 3 } }; // capacity 4
    expect(canAddToken(spaces(), owned, {}, "coal", 50).ok).toBe(true);
    expect(canAddToken(spaces(), owned, { coal: 1 }, "coal", 50).reason).toBe(
      "Plant is full",
    );
    expect(canAddToken(spaces(), owned, {}, "coal", 0).reason).toBe(
      "Not enough money",
    );
    expect(canAddToken(spaces(), owned, {}, "garbage", 50).ok).toBe(false);
  });

  it("lays out slots and builds one action per resource", () => {
    const slots = slotLayout(4, { ...emptyStock(), coal: 1 }, { oil: 2 });
    expect(slots.map((s) => s.state)).toEqual([
      "stored",
      "pending",
      "pending",
      "empty",
    ]);
    expect(purchaseActions(5, { coal: 1, oil: 2 })).toEqual([
      { type: "buyResource", plant: 5, resource: "coal", units: 1 },
      { type: "buyResource", plant: 5, resource: "oil", units: 2 },
    ]);
  });

  it("fills to capacity and reports short plants", () => {
    const owned = { number: 4, stored: emptyStock() }; // coal, capacity 4
    expect(fillPlan(spaces(), owned, 100)).toEqual({ coal: 4 });
    expect(fillPlan(spaces(), owned, 2)).toEqual({ coal: 2 });
    expect(shortPlants([owned, { number: 13, stored: emptyStock() }])).toEqual([
      { plant: 4, have: 0, need: 2 },
    ]);
  });

  describe("nothingToBuy", () => {
    const base = (
      plants: { number: number; stored: ReturnType<typeof emptyStock> }[],
      money = 50,
    ): PowerGridState =>
      ({
        money: { me: money },
        plants: { me: plants },
        resourceSpaces: spaces(),
      }) as unknown as PowerGridState;

    it("is true without fuel plants or when every fuel plant is full", () => {
      expect(nothingToBuy(base([]), "me")).toBe(true);
      expect(
        nothingToBuy(base([{ number: 13, stored: emptyStock() }]), "me"),
      ).toBe(true); // eco plant
      expect(
        nothingToBuy(
          base([{ number: 5, stored: { ...emptyStock(), coal: 4 } }]),
          "me",
        ),
      ).toBe(true);
    });

    it("is true when the market lacks the fuel or the cheapest token is unaffordable", () => {
      const noOil = base([{ number: 3, stored: emptyStock() }]); // oil plant
      noOil.resourceSpaces = {
        ...noOil.resourceSpaces,
        oil: noOil.resourceSpaces.oil.map(() => 0),
      };
      expect(nothingToBuy(noOil, "me")).toBe(true);
      expect(
        nothingToBuy(base([{ number: 5, stored: emptyStock() }], 0), "me"),
      ).toBe(true);
    });

    it("is false when something can be bought", () => {
      expect(
        nothingToBuy(base([{ number: 5, stored: emptyStock() }], 1), "me"),
      ).toBe(false);
      expect(
        nothingToBuy(
          base([{ number: 5, stored: { ...emptyStock(), coal: 3 } }]),
          "me",
        ),
      ).toBe(false);
    });
  });
});
