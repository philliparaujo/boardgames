import { cardData, eventData, JOURNEY_POINTS } from "./data";
import { COLORS, DuoState, PlayerScore, RESOURCES, Results } from "./types";

// Cards in the player's city of a color or type.
const count = (s: DuoState, p: string, what: string) =>
  s.players[p].city.filter((id) => cardData(id).color === what || cardData(id).type === what).length;

// The player with the most cards in hand and city combined, or null on a tie.
export function journeyWinner(s: DuoState): string | null {
  const size = (p: string) => s.players[p].hand.length + s.players[p].city.length;
  if (size(s.hare) === size(s.tortoise)) return null;
  return size(s.hare) > size(s.tortoise) ? s.hare : s.tortoise;
}

// Events achieved, including the Journey.
function eventCount(s: DuoState, p: string): number {
  return s.events.filter((e) => e.claimedBy === p).length + (journeyWinner(s) === p ? 1 : 0);
}

// End-of-game bonus from one purple card (0 for other cards).
export function purplePoints(s: DuoState, p: string, id: string): number {
  const me = s.players[p];
  switch (id) {
    case "bank":
      return Math.floor(me.points / 3);
    case "castle":
      return count(s, p, "construction");
    case "evertree":
      return 2 * count(s, p, "purple");
    case "hallofrecords":
      return count(s, p, "blue");
    case "hiddenspring":
      return 2 * count(s, p, "tan");
    case "palace":
      return 2 * COLORS.filter((c) => count(s, p, c) >= 3).length;
    case "theater":
      return 2 * (me.occupied + me.city.filter((c) => s.housed.indexOf(c) !== -1).length);
    case "architect":
      return 2 * RESOURCES.filter((r) => me.resources[r] > 0).length;
    case "bard":
      return 2 * count(s, p, "red");
    case "chancellor":
      return Math.min(count(s, p, "construction"), count(s, p, "critter"));
    case "harvester":
      return count(s, p, "green");
    case "historian":
      return me.hand.length;
    case "king":
      return 2 * eventCount(s, p);
    case "queen":
      return count(s, p, "critter");
    default:
      return 0;
  }
}

// What the player would score if the game ended now.
export function scorePlayer(s: DuoState, p: string): PlayerScore {
  const me = s.players[p];
  const sum = (f: (id: string) => number) => me.city.reduce((n, id) => n + f(id), 0);
  const cards = sum((id) => cardData(id).points);
  const purple = sum((id) => purplePoints(s, p, id));
  const tokens = me.points + sum((id) => s.cardPoints[id] ?? 0);
  const events = s.events.reduce((n, e) => n + (e.claimedBy === p ? eventData(e.id).points : 0), 0);
  const journey = journeyWinner(s) === p ? JOURNEY_POINTS : 0;
  return { id: p, cards, purple, tokens, events, journey, total: cards + purple + tokens + events + journey };
}

export function finalResults(s: DuoState): Results {
  const ids = [s.hare, s.tortoise];
  const scores = ids.map((p) => scorePlayer(s, p));
  // Points, then most Events, resources, cards in city, and cards in hand.
  const [a, b] = ids.map((p, i) => {
    const me = s.players[p];
    const resources = RESOURCES.reduce((n, r) => n + me.resources[r], 0);
    return [scores[i].total, eventCount(s, p), resources, me.city.length, me.hand.length];
  });
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return { scores, winners: [a[i] > b[i] ? ids[0] : ids[1]] };
  }
  return { scores, winners: ids };
}
