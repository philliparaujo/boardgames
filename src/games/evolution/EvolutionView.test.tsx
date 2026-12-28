import { existsSync } from "fs";
import { renderToStaticMarkup } from "react-dom/server";
import { GameDoc, GameRecord } from "../../types";
import { TRAIT_ART } from "./art";
import { EvolutionView, TraitCard } from "./EvolutionView";
import { reduce, TRAIT_KEYS, TRAITS } from "./rules";
import { aopSounds } from "./sounds";
import { AopState } from "./types";

const waiting: GameDoc<AopState> = {
  gameType: "evolution",
  maxPlayers: 6,
  createdAt: 0,
  createdBy: "alice",
  status: "waiting",
  players: [
    { id: "alice", name: "Alice" },
    { id: "bob", name: "Bob" },
    { id: "carol", name: "Carol" },
  ],
};

function render(game: GameDoc<AopState>, playerId: string): string {
  const record: GameRecord = { ...game, id: "g1" };
  return renderToStaticMarkup(
    <EvolutionView
      game={record}
      playerId={playerId}
      onAction={async () => {}}
    />,
  );
}

// Everyone places a food card, so the game is in the Play Cards phase.
function toPlay(g: GameDoc<AopState>): GameDoc<AopState> {
  for (const id of g.state!.order) {
    if (!g.state!.players[id].foodCard)
      g = reduce(
        g,
        { type: "food", card: g.state!.players[id].hand[0].id },
        id,
      );
  }
  return g;
}

describe("EvolutionView", () => {
  const started = reduce(waiting, { type: "start" }, "alice");

  it("only lets the host start", () => {
    expect(render(waiting, "alice")).toContain("Start game");
    expect(render(waiting, "bob")).not.toContain("Start game");
    expect(render(waiting, "bob")).toContain("Waiting for the host");
  });

  it("asks everyone for a food card and shows only your own hand", () => {
    const html = render(started, "alice");
    expect(html).toContain("Choose a food card");
    expect(html).toContain("Your hand · 5 cards");
    expect(html).toContain("Climate: Temperate");
    expect(html).toContain("Bob");
    expect(html).toContain("hidden until the end");
  });

  it("hides face-down traits from other players but not from their owner", () => {
    let g = toPlay(started);
    const s = g.state!;
    const first = s.order[s.first];
    const other = s.order.find((id) => id !== first)!;
    // Give the first player a card no one else holds, so its name can only come from the trait.
    s.players[first].hand.push({ id: 5000, t: "symbiosis" });
    for (const id of s.order)
      if (id !== first)
        s.players[id].hand = s.players[id].hand.filter(
          (c) => c.t !== "symbiosis",
        );
    g = reduce(
      g,
      { type: "trait", card: 5000, species: s.players[first].species[0].id },
      first,
    );
    expect(render(g, first)).toContain("Symbiosis");
    expect(render(g, first)).toContain("Your turn: play cards");
    const theirs = render(g, other).split("aop-side")[0]; // the board, not the rules panel
    expect(theirs).toContain("Face-down trait");
    // The trait chip carries its description as a tooltip; other players must not get it.
    expect(theirs).not.toContain(`title="${TRAITS.symbiosis.d}`);
  });

  it("shows the round results and extinct species, and asks you to continue", () => {
    const g = JSON.parse(JSON.stringify(started)) as GameDoc<AopState>;
    const st = g.state!;
    st.phase = "results";
    st.fallen = [
      {
        owner: "bob",
        name: "Gruzib",
        body: 2,
        traits: ["horns"],
        fate: "hunted by {alice}'s Kali",
      },
    ];
    st.recap = {
      fed: [{ owner: "alice", name: "Kali", ate: 2, lost: 0, pop: 2 }],
      banked: { alice: 2, bob: 0, carol: 0 },
    };
    const html = render(g, "alice");
    expect(html).toContain("Round 1 results");
    expect(html).toContain("Kali ate 2");
    expect(html).toContain("hunted by Alice&#x27;s Kali");
    expect(html).toContain("Extinct");
    expect(html).toContain("+2 food");
    expect(html).toContain("Next round");
    st.ready = ["alice"];
    expect(render(g, "alice")).toContain("Waiting for Bob, Carol to continue");
  });

  it("shows the final scores when the game is over", () => {
    const g = JSON.parse(JSON.stringify(started)) as GameDoc<AopState>;
    g.status = "finished";
    g.state!.phase = "over";
    g.state!.result = [
      { id: "bob", food: 10, pop: 3, traits: 2, total: 15, rank: 1 },
      { id: "alice", food: 8, pop: 2, traits: 1, total: 11, rank: 2 },
      { id: "carol", food: 1, pop: 1, traits: 0, total: 2, rank: 3 },
    ];
    const html = render(g, "alice");
    expect(html).toContain("Bob wins!");
    expect(html).toContain("Final results");
    expect(html).not.toContain("hidden until the end");
  });

  it("plays a sound when it becomes your turn", () => {
    const first = started.state!.order[started.state!.first];
    // The first player places a food card and waits; when everyone has, it's their turn to play.
    const placed = reduce(
      started,
      { type: "food", card: started.state!.players[first].hand[0].id },
      first,
    );
    const g = toPlay(placed);
    expect(aopSounds(placed.state!, g.state!, first)).toContain("yourTurn");
    expect(aopSounds(null, g.state!, first)).toEqual([]);
  });

  // The art is git-ignored, so only check the files on a copy that has them.
  it("has a picture file for every trait listed in TRAIT_ART", () => {
    const files = Object.entries(TRAIT_ART);
    const present = files.filter(([, file]) =>
      existsSync(`public/evolution/cards/${file}`),
    );
    if (present.length === 0) return;
    expect(files.filter((f) => !present.includes(f)).map(([t]) => t)).toEqual(
      [],
    );
  });

  it("lists pictures only for real traits and shows them on the card", () => {
    expect(
      Object.keys(TRAIT_ART).filter((t) => !TRAIT_KEYS.includes(t as never)),
    ).toEqual([]);
    expect(
      renderToStaticMarkup(<TraitCard card={{ id: 1, t: "ambush" }} />),
    ).toContain("/evolution/cards/ambush.jpg");
    // Traits without a picture file get a drawn scene instead.
    const fur = renderToStaticMarkup(<TraitCard card={{ id: 2, t: "fur" }} />);
    expect(fur).toContain("Heavy Fur");
    expect(fur).not.toContain("<img");
    expect(fur).toContain("aop-card-scene");
  });

  it("shows each trait's weather icons", () => {
    const count = (html: string, label: string) =>
      html.split(`aria-label="${label}"`).length - 1;
    const ambush = renderToStaticMarkup(
      <TraitCard card={{ id: 1, t: "ambush" }} />,
    );
    expect(count(ambush, "Sun")).toBe(3);
    expect(
      count(
        renderToStaticMarkup(<TraitCard card={{ id: 2, t: "fur" }} />),
        "Snowflake",
      ),
    ).toBe(1);
    expect(
      renderToStaticMarkup(<TraitCard card={{ id: 3, t: "horns" }} />),
    ).not.toContain("aop-weather");
  });
});
