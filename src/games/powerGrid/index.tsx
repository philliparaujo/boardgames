import { GameDefinition } from "../types";
import { PowerGridView } from "./PowerGridView";
import { PowerGridState } from "./types";
import { MAX_PLAYERS, MIN_PLAYERS, parseAction, reduce } from "./rules";

const powerGrid: GameDefinition = {
  type: "powerGrid",
  title: "Power Grid (Germany)",
  summary:
    "Build a power network, buy fuel and earn income. A variant on a fictional map.",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  parseAction,
  reduce,
  needsPlayer: (state, id) => {
    const s = state as PowerGridState;
    if (s.pendingScrap) return s.pendingScrap === id;
    if (s.auction) return s.auction.active[s.auction.turn] === id;
    return s.current === id;
  },
  Component: PowerGridView,
};

export default powerGrid;
