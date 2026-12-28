import { GameDefinition } from "../types";
import { EvolutionView } from "./EvolutionView";
import { MAX_PLAYERS, MIN_PLAYERS, parseAction, reduce } from "./rules";
import { needsMe } from "./sounds";
import { AopAction, AopState } from "./types";

const evolution: GameDefinition<AopState, AopAction> = {
  type: "evolution",
  title: "Evolution",
  summary:
    "Evolve species, feed them at the Watering Hole and survive the carnivores.",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  parseAction,
  reduce,
  needsPlayer: (s, id) => needsMe(s, id) || ((s.phase === "climate" || s.phase === "results") && !!s.players[id] && !s.ready.includes(id)),
  Component: EvolutionView as GameDefinition<AopState, AopAction>["Component"],
};

export default evolution;
