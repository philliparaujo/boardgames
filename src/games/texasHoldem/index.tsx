import { GameDefinition } from "../types";
import { HoldemView } from "./HoldemView";
import { MAX_PLAYERS, MIN_PLAYERS, parseAction, reduce } from "./rules";
import { HoldemAction, HoldemState } from "./types";

const texasHoldem: GameDefinition<HoldemState, HoldemAction> = {
  type: "texasHoldem",
  title: "Texas Hold'em",
  summary: "No-limit poker: play until one player has every chip.",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  parseAction,
  reduce,
  needsPlayer: (s, id) => s.current === id && s.street !== "done",
  Component: HoldemView as GameDefinition<HoldemState, HoldemAction>["Component"],
};

export default texasHoldem;
