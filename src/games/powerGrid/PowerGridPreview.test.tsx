// Layout preview tool. Skipped unless PG_PREVIEW_DIR is set, so normal test runs ignore it.
//
// It plays real games through the engine into several situations, renders the real page
// component inside the app's real page shell and stylesheet, and writes one HTML file per
// scenario. Open the HTML in a browser, or screenshot it with headless Chrome:
//
//   PG_PREVIEW_DIR=<dir> CI=true npx react-scripts test --watchAll=false src/games/powerGrid/PowerGridPreview
//   "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --disable-gpu --hide-scrollbars \
//     --window-size=1920,920 --screenshot=<dir>\out.png file:///<dir>/auction.html
//
// The markup is static (no hover, no effects), so it shows layout and styling, not interaction.

import * as fs from "fs";
import * as path from "path";
import { renderToStaticMarkup } from "react-dom/server";
import { GameDoc, GameRecord } from "../../types";
import { CITIES } from "./map/map";
import { PowerGridView } from "./PowerGridView";
import { reduce } from "./rules";
import { PowerGridState } from "./types";

const DIR = process.env.PG_PREVIEW_DIR;
const maybe = DIR ? describe : describe.skip;

function st(g: GameDoc): PowerGridState {
  return g.state as PowerGridState;
}

function withState(g: GameDoc, patch: Partial<PowerGridState>): GameDoc {
  return { ...g, state: { ...st(g), ...patch } };
}

const NAMES = ["Philip", "Sheng", "Maya", "Omar", "Lena", "Ravi"];

function newGame(n: number): GameDoc {
  const players = NAMES.slice(0, n).map((name, i) => ({
    id: `p${i + 1}`,
    name,
  }));
  const waiting: GameDoc = {
    gameType: "powerGrid",
    maxPlayers: 6,
    createdAt: 0,
    createdBy: "p1",
    status: "waiting",
    players,
  };
  return reduce(waiting, { type: "start" }, "p1");
}

// Everyone buys the cheapest plant they can afford in round 1, so each player owns one.
function playRound1Auction(g: GameDoc): GameDoc {
  for (let guard = 0; guard < 200 && st(g).phase === "auction"; guard++) {
    const s = st(g);
    if (s.auction) {
      g = reduce(g, { type: "fold" }, s.auction.active[s.auction.turn]);
    } else {
      const row = s.market.slice(0, 4);
      const pid = s.current!;
      const plant = row.find(
        (n) => s.money[pid] >= (s.discount === n ? 1 : n),
      )!;
      g = reduce(g, { type: "nominate", plant }, pid);
    }
  }
  return g;
}

function toBuild(g: GameDoc): GameDoc {
  while (st(g).phase === "resources")
    g = reduce(g, { type: "doneResources" }, st(g).current!);
  return g;
}

// Gives each player a few connected cities, so the map and players panel look like mid-game.
function addHouses(g: GameDoc, perPlayer: number): GameDoc {
  const s = st(g);
  const houses: Record<string, string[]> = {};
  s.order.forEach((pid, pi) => {
    for (let k = 0; k < perPlayer; k++) {
      // Spread players over different parts of the map, a row apart.
      const pool = CITIES.filter((c) => s.regions.includes(c.region));
      const idx = (pi * 5 + k * 3 + 1) % pool.length;
      const id = pool[idx].id;
      houses[id] = [...(houses[id] ?? []), pid];
    }
  });
  return withState(g, { houses, round: 3 });
}

type Scenario = {
  name: string;
  players: number;
  build: () => { game: GameDoc; viewer: string };
};

const SCENARIOS: Scenario[] = [
  {
    name: "auction",
    players: 2,
    build: () => {
      const g = addHouses(newGame(2), 3);
      return { game: withState(g, { round: 3 }), viewer: st(g).current! };
    },
  },
  {
    name: "bidding",
    players: 3,
    build: () => {
      let g = withState(addHouses(newGame(3), 2), { round: 3 });
      const s = st(g);
      const nominator = s.current!;
      g = reduce(g, { type: "nominate", plant: s.market[1] }, nominator);
      return { game: g, viewer: st(g).auction!.active[st(g).auction!.turn] };
    },
  },
  {
    name: "resources",
    players: 2,
    build: () => {
      let g = playRound1Auction(newGame(2));
      return { game: g, viewer: st(g).current! };
    },
  },
  {
    name: "build",
    players: 4,
    build: () => {
      let g = toBuild(playRound1Auction(newGame(4)));
      g = addHouses(g, 3);
      return { game: g, viewer: st(g).current! };
    },
  },
  {
    name: "bureaucracy",
    players: 3,
    build: () => {
      let g = toBuild(playRound1Auction(newGame(3)));
      g = addHouses(g, 3);
      while (st(g).phase === "build")
        g = reduce(g, { type: "doneBuild" }, st(g).current!);
      return { game: g, viewer: st(g).current! };
    },
  },
  {
    name: "six-players",
    players: 6,
    build: () => {
      let g = toBuild(playRound1Auction(newGame(6)));
      g = addHouses(g, 4);
      return { game: g, viewer: st(g).current! };
    },
  },
];

function page(css: string, body: string, title: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" /><title>${title}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;800&family=Source+Sans+3:wght@400;600;700&display=swap" />
<style>${css}</style></head><body><div id="root">${body}</div></body></html>`;
}

maybe("layout preview", () => {
  const css = fs.readFileSync(
    path.join(__dirname, "..", "..", "index.css"),
    "utf8",
  );

  for (const sc of SCENARIOS) {
    it(`writes ${sc.name}.html`, () => {
      const { game, viewer } = sc.build();
      const record: GameRecord = { ...game, id: "preview" } as GameRecord;
      const player = record.players.find((p) => p.id === viewer)!;
      const view = renderToStaticMarkup(
        <PowerGridView
          game={record}
          playerId={viewer}
          onAction={async () => {}}
        />,
      );
      // Same shell as src/screens/Game.tsx: page, header, then the game body.
      const shell =
        `<main class="game-page"><header class="game-header"><a href="#">← Lobby</a><h2>Power Grid (Germany)</h2>` +
        `<span class="game-header-meta">${record.players.length}/${record.maxPlayers} players · In progress · You're in this game · You: ${player.name}</span></header>` +
        `<div class="game-body">${view}</div></main>`;
      fs.mkdirSync(DIR!, { recursive: true });
      fs.writeFileSync(
        path.join(DIR!, `${sc.name}.html`),
        page(css, shell, sc.name),
      );
    });
  }
});
