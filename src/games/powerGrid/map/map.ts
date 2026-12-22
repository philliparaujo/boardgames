// Power Grid: the Germany map. 42 cities in 6 regions of 7. Cities, regions and connection costs
// are transcribed from the board (power_grid_germany.txt). Positions on the 1440 x 800 board are
// approximate: they follow the geography, spread out where cities would crowd each other.

export type RegionId = "T" | "N" | "R" | "B" | "Y" | "P";

export interface CityData {
  id: string;
  name: string;
  region: RegionId;
  x: number;
  y: number;
}

export interface EdgeData {
  from: string;
  to: string;
  cost: number;
}

export interface RegionData {
  id: RegionId;
  name: string;
  color: string;
  // Darker shade, used for text.
  ink: string;
}

export const BOARD_WIDTH = 1440;
export const BOARD_HEIGHT = 800;

export const REGIONS: RegionData[] = [
  { id: "T", name: "Teal", color: "#2a9d8f", ink: "#1f6f65" },
  { id: "N", name: "Brown", color: "#a0764a", ink: "#7a5733" },
  { id: "R", name: "Red", color: "#c0504d", ink: "#9b3a37" },
  { id: "B", name: "Blue", color: "#3b6fb6", ink: "#2c5590" },
  { id: "Y", name: "Yellow", color: "#d4a82a", ink: "#85690c" },
  { id: "P", name: "Purple", color: "#8e5aa8", ink: "#6d4285" },
];

// City ids are the lowercase three-letter codes from the board.
export const CITIES: CityData[] = [
  { id: "fle", name: "Flensburg", region: "T", x: 570, y: 60 },
  { id: "kie", name: "Kiel", region: "T", x: 660, y: 120 },
  { id: "cux", name: "Cuxhaven", region: "T", x: 470, y: 160 },
  { id: "wil", name: "Wilhelmshaven", region: "T", x: 385, y: 235 },
  { id: "bre", name: "Bremen", region: "T", x: 505, y: 250 },
  { id: "ham", name: "Hamburg", region: "T", x: 640, y: 215 },
  { id: "han", name: "Hannover", region: "T", x: 625, y: 305 },

  { id: "lub", name: "Lübeck", region: "N", x: 765, y: 175 },
  { id: "ros", name: "Rostock", region: "N", x: 960, y: 140 },
  { id: "sch", name: "Schwerin", region: "N", x: 860, y: 215 },
  { id: "tor", name: "Torgelow", region: "N", x: 1215, y: 190 },
  { id: "ber", name: "Berlin", region: "N", x: 1120, y: 290 },
  { id: "mag", name: "Magdeburg", region: "N", x: 860, y: 330 },
  { id: "ffo", name: "Frankfurt/Oder", region: "N", x: 1290, y: 335 },

  { id: "osn", name: "Osnabrück", region: "R", x: 410, y: 315 },
  { id: "mun", name: "Münster", region: "R", x: 310, y: 350 },
  { id: "dui", name: "Duisburg", region: "R", x: 190, y: 405 },
  { id: "ess", name: "Essen", region: "R", x: 300, y: 445 },
  { id: "dor", name: "Dortmund", region: "R", x: 410, y: 395 },
  { id: "dus", name: "Düsseldorf", region: "R", x: 250, y: 520 },
  { id: "kas", name: "Kassel", region: "R", x: 590, y: 395 },

  { id: "aac", name: "Aachen", region: "B", x: 120, y: 560 },
  { id: "kol", name: "Köln", region: "B", x: 360, y: 555 },
  { id: "tri", name: "Trier", region: "B", x: 175, y: 640 },
  { id: "wie", name: "Wiesbaden", region: "B", x: 440, y: 595 },
  { id: "ffm", name: "Frankfurt/Main", region: "B", x: 555, y: 525 },
  { id: "man", name: "Mannheim", region: "B", x: 450, y: 675 },
  { id: "saa", name: "Saarbrücken", region: "B", x: 285, y: 700 },

  { id: "hal", name: "Halle", region: "Y", x: 930, y: 385 },
  { id: "lei", name: "Leipzig", region: "Y", x: 1030, y: 445 },
  { id: "dre", name: "Dresden", region: "Y", x: 1200, y: 480 },
  { id: "erf", name: "Erfurt", region: "Y", x: 800, y: 440 },
  { id: "ful", name: "Fulda", region: "Y", x: 650, y: 470 },
  { id: "wur", name: "Würzburg", region: "Y", x: 720, y: 550 },
  { id: "nur", name: "Nürnberg", region: "Y", x: 850, y: 580 },

  { id: "stu", name: "Stuttgart", region: "P", x: 590, y: 640 },
  { id: "fre", name: "Freiburg", region: "P", x: 400, y: 745 },
  { id: "kon", name: "Konstanz", region: "P", x: 570, y: 755 },
  { id: "aug", name: "Augsburg", region: "P", x: 800, y: 670 },
  { id: "muc", name: "München", region: "P", x: 920, y: 735 },
  { id: "reg", name: "Regensburg", region: "P", x: 1000, y: 610 },
  { id: "pas", name: "Passau", region: "P", x: 1170, y: 660 },
];

