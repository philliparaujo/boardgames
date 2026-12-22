import { renderToStaticMarkup } from "react-dom/server";
import { GameDoc, GameRecord } from "../../types";
import { cardLabel } from "./cards";
import { HoldemView } from "./HoldemView";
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

  it("shows how the hand ended and offers the next hand", () => {
    let g = started;
    while (g.state!.street !== "done") g = reduce(g, { type: "fold" }, g.state!.current!) as GameDoc<HoldemState>;
    const html = render(g, "alice");
    expect(html).toContain("Hand over");
    expect(html).toContain("won the pot");
    expect(html).toContain("Deal next hand");
  });
});
