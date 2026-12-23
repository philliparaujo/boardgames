// A card is a rank then a suit, e.g. "As" (ace of spades), "Td" (ten of diamonds), "2c".
export type Card = string;

export const RANKS = "23456789TJQKA";
export const SUITS = "cdhs";

export type Street = "preflop" | "flop" | "turn" | "river" | "done";

export interface SeatState {
  chips: number; // chips behind, not counting this hand's bets
  hole: Card[]; // empty for players out of the hand
  folded: boolean; // also true for players with no chips, who sit the hand out
  allIn: boolean;
  bet: number; // put in on the current street
  committed: number; // put in this hand, all streets (includes `bet`)
  // The street's bet to match when this player last acted, or null if they haven't
  // acted this street. Used to tell whether a raise has reopened the betting to them.
  actedAt: number | null;
}

// One pot paid out at the end of a hand. A hand with all-ins has several (main and side pots).
export interface PotResult {
  amount: number;
  winners: string[];
  // Name of the winning hand, e.g. "Two pair, kings and sevens". Missing when everyone else folded.
  hand?: string;
}

export interface HandResult {
  pots: PotResult[];
  // Hands turned face up at showdown: player id -> hole cards and best hand name.
  shown: Record<string, { cards: Card[]; hand: string }>;
  byFold: boolean; // everyone else folded, no showdown
  won: Record<string, number>; // chips each winner took from the pots
}

export interface LogEntry {
  by: string | null; // player id, or null for the dealer
  text: string;
}

// Everything stored in GameDoc.state for a Texas Hold'em game.
export interface HoldemState {
  order: string[]; // player ids in seat order (clockwise)
  seats: Record<string, SeatState>;
  smallBlind: number;
  bigBlind: number;
  startingChips: number;
  hand: number; // hands dealt so far, counting the one in progress
  dealer: string; // player id holding the button
  smallBlindSeat: string | null; // who posted the small blind this hand
  bigBlindSeat: string;
  deck: Card[]; // undealt cards; index 0 is the top
  board: Card[];
  street: Street;
  current: string | null; // whose turn it is, or null between hands
  currentBet: number; // the bet to match on this street
  minRaise: number; // smallest raise increment allowed (the last full bet or raise)
  result: HandResult | null; // how the last hand ended, until the next one is dealt
  winner: string | null; // set when one player has every chip
  log: LogEntry[];
  // Everyone's chips at the start (hand 0) and after each hand, for the chip graph.
  // Missing in games started before it was added.
  history?: ChipSnapshot[];
}

export interface ChipSnapshot {
  hand: number;
  chips: Record<string, number>;
}

export type HoldemAction =
  | { type: "start"; startingChips?: number; bigBlind?: number }
  | { type: "fold" }
  | { type: "check" }
  | { type: "call" }
  // Bet or raise so your total bet on this street becomes `to`.
  | { type: "raise"; to: number }
  | { type: "allIn" }
  | { type: "nextHand" };
