import { useEffect, useRef, useState } from "react";
import { newEntries } from "../../ui/Moments";
import { AopState, Species } from "./types";

// What just changed on the board, so the view can animate it instead of jumping to the new
// state. Only for show: nothing here affects the game.

export interface SpeciesFx {
  pop: number; // the values before the change, so lost or new cells can be animated
  food: number;
  cls: string[]; // animation classes for the whole board
}

export interface BoardFx {
  n: number; // counts changes, so a repeated animation restarts
  species: Record<number, SpeciesFx>;
  flipped: number[]; // trait cards just turned face-up
  ghostsFrom: number; // index in s.fallen from which extinct species are new
  wh: number | null; // the Watering Hole's food before the change
}

const NONE: Omit<BoardFx, "n"> = { species: {}, flipped: [], ghostsFrom: Infinity, wh: null };
const SHOW_MS = 1600;

function allSpecies(s: AopState): [string, Species][] {
  return s.order.flatMap((id) => (s.players[id]?.species ?? []).map((sp): [string, Species] => [id, sp]));
}

// The differences between two snapshots, or null when nothing visible changed.
export function diffBoards(prev: AopState, next: AopState): Omit<BoardFx, "n"> | null {
  const before = new Map(allSpecies(prev).map(([, sp]) => [sp.id, sp]));
  const species: Record<number, SpeciesFx> = {};
  const flipped: number[] = [];
  const add = (sp: Species, old: Species | undefined, cls: string) => {
    if (!species[sp.id]) species[sp.id] = { pop: old?.pop ?? sp.pop, food: old?.food ?? sp.food, cls: [] };
    const f = species[sp.id];
    if (!f.cls.includes(cls)) f.cls.push(cls);
  };

  for (const [, sp] of allSpecies(next)) {
    const old = before.get(sp.id);
    if (!old) {
      add(sp, undefined, "aop-fx-new");
      continue;
    }
    if (sp.pop < old.pop || sp.body < old.body) add(sp, old, "aop-fx-hurt");
    if (sp.pop > old.pop || sp.body > old.body) add(sp, old, "aop-fx-grow");
    if (sp.food > old.food) add(sp, old, "aop-fx-eat");
    for (const c of sp.traits) if (!c.hidden && old.traits.some((o) => o.id === c.id && o.hidden)) flipped.push(c.id);
  }

  // Attacks, from the log: "{a}'s Name attacks {b}'s Name".
  const named = (owner: string, name: string) =>
    [...allSpecies(next), ...allSpecies(prev)].find(([id, sp]) => id === owner && sp.name === name)?.[1];
  for (const { text: line } of newEntries(prev.log, next.log)) {
    const m = /^\{([^}]+)\}'s (\S+) attacks \{([^}]+)\}'s ([^\s.]+)/.exec(line);
    if (!m) continue;
    const hunter = named(m[1], m[2]);
    const prey = named(m[3], m[4]);
    if (hunter) add(hunter, before.get(hunter.id), "aop-fx-lunge");
    if (prey) add(prey, before.get(prey.id), "aop-fx-hit");
  }

  const ghostsFrom = next.fallen.length > prev.fallen.length ? prev.fallen.length : Infinity;
  const wh = prev.wh !== next.wh ? prev.wh : null;
  if (!Object.keys(species).length && !flipped.length && ghostsFrom === Infinity && wh === null) return null;
  return { species, flipped, ghostsFrom, wh };
}

// Compares each new game state with the one before and reports what changed, for about
// a second and a half.
export function useBoardFx(s: AopState | undefined): BoardFx {
  const [fx, setFx] = useState<BoardFx>({ ...NONE, n: 0 });
  const prev = useRef<AopState | null>(null);
  const prevJson = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!s) return;
    const json = JSON.stringify(s);
    if (json === prevJson.current) return; // a predicted state and its confirmed copy
    const before = prev.current;
    prev.current = s;
    prevJson.current = json;
    if (!before) return;
    const d = diffBoards(before, s);
    if (!d) return;
    setFx((f) => ({ ...d, n: f.n + 1 }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      setFx((f) => ({ ...NONE, n: f.n }));
    }, SHOW_MS);
  }, [s]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return fx;
}
