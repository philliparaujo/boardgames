import { playerStatus } from "./playerStatus";
import { fixtureState as base } from "./testState";

describe("playerStatus", () => {
  it("marks the acting player and waiting others", () => {
    expect(playerStatus(base(), "a").kind).toBe("acting");
    expect(playerStatus(base(), "b").kind).toBe("waiting");
  });
  it("derives auction roles", () => {
    const auction = {
      plant: 5,
      price: 7,
      leader: "b",
      active: ["a", "b"],
      turn: 0,
    };
    const s = base({ auction });
    expect(playerStatus(s, "a").kind).toBe("acting");
    expect(playerStatus(s, "b").kind).toBe("leading");
    expect(playerStatus(s, "c").kind).toBe("waiting");
  });
  it("distinguishes bought and passed", () => {
    const s = base({ current: "c", done: ["a", "b"], boughtThisRound: ["a"] });
    expect(playerStatus(s, "a").kind).toBe("bought");
    expect(playerStatus(s, "b").kind).toBe("passed");
  });
  it("reports done in later phases", () => {
    expect(
      playerStatus(base({ phase: "build", current: "c", done: ["a"] }), "a")
        .kind,
    ).toBe("done");
  });
});
