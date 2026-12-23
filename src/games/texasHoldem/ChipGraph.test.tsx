import { renderToStaticMarkup } from "react-dom/server";
import { ChipGraph, niceTicks, shortChips } from "./ChipGraph";
import { ChipSnapshot } from "./types";

const names: Record<string, string> = { a: "Alice", b: "Bob" };
const nameOf = (id: string) => names[id] ?? id;

function render(history: ChipSnapshot[]) {
  return renderToStaticMarkup(
    <ChipGraph history={history} order={["a", "b"]} nameOf={nameOf} me="a" startingChips={1000} />,
  );
}

describe("ChipGraph", () => {
  it("picks round ticks that reach the maximum", () => {
    expect(niceTicks(2000)).toEqual([0, 500, 1000, 1500, 2000]);
    expect(niceTicks(1350)).toEqual([0, 500, 1000, 1500]);
    expect(niceTicks(1000)).toEqual([0, 250, 500, 750, 1000]);
    expect(niceTicks(3, 4, true)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(7, 4, true)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(0)).toEqual([0]);
  });

  it("shortens big chip counts", () => {
    expect(shortChips(950)).toBe("950");
    expect(shortChips(1000)).toBe("1k");
    expect(shortChips(2500)).toBe("2.5k");
  });

  it("waits for the first hand to end", () => {
    expect(render([{ hand: 0, chips: { a: 1000, b: 1000 } }])).toContain("once the first hand is over");
    expect(render([])).toContain("once the first hand is over");
  });

  it("draws a line per player, with a legend of current chips and a table", () => {
    const html = render([
      { hand: 0, chips: { a: 1000, b: 1000 } },
      { hand: 1, chips: { a: 1200, b: 800 } },
      { hand: 2, chips: { a: 900, b: 1100 } },
    ]);
    expect(html.match(/<path /g)).toHaveLength(2);
    expect(html).toContain("Alice (you)");
    expect(html).toContain("-100");
    expect(html).toContain("+100");
    expect(html).toContain("<td>1200</td>");
    // The legend lists the leader first.
    expect(html.indexOf("Bob")).toBeLessThan(html.indexOf("Alice (you)"));
  });
});
