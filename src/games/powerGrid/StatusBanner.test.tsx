import { renderToStaticMarkup } from "react-dom/server";
import { StatusBanner } from "./StatusBanner";
import { fixtureState } from "./testState";

const nameOf = (p: string) => p.toUpperCase();
const colorOf = () => "#000";

describe("StatusBanner", () => {
  it("shows the green your-turn banner with children", () => {
    const html = renderToStaticMarkup(
      <StatusBanner
        state={fixtureState()}
        me="a"
        playing
        nameOf={nameOf}
        colorOf={colorOf}
      >
        <button>Pass</button>
      </StatusBanner>,
    );
    expect(html).toContain('class="pgs-banner pgs-banner-go"');
    expect(html).toContain("Your turn: pick a plant to auction");
    expect(html).toContain("Bureaucracy");
    expect(html).toContain("Pass");
  });
  it("is muted when waiting and flags the final round", () => {
    const html = renderToStaticMarkup(
      <StatusBanner
        state={fixtureState({ finalRound: true })}
        me="b"
        playing
        nameOf={nameOf}
        colorOf={colorOf}
      />,
    );
    expect(html).not.toContain('class="pgs-banner pgs-banner-go"');
    expect(html).toContain("Waiting for A");
    expect(html).toContain("Final round");
  });
});
