import { renderToStaticMarkup } from "react-dom/server";
import { IncomeChip, IncomePlanner } from "./IncomePlanner";
import { emptyStock } from "./plants";
import { CITIES } from "./map/map";
import { PowerGridState } from "./types";

const houses: Record<string, string[]> = {};
CITIES.slice(0, 4).forEach((c) => (houses[c.id] = ["p"]));
const state = {
  order: ["p", "q"],
  houses,
  plants: {
    p: [
      { number: 13, stored: emptyStock() },
      { number: 10, stored: emptyStock() },
    ],
  },
} as unknown as PowerGridState;

describe("IncomePlanner", () => {
  it("renders full, compact and chip", () => {
    const full = renderToStaticMarkup(<IncomePlanner state={state} pid="p" />);
    expect(full).toContain("Run your plants now");
    expect(full).toContain("Best possible with your plants");
    expect(full).toContain("pgi-cell");
    expect(
      renderToStaticMarkup(<IncomePlanner state={state} pid="p" compact />),
    ).not.toContain("Payment table");
    expect(
      renderToStaticMarkup(<IncomeChip state={state} pid="p" />),
    ).toContain("≈ +");
  });
});
