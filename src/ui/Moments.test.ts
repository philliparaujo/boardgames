import { newEntries } from "./Moments";

describe("newEntries", () => {
  it("returns only what was added", () => {
    expect(newEntries([1, 2, 3], [1, 2, 3, 4, 5])).toEqual([4, 5]);
    expect(newEntries([1, 2, 3], [1, 2, 3])).toEqual([]);
    expect(newEntries([], [1])).toEqual([1]);
  });
  it("copes with a log that drops its oldest entries", () => {
    expect(newEntries([1, 2, 3, 4], [3, 4, 5].map((x) => x))).toHaveLength(3); // too little overlap: show the tail
    expect(newEntries([1, 2, 3, 4], [2, 3, 4, 5])).toEqual([5]);
  });
  it("doesn't count lines as new when only the order of their fields changed", () => {
    const shown = [{ by: "a", text: "claimed", cards: ["red"] }, { by: "b", text: "drew" }];
    const saved = [{ text: "claimed", cards: ["red"], by: "a" }, { text: "drew", by: "b" }];
    expect(newEntries(shown, saved)).toEqual([]);
    expect(newEntries(shown, [...saved, { text: "new", by: "a" }])).toEqual([{ text: "new", by: "a" }]);
  });
  it("isn't confused by repeated lines", () => {
    expect(newEntries(["x", "x", "x"], ["x", "x", "x", "x"])).toEqual(["x"]);
    expect(newEntries(["a", "b", "b"], ["a", "b", "b", "b"])).toEqual(["b"]);
  });
});
