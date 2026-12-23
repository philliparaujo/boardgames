import { renderToStaticMarkup } from "react-dom/server";
import { GameDoc, GameRecord } from "../../types";
import { cardLabel } from "./cards";
import { betStops, HoldemView } from "./HoldemView";
import { reduce } from "./rules";
import { HoldemState } from "./types";

const waiting: GameDoc<HoldemState> = {
  gameType: "texasHoldem",
  maxPlayers: 8,
  createdAt: 0,
  createdBy: "alice",
  status: "waiting",
  players: [
    { id: "alice", name: "Alice" },
    { id: "bob", name: "Bob" },
    { id: "carol", name: "Carol" },
  ],
};

function render(game: GameDoc<HoldemState>, playerId: string): string {
  const record: GameRecord = { ...game, id: "g1" };
  return renderToStaticMarkup(<HoldemView game={record} playerId={playerId} onAction={async () => {}} />);
}

describe("HoldemView", () => {
  const started = reduce(waiting, { type: "start" }, "alice") as GameDoc<HoldemState>;
  const s = started.state!;

  it("only lets the host start", () => {
    expect(render(waiting, "alice")).toContain("Start game");
    expect(render(waiting, "bob")).not.toContain("Start game");
    expect(render(waiting, "bob")).toContain("Waiting for the host");
  });

  it("shows your own cards but not anyone else's", () => {
    const html = render(started, "alice");
    for (const c of s.seats.alice.hole) expect(html).toContain(`aria-label="${cardLabel(c)}"`);
    for (const c of s.seats.bob.hole) expect(html).not.toContain(`aria-label="${cardLabel(c)}"`);
    expect(html).toContain("Alice (you)");
    expect(html).toContain("Your hand:");
  });

  it("shows the action panel only to the player whose turn it is", () => {
    const current = s.current!;
    const other = s.order.find((id) => id !== current)!;
    expect(render(started, current)).toContain("Your turn");
    expect(render(started, current)).toContain("Call 20");
    expect(render(started, other)).not.toContain("Call 20");
  });

  it("snaps the bet slider to round amounts, keeping the exact min and max", () => {
    const stops = betStops(40, 1000, 10);
    expect(stops[0]).toBe(40);
    expect(stops[1]).toBe(50);
    expect(stops[stops.length - 1]).toBe(1000);
    expect(stops.slice(1).every((v) => v % 10 === 0)).toBe(true);
    // Big stacks get a bigger step, so the slider stays at about 100 positions.
    const big = betStops(40, 4980, 10);
    expect(big.length).toBeLessThanOrEqual(102);
    expect(big[2] - big[1]).toBe(50);
    expect(betStops(37, 413, 25)).toEqual([37, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 325, 350, 375, 400, 413]);
    expect(betStops(100, 100, 10)).toEqual([100]);
  });

  it("tags each seat with what they did this street", () => {
    const html = render(started, "alice");
    expect(html).toContain("Small blind");
    expect(html).toContain("Big blind");
    const called = reduce(started, { type: "call" }, s.current!) as GameDoc<HoldemState>;
    expect(render(called, "alice")).toContain(">Call<");
  });

  it("shows how the hand ended and offers the next hand", () => {
    let g = started;
    while (g.state!.street !== "done") g = reduce(g, { type: "fold" }, g.state!.current!) as GameDoc<HoldemState>;
    const html = render(g, "alice");
    expect(html).toContain("Hand over");
    expect(html).toContain("won the pot");
    expect(html).toContain("Deal next hand");
  });
});
