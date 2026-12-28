import { GameDefinition } from "../types";
import { EverdellDuoView } from "./EverdellDuoView";
import { parseAction, reduce } from "./rules";
import { DuoAction, DuoState } from "./types";

const everdellDuo: GameDefinition<DuoState, DuoAction> = {
  type: "everdellDuo",
  title: "Everdell Duo (Competitive)",
  summary: "Competitive mode: two players race to build the best woodland city over four seasons.",
  minPlayers: 2,
  maxPlayers: 2,
  parseAction,
  reduce,
  needsPlayer: (s, id) => (s.pending ? s.pending.player : s.current) === id,
  Component: EverdellDuoView as GameDefinition<DuoState, DuoAction>["Component"],
};

export default everdellDuo;