const LINKS: [string, string, number][] = [
  ["dui", "ess", 0],
  ["ffm", "wie", 0],
  ["hal", "lei", 0],
  ["ess", "dus", 2],
  ["mun", "dor", 2],
  ["dus", "kol", 4],
  ["ess", "dor", 4],
  ["fle", "kie", 4],
  ["kie", "lub", 4],
  ["ber", "ffo", 6],
  ["erf", "hal", 6],
  ["lub", "ham", 6],
  ["lub", "sch", 6],
  ["man", "stu", 6],
  ["muc", "aug", 6],
  ["mun", "ess", 6],
  ["sch", "ros", 6],
  ["aac", "kol", 7],
  ["osn", "mun", 7],
  ["cux", "bre", 8],
  ["ful", "ffm", 8],
  ["ham", "sch", 8],
  ["kas", "ful", 8],
  ["kie", "ham", 8],
  ["wur", "nur", 8],
  ["dus", "aac", 9],
  ["ber", "mag", 10],
  ["bre", "han", 10],
  ["dor", "kol", 10],
  ["man", "wur", 10],
  ["reg", "muc", 10],
  ["wie", "saa", 10],
  ["bre", "osn", 11],
  ["ful", "wur", 11],
  ["ham", "bre", 11],
  ["ham", "cux", 11],
  ["mag", "hal", 11],
  ["saa", "man", 11],
  ["tri", "saa", 11],
  ["wie", "man", 11],
  ["wil", "bre", 11],
  ["nur", "reg", 12],
  ["reg", "pas", 12],
  ["wur", "stu", 12],
  ["ffm", "wur", 13],
  ["ful", "erf", 13],
  ["kas", "ffm", 13],
  ["lei", "dre", 13],
  ["reg", "aug", 13],
  ["fre", "kon", 14],
  ["muc", "pas", 14],
  ["wil", "osn", 14],
  ["aug", "stu", 15],
  ["han", "kas", 15],
  ["kas", "erf", 15],
  ["mag", "han", 15],
  ["tor", "ber", 15],
  ["ffo", "dre", 16],
  ["han", "osn", 16],
  ["sch", "mag", 16],
  ["stu", "fre", 16],
  ["stu", "kon", 16],
  ["aug", "kon", 17],
  ["ber", "hal", 17],
  ["ham", "han", 17],
  ["saa", "stu", 17],
  ["dor", "kas", 18],
  ["nur", "aug", 18],
  ["sch", "ber", 18],
  ["wie", "tri", 18],
  ["aac", "tri", 19],
  ["erf", "dre", 19],
  ["han", "erf", 19],
  ["ros", "tor", 19],
  ["sch", "han", 19],
  ["sch", "tor", 19],
  ["wur", "aug", 19],
  ["dor", "ffm", 20],
  ["kol", "tri", 20],
  ["osn", "kas", 20],
  ["ffo", "lei", 21],
  ["kol", "wie", 21],
  ["nur", "erf", 21],
];

export const EDGES: EdgeData[] = LINKS.map(([from, to, cost]) => ({
  from,
  to,
  cost,
}));

export function cityName(id: string): string {
  return CITIES.find((c) => c.id === id)?.name ?? id;
}

export function regionOf(id: string): RegionId | undefined {
  return CITIES.find((c) => c.id === id)?.region;
}

// How many regions are in play for a given number of players.
export function regionCount(playerCount: number): number {
  if (playerCount <= 3) return 3;
  if (playerCount === 4) return 4;
  return 5;
}

// Pairs of regions that touch (some road joins a city of one to a city of the other).
function regionLinks(): Record<string, Set<string>> {
  const adj: Record<string, Set<string>> = {};
  for (const r of REGIONS) adj[r.id] = new Set();
  const reg: Record<string, RegionId> = Object.fromEntries(
    CITIES.map((c) => [c.id, c.region]),
  );
  for (const e of EDGES) {
    const a = reg[e.from];
    const b = reg[e.to];
    if (a !== b) {
      adj[a].add(b);
      adj[b].add(a);
    }
  }
  return adj;
}

export function isConnectedSet(regions: string[]): boolean {
  if (regions.length === 0) return false;
  const adj = regionLinks();
  const seen = new Set<string>([regions[0]]);
  const stack = [regions[0]];
  while (stack.length) {
    const r = stack.pop()!;
    for (const n of Array.from(adj[r])) {
      if (regions.includes(n) && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return seen.size === regions.length;
}

// Picks which regions are used: a random set of the right size whose regions all touch each other.
export function pickRegions(
  playerCount: number,
  random: () => number = Math.random,
): RegionId[] {
  const n = regionCount(playerCount);
  const ids = REGIONS.map((r) => r.id);
  const sets: RegionId[][] = [];
  for (let mask = 1; mask < 1 << ids.length; mask++) {
    const set = ids.filter((_, i) => mask & (1 << i));
    if (set.length === n && isConnectedSet(set)) sets.push(set);
  }
  return sets[Math.floor(random() * sets.length)];
}
