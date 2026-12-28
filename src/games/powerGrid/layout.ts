import { CityData, EdgeData } from "./map/map";

// Room around each city for its name, its houses and the connection costs beside it.
const NEAR_X = 132;
const NEAR_Y = 106;
const MAX_STRETCH = 1.5;
const ROUNDS = 240;

// Where the cities in play are drawn: roughly where they are in Germany, but widened or
// heightened towards the shape of the space there is (`aspect` = width / height), then nudged
// apart so that names and numbers don't pile up. Display only; costs don't depend on it.
export function spreadCities(cities: CityData[], edges: EdgeData[], aspect: number): CityData[] {
  const xs = cities.map((c) => c.x);
  const ys = cities.map((c) => c.y);
  const shape = (Math.max(...xs) - Math.min(...xs) + 120) / (Math.max(...ys) - Math.min(...ys) + 90);
  const sx = Math.min(MAX_STRETCH, Math.max(1, aspect / shape));
  const sy = Math.min(MAX_STRETCH, Math.max(1, shape / aspect));
  const home = cities.map((c) => ({ x: c.x * sx, y: c.y * sy }));
  const at = home.map((p) => ({ ...p }));
  const index: Record<string, number> = {};
  cities.forEach((c, i) => {
    index[c.id] = i;
  });
  const roads = edges.map((e) => [index[e.from], index[e.to]]);

  for (let round = 0; round < ROUNDS; round++) {
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) {
        const dx = at[j].x - at[i].x || 0.1;
        const dy = at[j].y - at[i].y || 0.1;
        const d = Math.hypot(dx / NEAR_X, dy / NEAR_Y);
        if (d >= 1) continue;
        const push = ((1 / d - 1) / 2) * 0.5;
        at[i].x -= dx * push;
        at[i].y -= dy * push;
        at[j].x += dx * push;
        at[j].y += dy * push;
      }
    }
    // A road shouldn't run through a city it doesn't reach.
    for (const [a, b] of roads) {
      const [p, q] = [at[a], at[b]];
      const [ex, ey] = [q.x - p.x, q.y - p.y];
      const len2 = ex * ex + ey * ey || 1;
      for (let i = 0; i < at.length; i++) {
        if (i === a || i === b) continue;
        const t = ((at[i].x - p.x) * ex + (at[i].y - p.y) * ey) / len2;
        if (t <= 0.05 || t >= 0.95) continue;
        const ox = at[i].x - (p.x + ex * t);
        const oy = at[i].y - (p.y + ey * t);
        const off = Math.hypot(ox, oy) || 0.1;
        if (off >= 48) continue;
        const push = ((48 - off) / off) * 0.3;
        at[i].x += ox * push;
        at[i].y += oy * push;
      }
    }
    // Drift back towards the real place, less and less, so the map stays recognisable.
    const pull = 0.03 * (1 - round / ROUNDS);
    at.forEach((p, i) => {
      p.x += (home[i].x - p.x) * pull;
      p.y += (home[i].y - p.y) * pull;
    });
  }
  return cities.map((c, i) => ({ ...c, x: Math.round(at[i].x), y: Math.round(at[i].y) }));
}
