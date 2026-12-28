import { COLOR, DESSERT_KINDS, fruitsOf, iconsOf, Kind, KINDS, NAME, NIGIRI_VALUE } from "./data";
import { effOf, scoreRound } from "./rules";
import { Eff, Played, SgpCard, SgpState } from "./types";

// Display only: what each player's table is worth right now, set by set. The rules score a
// round as one number; this splits that number up so players can see where it comes from.
export interface Plate {
  key: string;
  kind: Kind;
  items: Eff[];
  latest: boolean; // holds a card played last turn
  note: string; // how the set is going
  points: number | null; // if the round ended now; null for cards that never score by themselves
}

type Tables = Pick<SgpState, "order" | "tableau">;

const ordinal = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);
const DUMPLINGS = [0, 1, 3, 6, 10, 15];
const ONIGIRI = [0, 1, 4, 9, 16];

function onigiri(shapes: string[]): number {
  const counts = Array.from(new Set(shapes)).map((v) => shapes.filter((x) => x === v).length);
  let total = 0;
  for (let i = 0; i < Math.max(0, ...counts); i++) total += ONIGIRI[counts.filter((c) => c > i).length];
  return total;
}

export function platesOf(s: Tables, pid: string, latestTurn = -1): Plate[] {
  const live = (p: string) => (s.tableau[p] ?? []).filter((e) => !e.flipped);
  const of = (p: string, kind: Kind) => live(p).filter((e) => effOf(e).kind === kind);
  const count = (p: string, kind: Kind) => of(p, kind).length;
  const colours = (p: string) => live(p).map((e) => COLOR[effOf(e).kind]);
  // Place among everyone holding that kind; players level on count share a place.
  const placeOf = (kind: Kind, amount = count) =>
    new Set(s.order.map((p) => amount(p, kind)).filter((c) => c > amount(pid, kind))).size + 1;
  const icons = (p: string, kind: Kind) => of(p, kind).reduce((t, e) => t + iconsOf(kind, effOf(e).v), 0);
  const iconCount = (n: number) => `${n} icon${n === 1 ? "" : "s"}`;

  const describe = (kind: Kind, items: Played[]): [string, number | null] => {
    const n = items.length;
    switch (kind) {
      case "nigiri": {
        const value = items.reduce((t, e) => t + (NIGIRI_VALUE[effOf(e).v ?? "egg"] ?? 0) * (e.wasabiId !== undefined ? 3 : 1), 0);
        return [items.some((e) => e.wasabiId !== undefined) ? "Tripled by wasabi" : `${n} card${n > 1 ? "s" : ""}`, value];
      }
      case "maki": {
        const place = placeOf(kind, icons);
        const awards = s.order.length <= 5 ? [6, 3] : [6, 4, 2];
        return [`${iconCount(icons(pid, kind))}, ${ordinal(place)}`, awards[place - 1] ?? 0];
      }
      case "temaki": {
        const all = s.order.map((p) => count(p, kind));
        const fewest = s.order.length > 2 && n === Math.min(...all) && all.some((c) => c !== n);
        const most = n === Math.max(...all);
        return [most ? "Most" : fewest ? "Fewest" : ordinal(placeOf(kind)), (most ? 4 : 0) - (fewest ? 4 : 0)];
      }
      case "uramaki":
        return [`${icons(pid, kind)} of 10 icons`, null];
      case "tempura":
        return [n % 2 ? "1 of 2" : "Set done", Math.floor(n / 2) * 5];
      case "sashimi":
        return [n % 3 ? `${n % 3} of 3` : "Set done", Math.floor(n / 3) * 10];
      case "dumpling":
        return [n >= 5 ? "Best score" : `Next: ${DUMPLINGS[n + 1]}`, DUMPLINGS[Math.min(n, 5)]];
      case "eel":
        return [n === 1 ? "Needs one more" : "Safe", n === 1 ? -3 : 7];
      case "tofu":
        return [n === 1 ? "Two is best" : n === 2 ? "Don't add more" : "Too many", n === 1 ? 2 : n === 2 ? 6 : 0];
      case "onigiri": {
        const shapes = items.map((e) => effOf(e).v ?? "");
        const kinds = new Set(shapes).size;
        return [`${kinds} of 4 shapes`, onigiri(shapes)];
      }
      case "edamame": {
        const others = s.order.filter((p) => p !== pid && count(p, kind) > 0).length;
        return [`${others} other${others === 1 ? " has" : "s have"} some`, Math.min(4, others) * n];
      }
      case "miso":
        return ["Only one that turn", 3 * n];
      case "soy": {
        const kinds = new Set(colours(pid)).size;
        const most = Math.max(...s.order.map((p) => new Set(colours(p)).size));
        return [`${kinds} colours${kinds === most ? ", most" : ` of ${most}`}`, kinds === most ? 4 * n : 0];
      }
      case "tea": {
        const list = colours(pid);
        const largest = Math.max(0, ...list.map((c) => list.filter((x) => x === c).length));
        return [`Biggest colour: ${largest}`, largest * n];
      }
      case "wasabi": {
        const open = items.filter((e) => !e.covered).length;
        return [open ? "Next nigiri ×3" : "Used", null];
      }
      case "chopsticks":
        return ["Ready: play 2", null];
      case "spoon":
        return ["Ready: take a card", null];
      default:
        return [(DESSERT_KINDS as Kind[]).includes(kind) ? "Scores at the end" : "", null];
    }
  };

  const plates: Plate[] = [];
  for (const kind of KINDS) {
    const items = of(pid, kind);
    // Having no temaki can cost points, so it shows too.
    if (!items.length && kind !== "temaki") continue;
    const [note, points] = describe(kind, items);
    if (!items.length && !(points && points < 0)) continue;
    plates.push({ key: kind, kind, items: items.map(effOf), latest: items.some((e) => e.turn === latestTurn), note, points });
  }
  const flipped = (s.tableau[pid] ?? []).filter((e) => e.flipped);
  if (flipped.length)
    plates.push({
      key: "flipped",
      kind: "takeout",
      items: flipped.map(() => ({ kind: "takeout" as Kind })),
      latest: false,
      note: "2 points each",
      points: 2 * flipped.length,
    });
  return plates;
}

