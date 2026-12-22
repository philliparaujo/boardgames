import { renderToStaticMarkup } from "react-dom/server";
import { PlayersPanel } from "./PlayersPanel";
import { CITIES } from "./map/map";
import { fixtureState } from "./testState";

describe("PlayersPanel", () => {
  it("renders rows with money, status, extras and plants", () => {
    const html = renderToStaticMarkup(
      <PlayersPanel
        state={fixtureState()}
        me="a"
        nameOf={(p) => p.toUpperCase()}
        colorOf={() => "#2563eb"}
        renderExtra={(p) => <em>extra-{p}</em>}
      />,
    );
    expect(html).toContain("A (you)");
    expect(html).toContain("acting now");
    expect(html).toContain("extra-b");
    expect(html).toContain("pgs-prow-me");
    expect(html).toContain("50");
  });
});

describe("PlayersPanel city power", () => {
  it("shows cities powerable beside owned cities", () => {
    const html = renderToStaticMarkup(
      <PlayersPanel
        state={fixtureState({ houses: { [CITIES[0].id]: ["a"] } })}
        me="a"
        nameOf={(p) => p}
        colorOf={() => "#000"}
        compact
      />,
    );
    expect(html).toContain("powers 1");
    expect(html).toContain("pgs-pow");
  });
});
