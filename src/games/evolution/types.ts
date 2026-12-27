export type TraitKey =
  | "ambush"
  | "burrowing"
  | "carnivore"
  | "climbing"
  | "cooperation"
  | "herding"
  | "fat"
  | "fertile"
  | "foraging"
  | "hardshell"
  | "horns"
  | "intelligence"
  | "longneck"
  | "pack"
  | "scavenger"
  | "symbiosis"
  | "warning"
  // Climate traits
  | "frills"
  | "fur"
  | "hibernation"
  | "migratory"
  | "mud"
  | "nocturnal";

// A weather icon printed on a card. Food cards with more suns warm the climate; more
// snowflakes cool it. Every card of a trait has the same icons (see TRAITS).
export type Weather = "sun" | "snow";

export type EventKey =
  | "coldSnap"
  | "heatWave"
  | "thaw"
  | "desert"
  | "meteor"
  | "wildfire"
  | "volcano";

// Weather that costs Population: species whose Body Size is within `sizes` lose `loss`.
export interface WeatherFx {
  kind: "cold" | "heat" | null;
  loss: number;
  sizes: [number, number];
}

export interface EventCard {
  id: number;
  e: EventKey;
  deck: "hot" | "cold";
  zone: number; // the space it sits in (index into ZONES)
  to?: number; // Volcanic Eruption only: the space the marker moves to after feeding
  fx?: WeatherFx & { food: number }; // Cold Snap and Heat Wave: replaces the space's weather and food
}

// What happened to the climate in the latest Modify Environment step, for the view.
export interface EnvReport {
  suns: number; // including Glacial Thaw's extra suns
  snows: number;
  from: number;
  to: number;
  label: string; // what set the weather: the space's name, or Cold Snap / Heat Wave
  event: EventKey | null;
  food: number; // plant food the space (or Cold Snap / Heat Wave) added or removed
  cards: number; // the food cards' total
  added: number; // the change to the Watering Hole
  losses: { owner: string; name: string; lost: number; why: string }[]; // weather and Wildfire losses
}

// A species that died this round, kept so the board can show what happened to it.
export interface Fallen {
  owner: string;
  name: string;
  body: number;
  traits: TraitKey[];
  fate: string; // may name players as {playerId}
}

// What happened in the feeding phase, shown until everyone continues.
export interface Recap {
  fed: {
    owner: string;
    name: string;
    ate: number;
    lost: number;
    pop: number;
  }[]; // survivors
  banked: Record<string, number>; // food each player put behind their screen this round
}

// Card colour group: defensive (white), carnivore (red), eating (green), climate (blue), other (yellow).
export type TraitGroup = "def" | "carn" | "eat" | "clim" | "other";

export interface Card {
  id: number;
  t: TraitKey;
}

// A trait card on a species. New traits stay hidden from other players until the
// Play Cards phase ends.
export interface PlacedTrait extends Card {
  hidden: boolean;
}

export interface Species {
  id: number; // unique for the whole game, so actions can name a species safely
  name: string;
  pop: number; // 1-6
  body: number; // 1-6
  food: number; // eaten this round, at most pop
  fat: number; // stored on Fat Tissue, at most body
  traits: PlacedTrait[]; // left to right as played
  fate?: string; // why it reached Population 0, set just before it is removed
}

export interface PlayerState {
  species: Species[]; // left to right; "to the right" means the next index
  hand: Card[];
  screen: number; // food behind the food screen (points)
  foodCard: Card | null; // face-down on the Watering Hole this round
  done: boolean; // finished playing cards this round
  acted: boolean; // used Intelligence this feeding turn (so passing isn't idle)
}

// climate and results are pauses: the game waits until every player continues.
export type Phase = "food" | "play" | "climate" | "feed" | "results" | "over";

export type LogKind = "" | "plant" | "meat" | "warn" | "head" | "pass";

export interface LogEntry {
  text: string; // may name players as {playerId}; the view swaps in their names
  kind: LogKind;
}

export interface ScoreRow {
  id: string;
  food: number;
  pop: number;
  traits: number;
  total: number;
  rank: number;
}

// Everything stored in GameDoc.state for an Evolution game.
export interface AopState {
  order: string[]; // player ids in seat order (clockwise)
  players: Record<string, PlayerState>;
  deck: Card[]; // the end of the array is the top
  discard: Card[];
  wh: number; // plant food on the Watering Hole
  first: number; // index in `order` of the first player this round
  turn: number; // index in `order` of whose turn it is (play and feed phases)
  passStreak: number; // consecutive idle passes during feeding; feeding ends at order.length
  round: number;
  phase: Phase;
  finalRound: boolean;
  endNext: boolean; // the deck ran out after an extinction: next round is the last
  maxTraits: number; // 4, or 3 with two players
  quick: boolean; // everyone plays cards at once
  revealed: { by: string; t: TraitKey }[]; // this round's food cards, once revealed
  log: LogEntry[];
  uid: number; // next id for cards, events and species
  // Climate
  climate: number; // the marker's zone, an index into ZONES (0 Ice Age, 4 Temperate, 8 Scorching)
  bigBoard: boolean; // the 4-6 player side of the Climate Board
  events: { card: EventCard; fresh: boolean }[]; // one hot and one cold event; fresh ones can't trigger this round
  eventDecks: { hot: EventCard[]; cold: EventCard[] }; // the end of each array is the top
  eventDiscard: EventCard[];
  thaw: number; // extra suns for the next climate check (Glacial Thaw)
  meteor: boolean; // no more plant food is added this game
  pendingFood: number; // plant food held back by a Wildfire, added after feeding
  volcano: number | null; // zone the marker moves to after this round's feeding
  env: EnvReport | null;
  // Pacing
  ready: string[]; // players who have continued past the climate or results step
  fallen: Fallen[]; // species that died this round
  recap: Recap | null;
  bankStart: Record<string, number>; // each food screen at the start of the round
  result: ScoreRow[] | null;
}

export type AopAction =
  | { type: "start"; quick?: boolean }
  | { type: "food"; card: number }
  | { type: "trait"; card: number; species: number }
  | { type: "newSpecies"; card: number; side: "L" | "R" }
  | { type: "grow"; card: number; species: number; what: "pop" | "body" }
  | { type: "drop"; species: number; trait: number }
  | { type: "donePlaying" }
  | { type: "eat"; species: number }
  | { type: "intel"; species: number; card: number }
  | {
      type: "attack";
      species: number;
      prey: number;
      cards: number[];
      ignoreHorns?: boolean;
    }
  | { type: "pass" }
  | { type: "continue" };

// One way a player could feed on their feeding turn.
export type FeedOption =
  | { k: "plant"; si: number; forced: boolean }
  | { k: "intel"; si: number; forced: false }
  | {
      k: "attack";
      si: number; // the hunter, as an index into your species
      owner: string; // the prey's owner
      ti: number; // the prey, as an index into the owner's species
      need: TraitKey[]; // defensive traits Intelligence must ignore (one card each)
      mud: boolean; // the prey has Mud Wallowing: one more card must be discarded
      horns: boolean;
      intel: boolean; // the hunter has Intelligence
      forced: boolean;
    };
