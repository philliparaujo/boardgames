import { renderToStaticMarkup } from "react-dom/server";
import { GameDoc, GameRecord } from "../../types";
import { SushiGoView } from "./SushiGoView";
import { reduce } from "./rules";
import { SgpState } from "./types";

const noop = async () => {};

function waiting(): GameDoc<SgpState> {
  return {
    gameType: "sushiGoParty",
    maxPlayers: 8,
    createdAt: 0,
    createdBy: "alice",
    status: "waiting",
    players: [
      { id: "alice", name: "Alice" },
      { id: "bob", name: "Bob" },
    ],
  };
}

function started(): GameRecord<SgpState> {
  const game = reduce(waiting(), { type: "start", menu: "sushiGo" }, "alice");
  return { ...game, id: "g1" };
}

describe("SushiGoView", () => {
  it("shows the menu choice and a start button to the host", () => {
    const html = renderToStaticMarkup(
      <SushiGoView game={{ ...waiting(), id: "g1" }} playerId="alice" onAction={noop} />,
    );
    expect(html).toContain("Choose tonight");
    expect(html).toContain("Start game");
    expect(html).toContain("Sushi Go!");
    expect(html).toContain("Make your own menu");
    // The chosen menu says what each of its cards does.
    expect(html).toContain("Each set of three scores 10.");
  });

  it("tells other players to wait for the host", () => {
    const html = renderToStaticMarkup(
      <SushiGoView game={{ ...waiting(), id: "g1" }} playerId="bob" onAction={noop} />,
    );
    expect(html).toContain("Waiting for the host");
    expect(html).not.toContain("Start game");
  });

  it("shows the viewer a hand to pick from", () => {
    const html = renderToStaticMarkup(<SushiGoView game={started()} playerId="alice" onAction={noop} />);
    // Ten face-up cards on the belt, each a button the player can pick.
    expect(html.match(/class="sgp-card[ "]/g)).toHaveLength(10);
    expect(html).toContain("Pick one card to play. The rest pass to Bob.");
  });

  it("shows the round, turn and each player's table", () => {
    const html = renderToStaticMarkup(<SushiGoView game={started()} playerId="bob" onAction={noop} />);
    expect(html).toContain("Round 1 of 3");
    expect(html).toContain("Turn 1 of 10");
    expect(html).toContain("Alice");
    expect(html).toContain("Bob (you)");
    // Alice's hand shows only as card backs.
    expect(html).toContain("sgp-back-tiny");
  });
});
