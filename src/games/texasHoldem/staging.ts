import { canonical } from "../../utils/canonical";
import { useCallback, useEffect, useRef, useState } from "react";
import { newEntries } from "../../ui/Moments";
import { Card, HoldemState, Street } from "./types";

// The rules settle a hand in one step: an all-in deals every remaining street and pays the
// pot at once. For the players that's over before they see it, so the view plays it back in
// frames: hands face up, then each street, then the payout. Nothing here changes the game.
export interface Frame {
  state: HoldemState;
  faceUp: Record<string, Card[]>; // hands turned over before the result is shown
  hold: number; // shortest time on screen, in ms, before a newer frame replaces it
}

const STREET_AT: Record<number, Street> = { 0: "preflop", 3: "flop", 4: "turn", 5: "river" };
export const CARD_HOLD = 1200;
export const RESULT_HOLD = 4500;
export const FOLD_HOLD = 2200;

const still = (state: HoldemState): Frame => ({
  state,
  faceUp: {},
  hold: state.result ? (state.result.byFold ? FOLD_HOLD : RESULT_HOLD) : 0,
});

export function framesFor(prev: HoldemState | null, next: HoldemState): Frame[] {
  const result = next.result;
  if (!prev || prev.hand !== next.hand || prev.result || !result || result.byFold) return [still(next)];
  const faceUp = Object.fromEntries(Object.entries(result.shown).map(([id, h]) => [id, h.cards]));
  // The table just before the payout: same bets, winnings not handed out yet.
  const seats = Object.fromEntries(
    next.order.map((id) => [id, { ...next.seats[id], chips: next.seats[id].chips - (result.won[id] ?? 0) }]),
  );
  const log = [...prev.log, ...newEntries(prev.log, next.log).slice(0, 1)];
  const from = prev.board.length;
  const counts = [from, 3, 4, 5].filter((n, i) => i === 0 || n > from);
  return [
    ...counts.map((n) => ({
      state: {
        ...next,
        seats,
        log,
        board: next.board.slice(0, n),
        street: STREET_AT[n],
        current: null,
        result: null,
        winner: null,
        history: prev.history,
      },
      faceUp,
      hold: CARD_HOLD,
    })),
    still(next),
  ];
}

// The frame to show now. `skip` moves on without waiting (used when you deal the next hand).
export function useFrames(s: HoldemState | undefined): { frame: Frame | null; skip: () => void } {
  const [frame, setFrame] = useState<Frame | null>(() => (s ? { ...still(s), hold: 0 } : null));
  const last = useRef<{ s: HoldemState; json: string } | null>(s ? { s, json: canonical(s) } : null);
  const queue = useRef<Frame[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pump = useCallback(() => {
    while (!timer.current && queue.current.length) {
      const f = queue.current.shift()!;
      setFrame(f);
      if (f.hold)
        timer.current = setTimeout(() => {
          timer.current = null;
          pump();
        }, f.hold);
    }
  }, []);

  useEffect(() => {
    if (!s) return;
    const json = canonical(s);
    if (last.current?.json === json) return; // a predicted move, now confirmed
    queue.current.push(...framesFor(last.current?.s ?? null, s));
    last.current = { s, json };
    pump();
  }, [s, pump]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );

  const skip = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pump();
  }, [pump]);

  return { frame, skip };
}

// Where everyone finished: the winner first, then the others by how long they lasted.
export function standings(s: HoldemState): { id: string; rank: number; chips: number; outIn: number | null }[] {
  const history = s.history ?? [];
  const rows = s.order.map((id) => {
    const out = history.find((h) => h.hand > 0 && (h.chips[id] ?? 0) === 0);
    return { id, chips: s.seats[id].chips, outIn: s.seats[id].chips > 0 ? null : (out?.hand ?? 0) };
  });
  return rows.map((r) => ({
    ...r,
    rank: 1 + rows.filter((o) => (o.outIn ?? Infinity) > (r.outIn ?? Infinity) || o.chips > r.chips).length,
  }));
}
