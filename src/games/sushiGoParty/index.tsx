import { GameDefinition } from "../types";
import { SushiGoView } from "./SushiGoView";
import { MAX_PLAYERS, MIN_PLAYERS, parseAction, reduce } from "./rules";
import { SgpAction, SgpState } from "./types";

const sushiGoParty: GameDefinition<SgpState, SgpAction> = {
  type: "sushiGoParty",
  title: "Sushi Go Party!",
  summary: "Pick and pass: choose a card, pass the rest, and build the best sushi meal over three rounds.",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  parseAction,
  reduce,
  Component: SushiGoView as GameDefinition<SgpState, SgpAction>["Component"],
};

export default sushiGoParty;
