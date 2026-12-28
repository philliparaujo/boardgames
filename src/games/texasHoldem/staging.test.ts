import { GameDoc } from "../../types";
import { potTotal, reduce } from "./rules";
import { framesFor, standings } from "./staging";
import { HoldemState } from "./types";

const waiting: GameDoc<HoldemState> = {
  gameType: "texasHoldem",
  maxPlayers: 2,
  createdAt: 0,
  createdBy: "a",
  status: "waiting",
  players: [
    { id: "a", name: "A" },
    { id: "b", name: "B" },
  ],
};
const start = () => reduce(waiting, { type: "start" }, "a");
const act = (g: GameDoc<HoldemState>, type: string) => reduce(g, { type }, g.state!.current!);

describe("framesFor", () => {
  it("plays an all-in street by street, then the payout", () => {
    const shoved = act(start(), "allIn");
    const done = act(shoved, "call");
    const frames = framesFor(shoved.state!, done.state!);
    expect(frames.map((f) => f.state.board.length)).toEqual([0, 3, 4, 5, 5]);
    expect(frames.map((f) => !!f.state.result)).toEqual([false, false, false, false, true]);
    // Nobody can tell who won from the chips before the payout, and none go missing.
    for (const f of frames.slice(0, -1)) {
      const { seats, order } = f.state;
      expect(order.reduce((n, id) => n + seats[id].chips, 0) + potTotal(f.state)).toBe(2000);
      expect(f.state.winner).toBeNull();
      expect(Object.keys(f.faceUp).sort()).toEqual(["a", "b"]);
    }
    expect(frames[4].state).toBe(done.state);
  });

  it("doesn't slow down ordinary moves", () => {
    const g = start();
    const next = act(g, "call");
    expect(framesFor(g.state!, next.state!)).toEqual([{ state: next.state, faceUp: {}, hold: 0 }]);
  });

  it("never shows hands when everyone else folded", () => {
    const g = start();
    const frames = framesFor(g.state!, act(g, "fold").state!);
    expect(frames).toHaveLength(1);
    expect(frames[0].faceUp).toEqual({});
  });
});

it("ranks players by how long they lasted", () => {
  const s = start().state!;
  const seat = (chips: number) => ({ ...s.seats.a, chips });
  const over: HoldemState = {
    ...s,
    order: ["a", "b", "c"],
    seats: { a: seat(0), b: seat(3000), c: seat(0) },
    history: [
      { hand: 0, chips: { a: 1000, b: 1000, c: 1000 } },
      { hand: 4, chips: { a: 900, b: 2100, c: 0 } },
      { hand: 9, chips: { a: 0, b: 3000, c: 0 } },
    ],
  };
  expect(standings(over).map((r) => [r.id, r.rank])).toEqual([["a", 2], ["b", 1], ["c", 3]]);
});
