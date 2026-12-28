import { existsSync } from "fs";
import { renderToStaticMarkup } from "react-dom/server";
import { GameDoc, GameRecord } from "../../types";
import { cardData, CARDS } from "./data";
import { isSymbol, symbolsIn } from "./CardView";
import { EverdellDuoView } from "./EverdellDuoView";
import { RulesPanel } from "./RulesPanel";
import { reduce } from "./rules";
import { finalResults } from "./scoring";
import { DuoState } from "./types";

const waiting: GameDoc<DuoState> = {
  gameType: "everdellDuo",
  maxPlayers: 2,
  createdAt: 0,
  createdBy: "alice",
  status: "waiting",
  players: [
    { id: "alice", name: "Alice" },
    { id: "bob", name: "Bob" },
  ],
};

function render(game: GameDoc<DuoState>, playerId: string): string {
  const record: GameRecord = { ...game, id: "g1" };
  return renderToStaticMarkup(<EverdellDuoView game={record} playerId={playerId} onAction={async () => {}} />);
}

describe("EverdellDuoView", () => {
  const started = reduce(waiting, { type: "start" }, "alice");
  const { hare, tortoise, meadow } = started.state!;
  const playing = reduce(started, { type: "choose", ids: [meadow[0]!] }, tortoise);

  it("only lets the host start", () => {
    expect(render(waiting, "alice")).toContain("Start game");
    expect(render(waiting, "bob")).not.toContain("Start game");
    expect(render(waiting, "bob")).toContain("Competitive");
  });

  it("shows a pending choice only to the player making it", () => {
    expect(render(started, tortoise)).toContain("Draw a card from the Meadow");
    expect(render(started, hare)).not.toContain("Draw a card from the Meadow");
    expect(render(started, hare)).toContain("to choose");
  });

  it("lets the player click Meadow cards in place, without repeating them in the choice panel", () => {
    const html = render(started, tortoise);
    expect(html).toContain("Click a highlighted card or location on the board.");
    expect(html).not.toContain("duo-options");
    expect(html.split(" is-playable").length - 1).toBe(12);
  });

  it("shows your own hand but not your opponent's", () => {
    const name = cardData(playing.state!.players[hare].hand[0]).name;
    expect(render(playing, hare)).toContain("Your turn");
    expect(render(playing, hare)).toContain(`>${name}<`);
    expect(render(playing, tortoise)).not.toContain(`>${name}<`);
    expect(render(playing, "someone else")).not.toContain(`>${name}<`);
  });

  it("shows the final scores", () => {
    const state = { ...playing.state!, current: null, results: finalResults(playing.state!) };
    expect(render({ ...playing, status: "finished", state }, hare)).toMatch(/wins!|You win!|It&#x27;s a tie!/);
  });

  it("only uses known symbols in card text, and marks every red card as a worker spot", () => {
    const unknown = CARDS.flatMap((c) => symbolsIn(c.text).filter((k) => !isSymbol(k)).map((k) => `${c.id}: ${k}`));
    expect(unknown).toEqual([]);
    for (const c of CARDS) expect([c.id, c.text.indexOf("{worker}") === 0]).toEqual([c.id, c.color === "red"]);
  });

  it("renders the rules with the symbol key", () => {
    const html = renderToStaticMarkup(<RulesPanel />);
    expect(html).toContain("Place a worker");
    expect(html).toContain("1 of any resource");
  });

  it("has a picture for every card that claims one", () => {
    const missing = CARDS.filter((c) => c.art && !existsSync(`public/everdellDuo/cards/${c.id}.jpg`));
    expect(missing.map((c) => c.id)).toEqual([]);
  });
});
