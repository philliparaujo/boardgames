import { renderToStaticMarkup } from "react-dom/server";
import { PowerGridMap } from "./PowerGridMap";
import { reduce } from "./rules";
import { PowerGridState } from "./types";

function startState(): PowerGridState {
  const game = reduce(
    {
      id: "g",
      gameType: "powerGrid",
      maxPlayers: 4,
      createdAt: 0,
      createdBy: "a",
      status: "waiting",
      players: [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
      ],
    } as never,
    { type: "start" },
    "a",
  );
  return game.state as PowerGridState;
}

describe("PowerGridMap", () => {
  it("renders the board wrapper, svg and cities", () => {
    const state = startState();
    state.regions = ["T", "N", "R", "B", "Y", "P"];
    state.houses["ham"] = ["b"];
    const html = renderToStaticMarkup(
      <PowerGridMap
        state={state}
        me="a"
        colorOf={(p) => (p === "a" ? "#ff0000" : "#0000ff")}
        nameOf={(p) => p.toUpperCase()}
        canBuild={(id) => id === "lub"}
        onBuild={() => {}}
      />,
    );
    expect(html).toContain('class="pg-board"');
    expect(html).toContain('class="pg-svg"');
    expect(html).toContain("Hamburg");
    expect(html).toContain("#0000ff");
    expect(html).toContain("you can build here");
  });
});
