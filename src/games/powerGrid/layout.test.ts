import { spreadCities } from "./layout";
import { CITIES, EDGES, RegionId } from "./map/map";

const inPlay = (regions: RegionId[]) => {
  const cities = CITIES.filter((c) => regions.includes(c.region));
  const ids = cities.map((c) => c.id);
  return { cities, edges: EDGES.filter((e) => ids.includes(e.from) && ids.includes(e.to)) };
};

test.each([
  [["T", "R", "Y"], 1.5],
  [["R", "B", "P"], 0.9],
  [["T", "N", "R", "B", "Y", "P"], 1.7],
] as [RegionId[], number][])("cities in %s keep clear of each other", (regions, aspect) => {
  const { cities, edges } = inPlay(regions);
  const placed = spreadCities(cities, edges, aspect);
  expect(placed.map((c) => c.id)).toEqual(cities.map((c) => c.id));
  for (const a of placed)
    for (const b of placed) if (a.id < b.id) expect(Math.hypot((a.x - b.x) / 132, (a.y - b.y) / 106)).toBeGreaterThan(0.8);
});
