import { powerSummary, powerTooltip } from "./power";
import { CITIES } from "./map/map";
import { fixtureState } from "./testState";

const [C1, C2, C3] = CITIES.map((c) => c.id);
const base = () => fixtureState({ houses: { [C1]: ["a"] } });

const fuel = (coal: number) => ({ coal, oil: 0, garbage: 0, uranium: 0 });

describe("powerSummary", () => {
  it("is zero for a player with nothing", () => {
    expect(powerSummary(fixtureState(), "b")).toEqual({
      owned: 0,
      powerable: 0,
      reach: 0,
      capacity: 0,
      wasted: false,
    });
  });

  it("caps powerable at what the fuelled plants supply and flags waste", () => {
    const s = fixtureState({
      houses: { [C1]: ["a"], [C2]: ["a"], [C3]: ["a"] },
      plants: { a: [{ number: 4, stored: fuel(2) }], b: [], c: [] },
    });
    const r = powerSummary(s, "a");
    expect(r.owned).toBe(3);
    expect(r.powerable).toBe(r.capacity > 0 ? Math.min(3, r.capacity) : 0);
    expect(r.wasted).toBe(r.owned > r.powerable);
  });

  it("powers nothing without fuel but still reports capacity", () => {
    const s = fixtureState({
      houses: { [C1]: ["a"] },
      plants: { a: [{ number: 4, stored: fuel(0) }], b: [], c: [] },
    });
    const r = powerSummary(s, "a");
    expect(r.powerable).toBe(0);
    expect(r.capacity).toBeGreaterThan(0);
    expect(r.wasted).toBe(true);
  });

  it("is not wasted when powerable covers all owned cities", () => {
    const r = powerSummary(base(), "a");
    expect(r.owned).toBe(1);
    expect(r.powerable).toBe(1);
    expect(r.wasted).toBe(false);
  });
});

describe("powerTooltip", () => {
  it("explains waste", () => {
    const t = powerTooltip({
      owned: 4,
      powerable: 3,
      reach: 3,
      capacity: 5,
      wasted: true,
    });
    expect(t).toContain(
      "4 cities but your plants & tokens can only power 3 this round",
    );
    expect(t).toContain("up to 5");
  });
  it("is neutral when fine", () => {
    expect(
      powerTooltip({
        owned: 2,
        powerable: 2,
        reach: 2,
        capacity: 3,
        wasted: false,
      }),
    ).toContain("Powers 2 of 2");
  });
});
