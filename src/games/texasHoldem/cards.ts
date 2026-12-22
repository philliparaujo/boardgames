import { Card, RANKS, SUITS } from "./types";

const SUIT_SYMBOLS: Record<string, string> = { c: "♣", d: "♦", h: "♥", s: "♠" };
const RANK_NAMES = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "jack", "queen", "king", "ace"];
const RANK_PLURALS = ["twos", "threes", "fours", "fives", "sixes", "sevens", "eights", "nines", "tens", "jacks", "queens", "kings", "aces"];

// Hand categories, weakest first. A hand's score starts with its category's index.
export const CATEGORIES = [
  "High card",
  "Pair",
  "Two pair",
  "Three of a kind",
  "Straight",
  "Flush",
  "Full house",
  "Four of a kind",
  "Straight flush",
] as const;

export function isCard(c: unknown): c is Card {
  return typeof c === "string" && c.length === 2 && RANKS.includes(c[0]) && SUITS.includes(c[1]);
}

// 0 for a two, up to 12 for an ace.
export const rankOf = (c: Card) => RANKS.indexOf(c[0]);
export const suitOf = (c: Card) => c[1];
export const isRed = (c: Card) => c[1] === "h" || c[1] === "d";

// "A♠", "10♥", "2♣".
export function cardLabel(c: Card): string {
  return `${c[0] === "T" ? "10" : c[0]}${SUIT_SYMBOLS[c[1]]}`;
}

export function cardsLabel(cards: Card[]): string {
  return cards.map(cardLabel).join(" ");
}

export function suitSymbol(c: Card): string {
  return SUIT_SYMBOLS[c[1]];
}

// A full 52-card deck in random order.
export function newDeck(): Card[] {
  const deck: Card[] = [];
  for (const r of RANKS) for (const s of SUITS) deck.push(r + s);
  return shuffle(deck);
}

export function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export interface Evaluated {
  // Compare two scores with compareScores: the category index, then tie-breaking ranks.
  score: number[];
  cards: Card[]; // the five cards that make the hand (fewer if fewer were given)
  name: string;
}

// Positive when `a` beats `b`, negative when it loses, 0 for a tie.
export function compareScores(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1);
    if (d !== 0) return d;
  }
  return 0;
}

// The best five-card hand from up to seven cards. With fewer than five cards (before the
// flop), only pairs and better made from those cards count.
export function bestHand(cards: Card[]): Evaluated {
  if (cards.length <= 5) return evaluate(cards);
  let best: Evaluated | null = null;
  for (const combo of combinations(cards, 5)) {
    const e = evaluate(combo);
    if (!best || compareScores(e.score, best.score) > 0) best = e;
  }
  return best!;
}

function combinations<T>(items: T[], k: number): T[][] {
  const out: T[][] = [];
  const pick = (start: number, chosen: T[]) => {
    if (chosen.length === k) {
      out.push(chosen);
      return;
    }
    for (let i = start; i <= items.length - (k - chosen.length); i++) pick(i + 1, [...chosen, items[i]]);
  };
  pick(0, []);
  return out;
}

// Scores exactly the given cards (at most five).
function evaluate(cards: Card[]): Evaluated {
  const sorted = [...cards].sort((a, b) => rankOf(b) - rankOf(a));
  const values = sorted.map(rankOf);
  // Groups of equal rank: biggest group first, then highest rank.
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  const groups = Array.from(counts).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const byGroup = groups.map(([v]) => v);

  const five = cards.length === 5;
  const flush = five && sorted.every((c) => suitOf(c) === suitOf(sorted[0]));
  let straightHigh = -1;
  if (five && groups.length === 5) {
    if (values[0] - values[4] === 4) straightHigh = values[0];
    else if (values.join() === "12,3,2,1,0") straightHigh = 3; // A-2-3-4-5, the five is high
  }

  const make = (category: number, ranks: number[], name: string, order = sorted): Evaluated => ({
    score: [category, ...ranks],
    cards: order,
    name,
  });
  // Cards ordered by group, so the hand reads naturally (e.g. K K 7 7 2).
  const grouped = [...sorted].sort(
    (a, b) => byGroup.indexOf(rankOf(a)) - byGroup.indexOf(rankOf(b)),
  );
  const wheelOrder = straightHigh === 3 ? [...sorted.slice(1), sorted[0]] : sorted;

  if (straightHigh >= 0 && flush) {
    return make(
      8,
      [straightHigh],
      straightHigh === 12 ? "Royal flush" : `Straight flush, ${RANK_NAMES[straightHigh]} high`,
      wheelOrder,
    );
  }
  if (groups[0][1] === 4) return make(7, byGroup, `Four of a kind, ${RANK_PLURALS[byGroup[0]]}`, grouped);
  if (groups[0][1] === 3 && groups[1]?.[1] === 2) {
    return make(6, byGroup, `Full house, ${RANK_PLURALS[byGroup[0]]} full of ${RANK_PLURALS[byGroup[1]]}`, grouped);
  }
  if (flush) return make(5, values, `Flush, ${RANK_NAMES[values[0]]} high`);
  if (straightHigh >= 0) return make(4, [straightHigh], `Straight, ${RANK_NAMES[straightHigh]} high`, wheelOrder);
  if (groups[0][1] === 3) return make(3, byGroup, `Three of a kind, ${RANK_PLURALS[byGroup[0]]}`, grouped);
  if (groups[0][1] === 2 && groups[1]?.[1] === 2) {
    return make(2, byGroup, `Two pair, ${RANK_PLURALS[byGroup[0]]} and ${RANK_PLURALS[byGroup[1]]}`, grouped);
  }
  if (groups[0][1] === 2) return make(1, byGroup, `Pair of ${RANK_PLURALS[byGroup[0]]}`, grouped);
  return make(0, values, values.length ? `High card, ${RANK_NAMES[values[0]]}` : "Nothing yet");
}
