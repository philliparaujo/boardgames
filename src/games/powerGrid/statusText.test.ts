import { statusText } from "./statusText";
import { fixtureState as base } from "./testState";

const nameOf = (p: string) => (p === "a" ? "Ann" : "Sheng");

describe("statusText", () => {
  it("prompts the nominator", () => {
    const t = statusText(base(), "a", nameOf, true);
    expect(t.title).toBe("Your turn: pick a plant to auction");
    expect(t.yourTurn).toBe(true);
  });
  it("waits for someone else", () => {
    const t = statusText(base({ current: "b" }), "a", nameOf, true);
    expect(t.title).toBe("Waiting for Sheng…");
    expect(t.yourTurn).toBe(false);
  });
  it("bids when due", () => {
    const auction = {
      plant: 5,
      price: 6,
      leader: "b",
      active: ["a", "b"],
      turn: 0,
    };
    expect(statusText(base({ auction }), "a", nameOf, true).title).toBe(
      "Bid or drop out",
    );
    expect(statusText(base({ auction }), "b", nameOf, true).yourTurn).toBe(
      false,
    );
  });
  it("handles scrap, build, bureaucracy", () => {
    expect(
      statusText(base({ pendingScrap: "a" }), "a", nameOf, true).title,
    ).toBe("Scrap a plant");
    expect(
      statusText(base({ phase: "build" }), "a", nameOf, true).title,
    ).toContain("Build cities");
    expect(
      statusText(
        base({ phase: "bureaucracy", finalRound: true }),
        "a",
        nameOf,
        true,
      ).title,
    ).toContain("Final round");
  });
  it("reports the winner", () => {
    const results = { scores: [], winners: ["b"] };
    expect(statusText(base({ results }), "a", nameOf, true).hint).toBe(
      "Sheng won.",
    );
  });
  it("not playing", () => {
    expect(statusText(base(), "a", nameOf, false).yourTurn).toBe(false);
  });
});
