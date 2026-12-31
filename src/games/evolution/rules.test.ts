import { GameDoc } from "../../types";
import {
  attackCost,
  attackInfo,
  canNewSpecies,
  canPass,
  feedOptions,
  zoneFood,
  MAX_PLAYERS,
  playing,
  reduce,
  scores,
  TRAITS,
  ZONES,
} from "./rules";
import { AopAction, AopState, EventCard, Species, TraitKey } from "./types";

const IDS = ["ann", "ben", "cat", "dov", "eli", "fay"];

function waiting(n: number): GameDoc<AopState> {
  return {
    gameType: "evolution",
    maxPlayers: MAX_PLAYERS,
    createdAt: 0,
    createdBy: "ann",
    status: "waiting",
    players: IDS.slice(0, n).map((id) => ({ id, name: id.toUpperCase() })),
  };
}

const act = (g: GameDoc<AopState>, a: AopAction, by: string) =>
  reduce(g, a, by);
const started = (n: number, quick = false) =>
  act(waiting(n), { type: "start", quick }, "ann");

const DECK = 171; // 17 Carnivores and 7 of each of the other 22 traits
const inPlay = (n: number) =>
  DECK - ({ 2: 88, 3: 60, 4: 30 } as Record<number, number>)[n]! || DECK;
const countCards = (s: AopState) =>
  s.deck.length +
  s.discard.length +
  s.order.reduce((a, id) => {
    const p = s.players[id];
    return (
      a +
      p.hand.length +
      (p.foodCard ? 1 : 0) +
      p.species.reduce((b, sp) => b + sp.traits.length, 0)
    );
  }, 0);

function check(s: AopState, total: number) {
  expect(countCards(s)).toBe(total);
  expect(s.wh).toBeGreaterThanOrEqual(0);
  expect(s.climate).toBeGreaterThanOrEqual(0);
  expect(s.climate).toBeLessThan(ZONES.length);
  expect(
    s.events.length +
      s.eventDecks.hot.length +
      s.eventDecks.cold.length +
      s.eventDiscard.length,
  ).toBe(30);
  for (const id of s.order) {
    for (const sp of s.players[id].species) {
      expect(sp.pop).toBeGreaterThanOrEqual(1);
      expect(sp.pop).toBeLessThanOrEqual(6);
      expect(sp.body).toBeGreaterThanOrEqual(1);
      expect(sp.body).toBeLessThanOrEqual(6);
      expect(sp.food).toBeLessThanOrEqual(sp.pop);
      expect(sp.fat).toBeLessThanOrEqual(sp.body);
      expect(sp.traits.length).toBeLessThanOrEqual(s.maxTraits);
      expect(new Set(sp.traits.map((t) => t.t)).size).toBe(sp.traits.length);
    }
  }
  // Firestore rejects undefined values and nested arrays.
  expect(JSON.stringify(s)).not.toContain("undefined");
}

const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

// Every player continues past a climate or results pause.
function continueAll(g: GameDoc<AopState>): GameDoc<AopState> {
  for (const id of g.state!.order) g = act(g, { type: "continue" }, id);
  return g;
}

