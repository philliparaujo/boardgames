import { useCallback, useEffect, useRef, useState } from "react";
import { canonical } from "../utils/canonical";

// Short callouts for what just happened ("Your turn", "Sheng claimed Paris–Zürich"), so
// news reaches you without reading the log. They never block clicks.
export interface Moment {
  text: string;
  detail?: string;
  tone?: "turn" | "good" | "bad" | "info";
  color?: string; // the player it's about
}

type Shown = Moment & { key: number };
const SHOW_MS = 3400;
const MAX_SHOWN = 3;

// With `replace`, news about a new move takes the place of what was still showing.
export function useMoments({ replace = false } = {}): { moments: Shown[]; push: (...items: Moment[]) => void } {
  const [moments, setMoments] = useState<Shown[]>([]);
  const next = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, []);
  const push = useCallback((...items: Moment[]) => {
    if (!items.length) return;
    const added = items.slice(-MAX_SHOWN).map((m) => ({ ...m, key: next.current++ }));
    setMoments((list) => (replace ? added : [...list, ...added].slice(-MAX_SHOWN)));
    const keys = added.map((m) => m.key);
    const t = setTimeout(() => {
      timers.current.delete(t);
      setMoments((list) => list.filter((m) => !keys.includes(m.key)));
    }, SHOW_MS);
    timers.current.add(t);
  }, [replace]);
  return { moments, push };
}

export function MomentStack({ moments }: { moments: Shown[] }) {
  return (
    <div className="ui-moments" role="status" aria-live="polite">
      {moments.map((m) => (
        <div
          key={m.key}
          className={`ui-moment ui-moment-${m.tone ?? "info"}`}
          style={m.color ? { ["--pc" as string]: m.color } : undefined}
        >
          <strong>{m.text}</strong>
          {m.detail && <span>{m.detail}</span>}
        </div>
      ))}
    </div>
  );
}

// Calls `onChange(previous, next)` when a new version of the state arrives. A predicted move
// and its confirmed copy are equal, so they count once. The first state is never reported.
export function useStateChange<S>(state: S | undefined, onChange: (prev: S, next: S) => void) {
  const prev = useRef<{ s: S; json: string } | null>(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    if (!state || prev.current?.s === state) return;
    const json = canonical(state);
    const before = prev.current;
    prev.current = { s: state, json };
    if (before && before.json !== json) cb.current(before.s, state);
  }, [state]);
}

// The entries added to the end of a log since `prev`, for logs that may be capped in length.
export function newEntries<T>(prev: T[], next: T[]): T[] {
  if (!prev.length) return next;
  const before = prev.map(canonical);
  const after = next.map(canonical);
  // Nothing dropped yet: the old log is the start of the new one.
  if (before.every((line, i) => line === after[i])) return next.slice(prev.length);
  // The oldest lines were dropped: find the longest end of the old log that starts the new one.
  for (let n = Math.min(before.length, after.length); n >= Math.min(3, before.length); n--)
    if (after.slice(0, n).every((line, i) => line === before[before.length - n + i])) return next.slice(n);
  return next.slice(-MAX_SHOWN);
}
