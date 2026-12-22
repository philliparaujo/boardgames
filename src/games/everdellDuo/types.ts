export type Resource = "twig" | "resin" | "pebble" | "berry";
export const RESOURCES: Resource[] = ["twig", "resin", "pebble", "berry"];
export type Resources = Record<Resource, number>;

export type Color = "green" | "red" | "purple" | "blue" | "tan";
export const COLORS: Color[] = ["green", "red", "purple", "blue", "tan"];
export type CardType = "construction" | "critter";

// Where a printed value came from:
//   card        - read from the real card
//   tile        - read from the real Event or River tile
//   rulebook    - readable in the Everdell Duo rulebook or card index
//   everdell    - copied from the card of the same name in the original Everdell
//   placeholder - a guess, until someone checks the real component
export type Source = "card" | "tile" | "rulebook" | "everdell" | "placeholder";

export interface CardData {
  id: string;
  name: string;
  type: CardType;
  color: Color;
  cost: Partial<Resources>;
  // Paid by discarding a card from hand instead of resources.
  discardCost?: boolean;
  points: number;
  // Source of `cost` and `points`. Colour, type and text come from the card index.
  source: Source;
  text: string;
  // True if there is a picture in public/everdellDuo/cards.
  art: boolean;
}

// Besides cards in your city and single resources, Events can count:
//   resources - all your resources
//   hand      - cards in your hand
//   city      - all cards in your city
//   sameColor - cards in your city of whichever one color, except green, you have most of
export type EventItem = Color | CardType | Resource | "resources" | "hand" | "city" | "sameColor";
export interface EventData {
  id: string;
  name: string;
  set: "A" | "B" | "C" | "D" | "E" | "Faire";
  points: number;
  source: Source;
  // What you need to have.
  need?: Partial<Record<EventItem, number>>;
  // Or: more of these two things combined than your opponent, with at least one of
  // each and at least `min` in total.
  more?: { items: [EventItem, EventItem]; min: number };
}

export type RiverEffect =
  | "greenCity"
  | "greenMeadow"
  | "copyWorker"
  | "twoFarms"
  | "deckPlay"
  | "meadowPlay"
  | "play"
  | "trade";
export interface RiverData {
  id: string;
  text: string;
  source: Source;
  gain?: Partial<Resources>;
  any?: number; // resources of the player's choice
  effect?: RiverEffect;
}

// "farm:0".."farm:3", "river:0".."river:1", "event:0".."event:5", or "card:<id>"
export type Loc = string;
export interface Worker {
  player: string;
  loc: Loc;
}

export interface PlayerState {
  hand: string[];
  city: string[];
  resources: Resources;
  points: number; // point tokens
  occupied: number; // unused Occupied tokens
}

export interface EventSlot {
  id: string;
  claimedBy: string | null;
}

export interface ChoiceOption {
  id: string;
  label: string;
  card?: string; // card id, when the option is a card
}

// A decision the game is waiting for, possibly in the middle of an action.
export interface Pending {
  player: string;
  prompt: string;
  options: ChoiceOption[];
  min: number;
  max: number;
}

export interface LogEntry {
  by: string | null; // player id, or null for system messages
  text: string;
}

export interface PlayerScore {
  id: string;
  cards: number;
  purple: number;
  tokens: number;
  events: number;
  journey: number;
  total: number;
}
export interface Results {
  scores: PlayerScore[];
  winners: string[];
}

export interface DuoState {
  hare: string;
  tortoise: string;
  season: number; // 0 winter, 1 spring, 2 summer, 3 autumn
  current: string | null;
  sun: number; // 0..6
  moon: number; // 0..6
  deck: string[]; // index 0 is the top
  discard: string[]; // the last one is the top
  meadow: (string | null)[]; // 12 slots: top row 0-5, bottom row 6-11
  riverDeck: string[];
  river: string[];
  events: EventSlot[];
  players: Record<string, PlayerState>;
  workers: Worker[]; // deployed workers only
  // Things lying on cards, by card id. Every card is unique, so this needs no owner.
  cardPoints: Record<string, number>; // Bridge, Clocktower, Courthouse
  tucked: Record<string, string[]>; // Dungeon, Trail Guide
  housed: string[]; // constructions with an Occupied token on them
  storehouse: Resources;
  seed: number; // for reshuffling, so replaying an action gives the same result
  pending: Pending | null;
  // The action in progress while `pending` is set. It is replayed from `base`
  // (the state before the action, as JSON) with the answers so far.
  turn: { base: string; action: string; by: string; answers: { ids: string[] }[]; canCancel: boolean } | null;
  results: Results | null;
  log: LogEntry[];
  // Running scores are hidden until the game ends. Missing in older games: shown.
  hideScores?: boolean;
}

export type Track = "sun" | "moon";
export type DuoAction =
  // hideScores: keep running scores hidden until the game ends (the default).
  | { type: "start"; hideScores?: boolean }
  | { type: "placeWorker"; loc: Loc }
  | { type: "playCard"; card: string }
  // from: "deck", or the id of a Meadow card
  | { type: "pickCard"; from: string; move: Track }
  // Discard cards in pairs, for 1 resource per pair. Doesn't use up the turn.
  | { type: "tradeCards"; cards: string[] }
  | { type: "choose"; ids: string[] }
  | { type: "cancel" };