// One random legal move by somebody who may act now.
function randomMove(g: GameDoc<AopState>): GameDoc<AopState> {
  const s = g.state!;
  if (s.phase === "climate" || s.phase === "results") {
    return act(
      g,
      { type: "continue" },
      s.order.find((o) => !s.ready.includes(o))!,
    );
  }
  if (s.phase === "food") {
    const id = s.order.find((o) => !s.players[o].foodCard)!;
    return act(g, { type: "food", card: pick(s.players[id].hand).id }, id);
  }
  if (s.phase === "play") {
    const id = s.order.find((o) => playing(s, o))!;
    const pl = s.players[id];
    const r = Math.random();
    if (!pl.hand.length || r < 0.25) return act(g, { type: "donePlaying" }, id);
    const card = pick(pl.hand);
    const sp = pick(pl.species);
    if (
      r < 0.6 &&
      sp.traits.length < s.maxTraits &&
      !sp.traits.some((t) => t.t === card.t)
    ) {
      return act(g, { type: "trait", card: card.id, species: sp.id }, id);
    }
    if (r < 0.7 && pl.species.length < 4 && canNewSpecies(s))
      return act(
        g,
        { type: "newSpecies", card: card.id, side: pick(["L", "R"] as const) },
        id,
      );
    if (r < 0.75 && sp.traits.length)
      return act(g, { type: "drop", species: sp.id, trait: 0 }, id);
    const what = Math.random() < 0.5 ? "pop" : "body";
    if (sp[what] < 6)
      return act(g, { type: "grow", card: card.id, species: sp.id, what }, id);
    return act(g, { type: "donePlaying" }, id);
  }
  const id = s.order[s.turn];
  const pl = s.players[id];
  const opts = feedOptions(s, id);
  if (canPass(s, id) && Math.random() < 0.3)
    return act(g, { type: "pass" }, id);
  const o = pick(opts);
  const sp = pl.species[o.si];
  if (o.k === "plant") return act(g, { type: "eat", species: sp.id }, id);
  if (o.k === "intel")
    return act(g, { type: "intel", species: sp.id, card: pl.hand[0].id }, id);
  const prey = s.players[o.owner].species[o.ti];
  return act(
    g,
    {
      type: "attack",
      species: sp.id,
      prey: prey.id,
      cards: pl.hand.slice(0, attackCost(o)).map((c) => c.id),
    },
    id,
  );
}

// A state with hand-built species for one player each, in the feeding phase.
function feeding(
  boards: Record<string, Partial<Species>[]>,
  wh = 5,
): GameDoc<AopState> {
  const g = started(Object.keys(boards).length);
  const s = g.state!;
  const ids = { next: 1000 };
  for (const id of s.order) {
    s.players[id].species = boards[id].map((b) => ({
      id: ids.next++,
      name: `S${ids.next}`,
      pop: 1,
      body: 1,
      food: 0,
      fat: 0,
      ...b,
      traits: (b.traits ?? []).map((t) => ({
        ...t,
        id: ids.next++,
        hidden: false,
      })),
    }));
  }
  s.phase = "feed";
  s.wh = wh;
  s.turn = 0;
  s.first = 0;
  s.passStreak = 0;
  return g;
}
const tr = (...keys: TraitKey[]) =>
  keys.map((t) => ({ id: 0, t, hidden: false }));

// A two-player game at the end of Play Cards with the given species, climate, events and
// food cards. Returns the state right after the environment is modified.
function modify(
  boards: Record<string, Partial<Species>[]>,
  opts: {
    climate: number;
    food: TraitKey[];
    events?: Omit<EventCard, "id">[];
    wh?: number;
  },
): GameDoc<AopState> {
  const g = feeding(boards, opts.wh ?? 0);
  const s = g.state!;
  s.phase = "play";
  s.quick = true;
  s.climate = opts.climate;
  s.eventDecks.hot.push(
    ...s.events.filter((e) => e.card.deck === "hot").map((e) => e.card),
  );
  s.eventDecks.cold.push(
    ...s.events.filter((e) => e.card.deck === "cold").map((e) => e.card),
  );
  s.events = (opts.events ?? []).map((e, i) => {
    const card = { ...e, id: 5000 + i };
    // Keep 30 event cards in the game: swap this one for a card of its deck.
    s.eventDecks[e.deck].shift();
    return { card, fresh: false };
  });
  s.order.forEach((id, k) => {
    s.players[id].foodCard = { id: 3000 + k, t: opts.food[k] };
    s.players[id].done = false;
  });
  let h = g;
  for (const id of s.order) h = act(h, { type: "donePlaying" }, id);
  return h;
}
const sp = (g: GameDoc<AopState>, id: string, i = 0) =>
  g.state!.players[id].species[i];

