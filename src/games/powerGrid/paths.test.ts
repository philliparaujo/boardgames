import { CITIES, EDGES } from "./map/map";
import { distancesFrom } from "./rules";
import { cheapestPath, edgeCost, edgeKey } from "./paths";

describe("cheapestPath", () => {
  it("costs 0 for a target that is already a source", () => {
    expect(cheapestPath(["ham"], "ham")).toEqual({ path: ["ham"], cost: 0 });
  });

  it("returns an empty unreachable result without sources", () => {
    expect(cheapestPath([], "ham")).toEqual({ path: [], cost: Infinity });
  });

  it("matches distancesFrom for every city, single and multiple sources", () => {
    for (const sources of [["ham"], ["mag", "muc"], ["ffm", "ham", "pas"]]) {
      const dist = distancesFrom(sources);
      for (const c of CITIES) {
        const r = cheapestPath(sources, c.id);
        expect(r.cost).toBe(dist[c.id]);
      }
    }
  });

  it("returns a contiguous path whose edge costs sum to the total", () => {
    const sources = ["ham", "pas"];
    for (const c of CITIES) {
      const { path, cost } = cheapestPath(sources, c.id);
      expect(sources).toContain(path[0]);
      expect(path[path.length - 1]).toBe(c.id);
      let sum = 0;
      for (let i = 1; i < path.length; i++) {
        const w = edgeCost(path[i - 1], path[i]);
        expect(w).toBeDefined();
        sum += w!;
      }
      expect(sum).toBe(cost);
    }
  });

  it("edgeKey is direction independent and edgeCost matches EDGES", () => {
    const e = EDGES[0];
    expect(edgeKey(e.from, e.to)).toBe(edgeKey(e.to, e.from));
    expect(edgeCost(e.to, e.from)).toBe(e.cost);
    expect(edgeCost("ham", "pas")).toBeUndefined();
  });
});
