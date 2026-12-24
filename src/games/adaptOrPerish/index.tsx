import { GameDefinition } from "../types";
import { AdaptOrPerishView } from "./AdaptOrPerishView";
import { MAX_PLAYERS, MIN_PLAYERS, parseAction, reduce } from "./rules";
import { AopAction, AopState } from "./types";

const adaptOrPerish: GameDefinition<AopState, AopAction> = {
  type: "adaptOrPerish",
  title: "Adapt or Perish",
  summary: "Evolve species, feed them at the Watering Hole and survive the carnivores.",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  parseAction,
  reduce,
  Component: AdaptOrPerishView as GameDefinition<AopState, AopAction>["Component"],
};

export default adaptOrPerish;