describe("Evolution rules", () => {
  it("only lets the host start, and deals each player a species and 5 cards", () => {
    expect(() => act(waiting(3), { type: "start" }, "ben")).toThrow(
      "Only the host",
    );
    expect(() => act(waiting(1), { type: "start" }, "ann")).toThrow(
      "at least 2",
    );
    const g = started(4);
    expect(g.status).toBe("started");
    const s = g.state!;
    expect(s.phase).toBe("food");
    expect(s.maxTraits).toBe(4);
    expect(countCards(s)).toBe(141);
    expect(s.climate).toBe(4);
    expect(s.events.map((e) => e.card.deck).sort()).toEqual(["cold", "hot"]);
    for (const id of s.order) {
      expect(s.players[id].species).toHaveLength(1);
      expect(s.players[id].hand).toHaveLength(5);
    }
  });

  it("sets cards aside by player count and uses the 2- and 6-player variants", () => {
    const two = started(2).state!;
    expect(two.maxTraits).toBe(3);
    expect(countCards(two)).toBe(83);
    expect(countCards(started(3).state!)).toBe(111);
    expect(countCards(started(5).state!)).toBe(171);
    expect(started(6).state!.quick).toBe(true);
    expect(started(4, true).state!.quick).toBe(true);
  });

  it("starts playing cards once every food card is placed, in turn order", () => {
    let g = started(3);
    const s0 = g.state!;
    for (const id of s0.order) {
      expect(g.state!.phase).toBe("food");
      g = act(g, { type: "food", card: g.state!.players[id].hand[0].id }, id);
    }
    const s = g.state!;
    expect(s.phase).toBe("play");
    const first = s.order[s.first];
    const other = s.order.find((id) => id !== first)!;
    expect(() => act(g, { type: "donePlaying" }, other)).toThrow(
      "not your turn",
    );
    const card = s.players[first].hand[0];
    g = act(
      g,
      { type: "trait", card: card.id, species: s.players[first].species[0].id },
      first,
    );
    expect(g.state!.players[first].species[0].traits[0]).toMatchObject({
      t: card.t,
      hidden: true,
    });
    expect(JSON.stringify(g.state!.log)).not.toContain(
      TRAITS[card.t].n + " face-down",
    );
  });

  it("refuses duplicate traits and too many traits", () => {
    const g = started(2);
    const s = g.state!;
    const id = s.order[0];
    s.phase = "play";
    s.turn = 0;
    const sp = s.players[id].species[0];
    s.players[id].hand = [
      { id: 900, t: "horns" },
      { id: 901, t: "horns" },
      { id: 902, t: "climbing" },
      { id: 903, t: "fat" },
      { id: 904, t: "nocturnal" },
    ];
    let h = act(g, { type: "trait", card: 900, species: sp.id }, id);
    expect(() =>
      act(h, { type: "trait", card: 901, species: sp.id }, id),
    ).toThrow("already has Horns");
    h = act(h, { type: "trait", card: 902, species: sp.id }, id);
    h = act(h, { type: "trait", card: 903, species: sp.id }, id);
    expect(() =>
      act(h, { type: "trait", card: 904, species: sp.id }, id),
    ).toThrow("at most 3 traits");
  });

  it("feeds a Carnivore by attacking a smaller species and makes it attack if it must", () => {
    const g = feeding(
      {
        ann: [{ pop: 2, body: 3, traits: tr("carnivore") }],
        ben: [{ pop: 2, body: 2 }],
      },
      0,
    );
    const s = g.state!;
    expect(canPass(s, "ann")).toBe(false);
    expect(() => act(g, { type: "pass" }, "ann")).toThrow("must feed");
    const h = act(
      g,
      {
        type: "attack",
        species: s.players.ann.species[0].id,
        prey: s.players.ben.species[0].id,
        cards: [],
      },
      "ann",
    );
    // The prey lost 1 Population to the attack, then starved when feeding ended.
    expect(h.state!.log.some((l) => l.text.includes("attacks {ben}'s"))).toBe(
      true,
    );
    expect(h.state!.fallen).toMatchObject([{ owner: "ben", fate: "starved" }]);
    // ann is full and ben has nothing to eat, so feeding ends: ann's meat goes behind her screen.
    expect(h.state!.phase).toBe("results");
    expect(h.state!.players.ann.screen).toBe(2);
    expect(h.state!.recap!.banked).toEqual({ ann: 2, ben: 0 });
    expect(continueAll(h).state!.round).toBe(2);
  });

  it("applies defensive traits, Pack Hunting, Ambush and Horns", () => {
    const g = feeding({
      ann: [{ pop: 3, body: 4, traits: tr("carnivore") }],
      ben: [
        { body: 1, traits: tr("hardshell") },
        { body: 1, traits: tr("warning") },
        { body: 2, traits: tr("horns") },
        { body: 1, traits: tr("climbing") },
      ],
    });
    const s = g.state!;
    const need = (ti: number) => attackInfo(s, "ann", 0, "ben", ti)?.need;
    expect(need(0)).toEqual(["hardshell", "warning"]);
    expect(need(2)).toEqual(["warning"]);
    expect(need(3)).toEqual(["climbing"]);
    s.players.ann.species[0].traits.push(
      { id: 1, t: "pack", hidden: false },
      { id: 2, t: "ambush", hidden: false },
    );
    expect(need(0)).toEqual([]);
    const h = act(
      g,
      {
        type: "attack",
        species: s.players.ann.species[0].id,
        prey: s.players.ben.species[2].id,
        cards: [],
      },
      "ann",
    );
    expect(h.state!.players.ann.species[0].pop).toBe(2); // Horns
    expect(h.state!.players.ann.species[0].food).toBe(2); // meat = prey body size
  });

  it("lets Intelligence pay cards to ignore a defence", () => {
    const g = feeding({
      ann: [{ pop: 2, body: 3, traits: tr("carnivore", "intelligence") }],
      ben: [{ pop: 2, body: 2, traits: tr("climbing") }],
    });
    const s = g.state!;
    s.players.ann.hand = [{ id: 950, t: "fertile" }];
    const opt = feedOptions(s, "ann").find((o) => o.k === "attack")!;
    expect(opt).toMatchObject({ need: ["climbing"], forced: false });
    const a = s.players.ann.species[0].id;
    const b = s.players.ben.species[0].id;
    expect(() =>
      act(g, { type: "attack", species: a, prey: b, cards: [] }, "ann"),
    ).toThrow("needs 1 card");
    const h = act(
      g,
      { type: "attack", species: a, prey: b, cards: [950] },
      "ann",
    );
    expect(h.state!.players.ann.hand).toHaveLength(0);
    expect(h.state!.players.ben.species[0].pop).toBe(1);
  });

  it("chains Cooperation and Foraging from the Watering Hole", () => {
    const g = feeding(
      {
        ann: [
          { pop: 3, traits: tr("cooperation", "foraging") },
          { pop: 3, traits: tr("foraging") },
        ],
        ben: [{ pop: 1 }],
      },
      10,
    );
    const s = g.state!;
    const h = act(
      g,
      { type: "eat", species: s.players.ann.species[0].id },
      "ann",
    );
    const [x, y] = h.state!.players.ann.species;
    expect(x.food).toBe(2);
    expect(y.food).toBe(2);
    expect(h.state!.wh).toBe(6);
  });

  it("skips players who can't eat and ends feeding with starvation and extinction", () => {
    const g = feeding(
      { ann: [{ pop: 2 }], ben: [{ pop: 1, traits: tr("horns") }] },
      1,
    );
    const h = act(
      g,
      { type: "eat", species: g.state!.players.ann.species[0].id },
      "ann",
    );
    // The Watering Hole is empty, so nobody can eat: feeding ends, and after the results round 2 begins.
    expect(h.state!.phase).toBe("results");
    expect(h.state!.fallen).toMatchObject([{ owner: "ben", fate: "starved" }]);
    expect(h.state!.recap!.fed).toMatchObject([
      { owner: "ann", ate: 1, lost: 1, pop: 1 },
    ]);
    const s = continueAll(h).state!;
    expect(s.round).toBe(2);
    expect(s.phase).toBe("food");
    expect(s.players.ann.screen).toBe(1);
    expect(s.players.ann.species[0].pop).toBe(1);
    // ben's species starved: it was replaced, and the Horns card bought a card back.
    expect(
      s.log.some(
        (l) => l.text.includes("{ben}'s") && l.text.includes("goes extinct"),
      ),
    ).toBe(true);
    expect(s.players.ben.species).toHaveLength(1);
    expect(s.players.ben.hand.length).toBe(
      g.state!.players.ben.hand.length + 1 + 5,
    );
  });

  it("warms the climate with more suns, and heat hits large species unless traits protect them", () => {
    const h = modify(
      {
        ann: [
          { pop: 3, body: 4 },
          { pop: 3, body: 4, traits: tr("frills") },
        ],
        ben: [
          { pop: 2, body: 2 },
          { pop: 2, body: 1, traits: tr("fur") },
        ],
      },
      { climate: 6, food: ["carnivore", "horns"] },
    );
    const s = h.state!;
    expect(s.climate).toBe(7);
    expect(s.env).toMatchObject({
      suns: 2,
      snows: 0,
      from: 6,
      to: 7,
      label: "Hot",
      event: null,
      food: 3,
    });
    expect(sp(h, "ann", 0).pop).toBe(1); // Hot: Body Size 3-6 lose 2
    expect(sp(h, "ann", 1).pop).toBe(3); // Cooling Frills: heat -3
    expect(sp(h, "ben", 0).pop).toBe(2); // too small
    expect(sp(h, "ben", 1).pop).toBe(1); // Heavy Fur: +1 heat in the hottest zones
    expect(s.wh).toBe(1 + 5 + 3); // the cards' food, and Hot adds 3
  });

  it("cools the climate with more snowflakes; an Ice Age hits everyone and cuts plant food", () => {
    const h = modify(
      {
        ann: [
          { pop: 5, traits: tr("fur") },
          { pop: 5, body: 6, traits: tr("burrowing", "herding") },
        ],
        ben: [{ pop: 3 }, { pop: 1 }],
      },
      { climate: 1, food: ["hibernation", "longneck"], wh: 20 },
    );
    const s = h.state!;
    expect(s.climate).toBe(0);
    expect(sp(h, "ann", 0).pop).toBe(5);
    expect(sp(h, "ann", 1).pop).toBe(3);
    expect(s.players.ben.species).toHaveLength(0); // both went extinct
    expect(s.env).toMatchObject({ suns: 0, snows: 3 });
    expect(s.wh).toBe(20 - 3 + 9 - 15);
  });

  it("uses the bigger plant food numbers with 4 or more players", () => {
    const big = started(4).state!;
    const small = started(3).state!;
    expect(ZONES.map((_, i) => zoneFood(big, i))).toEqual([
      -30, -16, -8, -4, 0, 4, 12, 6, -20,
    ]);
    expect(ZONES.map((_, i) => zoneFood(small, i))).toEqual([
      -15, -8, -4, -2, 0, 2, 6, 3, -10,
    ]);
  });

  it("triggers an event in the marker's zone and reveals a replacement that waits a round", () => {
    const h = modify(
      // Ben's second species is fed by Long Neck, so Fat Tissue keeps its 2 stored food.
      {
        ann: [{ pop: 2, body: 1 }],
        ben: [
          { pop: 2, body: 3 },
          { pop: 1, body: 2, fat: 2, traits: tr("fat", "longneck") },
        ],
      },
      {
        climate: 6,
        food: ["carnivore", "horns"],
        events: [{ e: "desert", deck: "hot", zone: 7 }],
        wh: 3,
      },
    );
    const s = h.state!;
    expect(s.env!.event).toBe("desert");
    expect(s.wh).toBe(3); // no plant food this round
    expect(sp(h, "ann").body).toBe(1);
    expect(sp(h, "ben").body).toBe(2); // shrank before the heat, so Hot no longer reaches it
    expect(sp(h, "ben").pop).toBe(2);
    // Stored food is trimmed to the new Body Size, and no food was added.
    expect(sp(h, "ben", 1)).toMatchObject({ body: 1, fat: 1 });
    expect(s.log.some((l) => l.text.startsWith("Hot: +"))).toBe(false);
    expect(s.events).toHaveLength(1);
    expect(s.events[0]).toMatchObject({ fresh: true });
    expect(s.events[0].card.deck).toBe("hot");
    expect(s.eventDiscard.map((c) => c.e)).toEqual(["desert"]);
  });

  it("lets a Cold Snap or Heat Wave replace the space's weather and food", () => {
    const snap = {
      e: "coldSnap" as const,
      deck: "cold" as const,
      zone: 3,
      fx: {
        kind: "cold" as const,
        loss: 2,
        sizes: [1, 1] as [number, number],
        food: -5,
      },
    };
    const h = modify(
      { ann: [{ pop: 3, body: 1 }], ben: [{ pop: 3, body: 2 }] },
      { climate: 4, food: ["fur", "horns"], events: [snap] },
    );
    expect(h.state!.climate).toBe(3);
    expect(h.state!.env).toMatchObject({ label: "Cold Snap", food: -5 });
    expect(sp(h, "ann").pop).toBe(1);
    expect(sp(h, "ben").pop).toBe(3);
    expect(h.state!.wh).toBe(6 + 5 - 5);

    const wave = {
      e: "heatWave" as const,
      deck: "cold" as const,
      zone: 0,
      fx: {
        kind: "heat" as const,
        loss: 2,
        sizes: [4, 6] as [number, number],
        food: 10,
      },
    };
    const w = modify(
      { ann: [{ pop: 3, body: 4 }], ben: [{ pop: 3, body: 3 }] },
      { climate: 1, food: ["hibernation", "longneck"], events: [wave] },
    );
    expect(w.state!.climate).toBe(0);
    expect(sp(w, "ann").pop).toBe(1); // heat, not the Ice Age's cold
    expect(sp(w, "ben").pop).toBe(3);
    expect(w.state!.wh).toBe(-3 + 9 + 10);
  });

  it("holds back a Wildfire's plant food and spares Burrowing", () => {
    const h = modify(
      { ann: [{ pop: 3 }], ben: [{ pop: 3, traits: tr("burrowing") }] },
      {
        climate: 6,
        food: ["longneck", "longneck"],
        events: [{ e: "wildfire", deck: "hot", zone: 6 }],
        wh: 3,
      },
    );
    const s = h.state!;
    expect(s.phase).toBe("climate");
    expect(s.wh).toBe(3); // the new food didn't arrive
    expect(sp(h, "ann").pop).toBe(2);
    expect(sp(h, "ben").pop).toBe(3);
    expect(s.pendingFood).toBe(9 + 9 + 6);
  });

  it("adds a Wildfire's held-back food after feeding", () => {
    let g = feeding({ ann: [{ pop: 1 }], ben: [{ pop: 1 }] }, 0);
    g.state!.pendingFood = 5;
    g = act(g, { type: "pass" }, "ann");
    expect(g.state!.phase).toBe("results");
    expect(g.state!.wh).toBe(5);
    expect(g.state!.pendingFood).toBe(0);
  });

  it("adds or removes no plant food after a Meteorite", () => {
    let h = modify(
      { ann: [{ pop: 3 }], ben: [{ pop: 3 }] },
      {
        climate: 4,
        food: ["longneck", "longneck"],
        events: [{ e: "meteor", deck: "cold", zone: 4 }],
        wh: 4,
      },
    );
    expect(h.state!.meteor).toBe(true);
    expect(h.state!.wh).toBe(4);
    // Snowflakes move the marker to Cold, where the Meteorite is: -2 -3 -4 would remove 9.
    h = modify(
      { ann: [{ pop: 3, body: 3 }], ben: [{ pop: 3, body: 3 }] },
      {
        climate: 3,
        food: ["intelligence", "hibernation"],
        events: [{ e: "meteor", deck: "cold", zone: 2 }],
        wh: 12,
      },
    );
    expect(h.state!.meteor).toBe(true);
    expect(h.state!.wh).toBe(12);
  });

  it("moves the marker after feeding for a Volcanic Eruption, and Glacial Thaw adds suns", () => {
    const h = modify(
      { ann: [{ pop: 1 }], ben: [{ pop: 1 }] },
      {
        climate: 7,
        food: ["intelligence", "intelligence"],
        events: [{ e: "volcano", deck: "hot", zone: 7, to: 2 }],
      },
    );
    expect(h.state!.phase).toBe("climate");
    expect(h.state!.volcano).toBe(2);
    // Nobody can eat, so feeding ends at once and the marker moves.
    const after = continueAll(h).state!;
    expect(after.phase).toBe("results");
    expect(after.climate).toBe(2);
    expect(after.volcano).toBeNull();
    const t = modify(
      { ann: [{ pop: 3 }], ben: [{ pop: 3 }] },
      {
        climate: 2,
        food: ["horns", "horns"],
        events: [{ e: "thaw", deck: "cold", zone: 2 }],
      },
    );
    expect(t.state!.thaw).toBe(3);
  });

  it("lets Hibernation leave up to 2 Population unfed, and feeds Migratory from the bank", () => {
    let g = feeding(
      {
        ann: [{ pop: 2, traits: tr("hibernation") }],
        ben: [
          { pop: 3, traits: tr("hibernation") },
          { pop: 3, traits: tr("migratory") },
        ],
      },
      0,
    );
    expect(canPass(g.state!, "ann")).toBe(true);
    // ann passes; ben has nothing to eat and passes automatically, so feeding ends.
    g = act(g, { type: "pass" }, "ann");
    const s = g.state!;
    expect(s.phase).toBe("results");
    expect(sp(g, "ann").pop).toBe(2);
    expect(sp(g, "ben", 0).pop).toBe(2); // 3 unfed: Hibernation keeps 2
    expect(sp(g, "ben", 1).pop).toBe(2); // Migratory took 2 food
    expect(s.players.ben.screen).toBe(2);
  });

  it("gives a Migratory Carnivore nothing, since the food is plant food", () => {
    let g = feeding(
      {
        ann: [{ pop: 2, traits: tr("migratory", "carnivore") }],
        ben: [{ pop: 1, body: 2 }],
      },
      0,
    );
    g = act(g, { type: "pass" }, "ann");
    expect(g.state!.phase).toBe("results");
    expect(g.state!.players.ann.screen).toBe(0);
  });

  it("makes a Carnivore discard a card to attack Mud Wallowing", () => {
    const g = feeding(
      {
        ann: [{ pop: 2, body: 3, traits: tr("carnivore") }],
        ben: [{ pop: 2, body: 1, traits: tr("mud") }],
      },
      0,
    );
    const s = g.state!;
    s.players.ann.hand = [];
    expect(feedOptions(s, "ann")).toEqual([]);
    s.players.ann.hand = [{ id: 960, t: "horns" }];
    expect(feedOptions(s, "ann")[0]).toMatchObject({
      k: "attack",
      mud: true,
      need: [],
      forced: false,
    });
    const a = sp(g, "ann").id;
    const b = sp(g, "ben").id;
    expect(() =>
      act(g, { type: "attack", species: a, prey: b, cards: [] }, "ann"),
    ).toThrow("Mud Wallowing");
    const h = act(
      g,
      { type: "attack", species: a, prey: b, cards: [960] },
      "ann",
    );
    expect(h.state!.players.ann.hand).toHaveLength(0);
    expect(
      h.state!.log.some((l) =>
        l.text.includes("Mud Wallowing: {ann} discards"),
      ),
    ).toBe(true);
  });

  it("feeds Nocturnal species before their owner's turn unless a Carnivore can attack them", () => {
    const g = feeding(
      {
        ann: [{ pop: 1, body: 3, traits: tr("carnivore") }],
        ben: [
          { pop: 2, body: 1, traits: tr("nocturnal") },
          { pop: 2, body: 5, traits: tr("nocturnal") },
        ],
      },
      5,
    );
    const h = act(
      g,
      {
        type: "attack",
        species: sp(g, "ann").id,
        prey: sp(g, "ben", 0).id,
        cards: [],
      },
      "ann",
    );
    expect(h.state!.players.ben.species[0]).toMatchObject({ pop: 1, food: 0 });
    expect(sp(h, "ben", 1).food).toBe(1);
    expect(h.state!.order[h.state!.turn]).toBe("ben");
  });

  it("combines Cooling Frills with Hard Shell, and lets Ambush past a Migratory defence", () => {
    const g = feeding({
      ann: [
        { pop: 1, body: 4, traits: tr("carnivore") },
        { pop: 1, body: 4, traits: tr("carnivore", "ambush") },
      ],
      ben: [
        { body: 1, traits: tr("frills") },
        { body: 2, traits: tr("frills") },
        { body: 1, traits: tr("frills", "hardshell") },
        { body: 1, traits: tr("migratory", "climbing") },
      ],
    });
    const s = g.state!;
    const need = (si: number, ti: number) =>
      attackInfo(s, "ann", si, "ben", ti)?.need;
    expect(need(0, 0)).toEqual([]);
    expect(need(0, 1)).toEqual(["frills"]);
    expect(need(0, 2)).toEqual(["hardshell"]);
    expect(need(0, 3)).toEqual(["climbing"]);
    expect(need(1, 3)).toEqual([]);
  });

  it("pauses after the climate step and after feeding until everyone continues", () => {
    const h = modify(
      { ann: [{ pop: 2 }], ben: [{ pop: 2 }] },
      { climate: 4, food: ["longneck", "longneck"] },
    );
    expect(h.state!.phase).toBe("climate");
    expect(() =>
      act(h, { type: "eat", species: sp(h, "ann").id }, "ann"),
    ).toThrow("feeding phase");
    const one = act(h, { type: "continue" }, "ann");
    expect(one.state!.phase).toBe("climate");
    expect(one.state!.ready).toEqual(["ann"]);
    expect(act(one, { type: "continue" }, "ben").state!.phase).toBe("feed");
    expect(() => act(started(2), { type: "continue" }, "ann")).toThrow(
      "nothing to continue",
    );
  });

  it("remembers species that died this round and why", () => {
    const g = feeding(
      {
        ann: [{ pop: 2, body: 3, traits: tr("carnivore") }],
        ben: [
          { pop: 1, body: 1 },
          { pop: 1, body: 2 },
        ],
      },
      0,
    );
    const h = act(
      g,
      {
        type: "attack",
        species: sp(g, "ann").id,
        prey: sp(g, "ben").id,
        cards: [],
      },
      "ann",
    );
    expect(h.state!.fallen).toEqual([
      {
        owner: "ben",
        name: sp(g, "ben").name,
        body: 1,
        traits: [],
        fate: `hunted by {ann}'s ${sp(g, "ann").name}`,
      },
    ]);
    expect(h.state!.players.ben.species).toHaveLength(1);
  });

  it("scores food, population and traits with tie-breaks", () => {
    const s = feeding({
      ann: [{ pop: 3, traits: tr("horns") }],
      ben: [{ pop: 2, traits: tr("horns", "climbing") }],
    }).state!;
    s.players.ann.screen = 5;
    s.players.ben.screen = 5;
    const r = scores(s);
    expect(r.map((x) => [x.id, x.total, x.rank])).toEqual([
      ["ben", 9, 1],
      ["ann", 9, 2],
    ]);
  });

  it("plays whole random games to the end without breaking a rule", () => {
    for (const n of [2, 3, 4, 5, 6]) {
      for (let k = 0; k < 3; k++) {
        let g = started(n);
        const total = inPlay(n);
        let steps = 0;
        while (g.status !== "finished") {
          check(g.state!, total);
          g = randomMove(g);
          if (++steps > 20000) throw new Error("game did not end");
        }
        expect(g.state!.phase).toBe("over");
        expect(g.state!.result).toHaveLength(n);
      }
    }
  });
});
