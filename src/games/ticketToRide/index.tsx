import { GameDefinition } from "../types";
import { parseAction, reduce } from "./rules";
import { TTRState } from "./types";
import { TicketToRideView } from "./TicketToRideView";

const ticketToRide: GameDefinition = {
  type: "ticketToRide",
  title: "Ticket to Ride (Europe)",
  summary: "Collect train cards, claim routes across Europe and connect your secret tickets.",
  minPlayers: 2,
  maxPlayers: 5,
  parseAction,
  reduce,
  needsPlayer: (state, id) => {
    const s = state as TTRState;
    return !!s.offers[id] || (s.phase === "playing" && s.order[s.current] === id);
  },
  Component: TicketToRideView,
};

export default ticketToRide;
