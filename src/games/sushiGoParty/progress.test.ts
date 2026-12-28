import { GameDoc } from "../../types";
import { PRESETS, menuProblem } from "./data";
import { platesOf, roundBreakdown } from "./progress";
import { earlierCards, reduce, scoreRound } from "./rules";
import { SgpState } from "./types";

// Plays random games on every menu, calling `each` with every step.
function playAll(each: (prev: SgpState, next: SgpState) => void) {
  for (const n of [2, 3, 5, 8])
    for (const menu of PRESETS) {
      if (menuProblem(menu, n)) continue;
      const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
      let g: GameDoc<SgpState> = { gameType: "sushiGoParty", maxPlayers: 8, createdAt: 0, createdBy: "p0", status: "waiting", players };
      g = reduce(g, { type: "start", menu: menu.id }, "p0");
      while (!g.state!.done) {
        const s = g.state!;
        const pid = s.pending?.pid ?? s.order.find((p) => !s.picks[p])!;
        const cards = s.pending ? s.pending.options.filter((c) => c.kind !== "menu") : s.hands[pid];
        const card = cards[Math.floor(Math.random() * cards.length)];
        const earlier = earlierCards(s, pid);
        const targets =
          card.kind === "specialOrder" && earlier.length
            ? { copyId: earlier[0].id }
            : card.kind === "takeout" && earlier.some((e) => !e.flipped)
              ? { flipIds: [earlier.find((e) => !e.flipped)!.id] }
              : undefined;
        g = reduce(g, { type: s.pending ? "menuPick" : "pick", cardId: card.id, targets }, pid);
        each(s, g.state!);
      }
    }
}

const sum = (xs: Array<number | null>) => xs.reduce<number>((a, b) => a + (b ?? 0), 0);

it("splits every table into plates that add up to the real score", () => {
  let checked = 0;
  playAll((_, s) => {
    if (s.done) return;
    const real = scoreRound(s);
    for (const p of s.order) {
      expect(sum(platesOf(s, p).map((x) => x.points)) + s.immediate[p]).toBe(real[p]);
      checked++;
    }
  });
  expect(checked).toBeGreaterThan(1000);
});

it("explains each round's points, and never shows parts that don't add up", () => {
  let known = 0;
  let all = 0;
  playAll((prev, next) => {
    if (next.rounds.length === prev.rounds.length) return;
    const points = next.rounds[next.rounds.length - 1].points;
    for (const row of roundBreakdown(prev, points)) {
      all++;
      if (!row.parts) continue;
      known++;
      expect(sum(Object.values(row.parts))).toBe(points[row.id]);
    }
  });
  expect(known / all).toBeGreaterThan(0.8);
});
