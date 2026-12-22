import { renderToStaticMarkup } from "react-dom/server";
import { RecentLog } from "./RecentLog";

const log = Array.from({ length: 8 }, (_, i) => ({
  by: i % 2 ? "a" : null,
  text: `line ${i}`,
}));

describe("RecentLog", () => {
  it("shows only the latest lines, newest first", () => {
    const html = renderToStaticMarkup(
      <RecentLog log={log} limit={3} colorOf={() => "#123456"} />,
    );
    expect(html).toContain("line 7");
    expect(html).toContain("line 5");
    expect(html).not.toContain("line 4");
    expect(html.indexOf("line 7")).toBeLessThan(html.indexOf("line 6"));
    expect(html).toContain("Show all");
    expect(html).toContain("#123456");
  });
  it("renders an empty log", () => {
    expect(renderToStaticMarkup(<RecentLog log={[]} />)).toContain(
      "Nothing yet",
    );
  });
});
