import { GameDoc } from "../../types";
import { reduce } from "./rules";
import { duoSounds } from "./sounds";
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

describe("duoSounds", () => {
  const started = reduce(waiting, { type: "start" }, "alice");
  const { hare, tortoise, meadow } = started.state!;
  const playing = reduce(started, { type: "choose", ids: [meadow[0]!] }, tortoise);

  it("plays the move, then tells only the next player it's their turn", () => {
    expect(duoSounds(started.state!, playing.state!, hare)).toEqual(["draw", "yourTurn"]);
    expect(duoSounds(started.state!, playing.state!, tortoise)).toEqual(["draw"]);
    const placed = reduce(playing, { type: "placeWorker", loc: "farm:0" }, hare);
    expect(duoSounds(playing.state!, placed.state!, tortoise)[0]).toBe("worker");
  });

  it("is silent when nothing changed", () => {
    expect(duoSounds(playing.state!, playing.state!, hare)).toEqual([]);
  });

  it("ends with a win or a loss, and nothing for someone watching", () => {
    const over: DuoState = { ...playing.state!, current: null, results: { scores: [], winners: [hare] } };
    expect(duoSounds(playing.state!, over, hare)).toEqual(["gameWon"]);
    expect(duoSounds(playing.state!, over, tortoise)).toEqual(["gameLost"]);
    expect(duoSounds(playing.state!, over, "watcher")).toEqual([]);
  });
});
