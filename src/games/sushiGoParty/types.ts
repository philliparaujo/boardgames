import { Kind } from "./data";

// A physical card in the deck. `v` is the nigiri type, onigiri shape or fruit type.
export interface SgpCard {
  id: number;
  kind: Kind;
  v?: string;
}

// What a played card currently is. A special order copies another card, so its `as` is that card.
export interface Eff {
  kind: Kind;
  v?: string;
}

// A card in front of a player.
export interface Played {
  id: number;
  card: SgpCard; // as it was played; a special order keeps its own card here
  as?: Eff; // special order: the card it copies
  turn: number; // round * 100 + turn, so "an earlier turn" is a plain comparison
  flipped?: boolean; // takeout box: now worth 2 and no longer the card it shows
  covered?: boolean; // wasabi: a nigiri is on it
  wasabiId?: number; // nigiri: the wasabi it sits on
}

// Choices made when a card is played: which card a special order copies, which cards a takeout box flips.
export interface Targets {
  copyId?: number;
  flipIds?: number[];
}

export interface Want {
  kind: Kind;
  v?: string;
}

// Bonus actions called on a later turn. Chopsticks take a second card; a spoon takes a named card.
export type Bonus =
  | { type: "chopsticks"; id: number; second: number; targets?: Targets }
  | { type: "spoon"; id: number; want: Want; targets?: Targets };

export interface Pick {
  cardId: number;
  targets?: Targets;
  bonuses?: Bonus[];
}

// One step of resolving a turn, in order.
export type Step =
  | { t: "play"; pid: string; card: SgpCard; targets?: Targets }
  | { t: "chop"; pid: string; id: number; second: number; targets?: Targets }
  | { t: "spoon"; pid: string; id: number; want: Want; targets?: Targets };

export interface PendingMenu {
  pid: string;
  options: SgpCard[];
}

export interface RoundResult {
  round: number;
  points: Record<string, number>;
}

// Everything stored in GameDoc.state for a Sushi Go Party! game.
export interface SgpState {
  menu: string; // preset id
  menuName: string;
  kinds: Kind[]; // every kind in play, for spoon requests
  handSize: number;
  order: string[]; // player ids, seat order; hands pass to the next seat
  names: Record<string, string>; // display names, for the log
  base: SgpCard[]; // every non-dessert card, reshuffled each round
  pool: SgpCard[]; // dessert cards not yet set aside for scoring
  round: number; // 1–3
  turn: number; // 1 to handSize
  deck: SgpCard[]; // undealt cards (also the menu draw pile)
  hands: Record<string, SgpCard[]>; // cards each player still holds this turn
  picks: Record<string, Pick>; // this turn's picks, until everyone has picked
  // Every card each player played last turn. Games started before this change hold labels instead.
  reveal: Record<string, Array<Eff | string>>;
  tableau: Record<string, Played[]>; // cards in front of each player this round
  aside: Record<string, Played[]>; // desserts set aside, scored at game end
  queue: Step[]; // steps still to resolve this turn
  pending: PendingMenu | null; // a menu draw waiting for its player's choice
  misoThisTurn: number[];
  uramakiPlaces: number; // places already awarded for uramaki this round
  immediate: Record<string, number>; // points scored during this round as they happened
  rounds: RoundResult[];
  totals: Record<string, number>; // total points so far (game end: including desserts)
  dessertScores?: Record<string, number>; // set once the game ends
  done: boolean;
  log: string[];
}

export type SgpAction =
  | { type: "start"; menu: string; cards?: Kind[] } // cards: only for a custom menu
  | { type: "pick"; cardId: number; targets?: Targets; bonuses?: Bonus[] }
  | { type: "menuPick"; cardId: number; targets?: Targets };
