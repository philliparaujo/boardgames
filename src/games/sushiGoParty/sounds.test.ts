import { GameDoc } from "../../types";
import { reduce } from "./rules";
import { sgpSounds } from "./sounds";
import { SgpState } from "./types";

const waiting: GameDoc<SgpState> = {
  gameType: "sushiGoParty",
  maxPlayers: 8,
  createdAt: 0,
  createdBy: "a",
  status: "waiting",
  players: ["a", "b"].map((id) => ({ id, name: id })),
};
const pickFirst = (g: GameDoc<SgpState>, id: string) => reduce(g, { type: "pick", cardId: g.state!.hands[id][0].id }, id);

describe("sgpSounds", () => {
  const start = reduce(waiting, { type: "start", menu: "sushiGo" }, "a");
  const one = pickFirst(start, "a");
  const both = pickFirst(one, "b");

  it("sounds your own pick, and tells the last player everyone is waiting", () => {
    expect(sgpSounds(start.state!, one.state!, "a")).toEqual(["pick"]);
    expect(sgpSounds(start.state!, one.state!, "b")).toEqual(["yourTurn"]);
    expect(sgpSounds(start.state!, one.state!, "watcher")).toEqual([]);
  });

  it("sounds the cards turning over, the end of a round and the end of the game", () => {
    expect(sgpSounds(one.state!, both.state!, "a")).toEqual(["reveal"]);
    let g = both;
    const ends: string[][] = [];
    while (!g.state!.done) {
      const s = g.state!;
      const next = pickFirst(g, s.order.find((p) => !s.picks[p])!);
      if (next.state!.round !== s.round || next.state!.done) ends.push(sgpSounds(s, next.state!, "a"));
      g = next;
    }
    expect(ends.slice(0, 2)).toEqual([["round"], ["round"]]);
    expect(["gameWon", "gameLost"]).toContain(ends[2][0]);
  });
});
