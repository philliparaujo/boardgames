import { renderToStaticMarkup } from "react-dom/server";
import { GameRecord } from "../../types";
import { reduce } from "./rules";
import { TicketToRideView } from "./TicketToRideView";
import { TTRState } from "./types";

const waiting = {
  id: "g",
  gameType: "ticketToRide",
  status: "waiting",
  createdBy: "a",
  maxPlayers: 5,
  playerIds: ["a", "b"],
  players: [
    { id: "a", name: "Ann" },
    { id: "b", name: "Ben" },
  ],
} as unknown as GameRecord;

const act = (g: GameRecord, action: unknown, by: string) => reduce(g as never, action, by) as unknown as GameRecord;
const st = (g: GameRecord) => g.state as TTRState;
const html = (g: GameRecord, me = "a") =>
  renderToStaticMarkup(<TicketToRideView game={g} playerId={me} onAction={async () => {}} />);

const setup = act(waiting, { type: "start" }, "a");
const playing = ["a", "b"].reduce(
  (g, p) => act(g, { type: "keepTickets", ids: st(g).offers[p].ids.slice(0, 2) }, p),
  setup,
);
const first = st(playing).order[st(playing).current];
const other = first === "a" ? "b" : "a";

test("shows the waiting room, then the ticket choice", () => {
  expect(html(waiting)).toContain("Start game");
  expect(html(setup)).toContain("Which tickets will you keep?");
});

test("tells you when it's your turn and whose turn it is otherwise", () => {
  expect(html(playing, first)).toContain("Your turn");
  expect(html(playing, other)).toContain("&#x27;s turn");
});

test("choosing drawn tickets isn't shown as someone else's turn", () => {
  const drew = act(playing, { type: "drawTickets" }, first);
  const page = html(drew, first);
  expect(page).toContain("Choose your tickets");
  expect(page).not.toContain("&#x27;s turn");
});

test("the final screen names the winner and lists everyone's tickets", () => {
  const score = {
    routePoints: 40,
    ticketPoints: 10,
    ticketsCompleted: 1,
    ticketsFailed: 1,
    stationsBuilt: 0,
    stationPoints: 12,
    borrowedRoutes: [],
    longestRoute: 12,
    longestBonus: true,
    total: 72,
    winner: true,
  };
  const over = {
    ...playing,
    status: "finished",
    state: {
      ...st(playing),
      phase: "finished",
      results: { a: score, b: { ...score, total: 50, longestBonus: false, winner: false } },
    },
  } as GameRecord;
  const page = html(over, "b");
  expect(page).toContain("Ann wins!");
  expect(page).toContain("Ben&#x27;s tickets");
});
