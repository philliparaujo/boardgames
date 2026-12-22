import { renderToStaticMarkup } from "react-dom/server";
import { GameRecord } from "../../types";
import { AuctionPanel } from "./AuctionPanel";
import { BuyResourcesPanel } from "./BuyResourcesPanel";
import { emptyStock } from "./plants";
import { reduce } from "./rules";
import { PowerGridAction, PowerGridState } from "./types";

const players = [
  { id: "alice", name: "Alice" },
  { id: "bob", name: "Bob" },
];

function begin(): GameRecord {
  const g = {
    id: "g1",
    gameType: "powerGrid",
    maxPlayers: 4,
    createdAt: 0,
    createdBy: "alice",
    status: "waiting",
    players,
  } as GameRecord;
  return reduce(g, { type: "start" }, "alice") as GameRecord;
}

const st = (g: GameRecord) => g.state as PowerGridState;
const noop = (_a: PowerGridAction) => {};
const nameOf = (id: string) => (id === "alice" ? "Alice" : "Bob");
const colorOf = () => "#2563eb";

function auction(s: PowerGridState, me: string): string {
  return renderToStaticMarkup(
    <AuctionPanel
      state={s}
      me={me}
      colorOf={colorOf}
      nameOf={nameOf}
      busy={false}
      send={noop}
    />,
  );
}

describe("AuctionPanel", () => {
  it("tells the nominator to click a blue card, with no Auction buttons, and blocks pass in round 1", () => {
    const s = st(begin());
    const html = auction(s, s.current!);
    expect(html).toContain("blue plant card");
    expect(html).not.toContain(">Auction<");
    expect(html).toContain("Round 1");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Pass<\/button>/);
  });

  it("tells other players to wait", () => {
    const s = st(begin());
    const other = s.order.find((p) => p !== s.current)!;
    expect(auction(s, other)).toContain("to pick a plant");
  });

  it("shows bidding controls on the bidder's turn", () => {
    const g = begin();
    const s0 = st(g);
    const g2 = reduce(
      g,
      { type: "nominate", plant: s0.market[0] },
      s0.current!,
    ) as GameRecord;
    const s = st(g2);
    const bidder = s.auction!.active[s.auction!.turn];
    const html = auction(s, bidder);
    expect(html).toContain("High bid");
    expect(html).toContain("Drop out");
    expect(html).toContain(`Bid ${s.auction!.price + 1}`);
    expect(auction(s, s.auction!.leader)).toContain("Waiting for");
  });

  it("renders the scrap prompt in any phase and nothing otherwise", () => {
    const s = st(begin());
    const plants = [3, 4, 5, 6].map((n) => ({
      number: n,
      stored: emptyStock(),
    }));
    const scrapping: PowerGridState = {
      ...s,
      phase: "resources",
      plants: { ...s.plants, alice: plants },
      pendingScrap: "alice",
      justBought: 6,
    };
    const html = auction(scrapping, "alice");
    expect(html).toContain("tap one to scrap");
    expect(html).not.toContain("Scrap plant 6");
    expect(auction(scrapping, "bob")).toContain("Waiting for Alice");
    expect(auction({ ...s, phase: "build" }, "alice")).toBe("");
  });
});

describe("BuyResourcesPanel", () => {
  function resourcesState(): PowerGridState {
    const s = st(begin());
    return {
      ...s,
      round: 2,
      phase: "resources",
      current: "alice",
      done: [],
      plants: {
        ...s.plants,
        alice: [
          { number: 5, stored: { ...emptyStock(), coal: 1 } },
          { number: 13, stored: emptyStock() },
        ],
      },
    };
  }
  const render = (s: PowerGridState, me: string) =>
    renderToStaticMarkup(
      <BuyResourcesPanel state={s} me={me} busy={false} send={noop} />,
    );

  it("shows plants, slots, warnings and a plain Done for the current player", () => {
    const html = render(resourcesState(), "alice");
    expect(html).toContain("Buy resources");
    expect(html).toContain("Plant 5: 1/2");
    expect(html).toContain(">Done</button>");
    expect(html).not.toContain("Done buying");
  });

  it("shows a short note instead of the buy UI when nothing can be bought", () => {
    const s = resourcesState();
    const broke = { ...s, money: { ...s.money, alice: 0 } };
    const html = render(broke, "alice");
    expect(html).toContain("Nothing to buy");
    expect(html).not.toContain(">Done<");
  });

  it("renders nothing for other players or other phases", () => {
    expect(render(resourcesState(), "bob")).toBe("");
    expect(render({ ...resourcesState(), phase: "build" }, "alice")).toBe("");
  });
});