export const pointsNow = (s: SgpState, pid: string) => scoreRound(s)[pid] ?? 0;

// Desserts already kept, as counts to compare: fruit is counted by icon.
export function dessertsOf(entries: Played[]): { label: string; eff: Eff; n: number }[] {
  const out: Record<string, { label: string; eff: Eff; n: number }> = {};
  for (const e of entries) {
    const eff = effOf(e);
    for (const v of eff.kind === "fruit" ? fruitsOf(eff.v) : [undefined]) {
      const key = v ?? eff.kind;
      out[key] = out[key] ?? { label: v ?? NAME[eff.kind].toLowerCase(), eff: { kind: eff.kind, v }, n: 0 };
      out[key].n++;
    }
  }
  return Object.values(out);
}

export interface RoundRow {
  id: string;
  points: number;
  // Points by kind, or null when they couldn't be worked out for this player.
  parts: Partial<Record<Kind, number>> | null;
}

// Where each player's points came from in the round that just ended. The rules clear the
// table in the same step, so the last turn is replayed from the state before it. Each result
// is checked against the real score, and dropped if the two don't agree.
export function roundBreakdown(prev: SgpState, points: Record<string, number>): RoundRow[] {
  const tableau: SgpState["tableau"] = JSON.parse(JSON.stringify(prev.tableau));
  const miso: number[] = [...prev.misoThisTurn];
  const lay = (pid: string, card: SgpCard) => {
    if (card.kind === "menu" || card.kind === "takeout" || card.kind === "specialOrder") return;
    const entry: Played = { id: card.id, card, turn: prev.round * 100 + prev.turn };
    if (card.kind === "nigiri") {
      const wasabi = tableau[pid].find((e) => effOf(e).kind === "wasabi" && !e.covered && !e.flipped);
      if (wasabi) {
        wasabi.covered = true;
        entry.wasabiId = wasabi.id;
      }
    }
    if (card.kind === "miso") miso.push(card.id);
    tableau[pid].push(entry);
  };
  if (prev.pending) prev.queue.forEach((step) => step.t === "play" && lay(step.pid, step.card));
  else for (const pid of prev.order) if (prev.hands[pid]?.length === 1) lay(pid, prev.hands[pid][0]);
  if (miso.length > 1) for (const pid of prev.order) tableau[pid] = tableau[pid].filter((e) => !miso.includes(e.id));

  return prev.order.map((id) => {
    const parts: Partial<Record<Kind, number>> = {};
    for (const plate of platesOf({ order: prev.order, tableau }, id))
      if (plate.points) parts[plate.kind] = (parts[plate.kind] ?? 0) + plate.points;
    const rest = points[id] - Object.values(parts).reduce((a, b) => a + b, 0);
    // Uramaki places are paid out as they happen: what's already banked, plus one last place.
    const uramaki = prev.kinds.includes("uramaki") && [0, 2, 5, 8].includes(rest - (prev.immediate[id] ?? 0));
    if (uramaki && rest) parts.uramaki = rest;
    return { id, points: points[id], parts: rest === 0 || uramaki ? parts : null };
  });
}
