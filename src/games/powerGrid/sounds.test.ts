import { GameDoc } from "../../types";
import { reduce } from "./rules";
import { PowerGridSound, playPowerGridSound, soundEvents } from "./sounds";
import { PowerGridAction, PowerGridState } from "./types";

const IDS = ["alice", "bob"];

function started(): GameDoc {
  return reduce(
    {
      gameType: "powerGrid",
      maxPlayers: 4,
      createdAt: 0,
      createdBy: "alice",
      status: "waiting",
      players: IDS.map((id) => ({ id, name: id })),
    },
    { type: "start" },
    "alice",
  );
}

const st = (g: GameDoc) => g.state as PowerGridState;

// Copy of a state with some fields replaced.
function patch(s: PowerGridState, p: Partial<PowerGridState>): PowerGridState {
  return { ...(JSON.parse(JSON.stringify(s)) as PowerGridState), ...p };
}

describe("soundEvents", () => {
  const g0 = started();
  const s0 = st(g0);
  const nominator = s0.current!;
  const other = s0.order.find((p) => p !== nominator)!;
  const plant = s0.market[1];

  it("is silent on the first state and when nothing changed", () => {
    expect(soundEvents(null, s0, "alice")).toEqual([]);
    expect(soundEvents(s0, s0, "alice")).toEqual([]);
    expect(soundEvents(s0, patch(s0, {}), "alice")).toEqual([]);
  });

  it("starts an auction, then a bid, with your turn for the next bidder", () => {
    const g1 = reduce(g0, { type: "nominate", plant }, nominator);
    expect(soundEvents(s0, st(g1), nominator)).toEqual(["nominate"]);
    expect(soundEvents(s0, st(g1), other)).toEqual(["nominate", "yourTurn"]);
    // The nominator's own action does not hand them a "your turn".
    expect(soundEvents(s0, st(g1), nominator)).not.toContain("yourTurn");
    const g2 = reduce(g1, { type: "bid", amount: plant + 1 }, other);
    expect(soundEvents(st(g1), st(g2), other)).toEqual(["bid"]);
    expect(soundEvents(st(g1), st(g2), nominator)).toEqual(["bid", "yourTurn"]);
  });

  it("detects a player dropping out of the auction", () => {
    let g = reduce(g0, { type: "nominate", plant }, nominator);
    g = reduce(g, { type: "bid", amount: plant + 1 }, other);
    const before = st(g);
    const after = patch(before, {
      auction: {
        ...before.auction!,
        active: before.auction!.active.slice(0, 1),
        turn: 0,
      },
    });
    expect(soundEvents(before, after, "someone")).toEqual(["fold"]);
  });

  it("plays a plant purchase", () => {
    let g = reduce(g0, { type: "nominate", plant }, nominator);
    const before = st(g);
    g = reduce(g, { type: "fold" }, other);
    expect(soundEvents(before, st(g), "nobody")).toContain("buyPlant");
    expect(soundEvents(before, st(g), "nobody")[0]).toBe("buyPlant");
  });

  it("plays a scrap when a player loses a plant", () => {
    let g = reduce(g0, { type: "nominate", plant }, nominator);
    g = reduce(g, { type: "fold" }, other);
    const before = st(g);
    const after = patch(before, {
      plants: {
        ...before.plants,
        [nominator]: before.plants[nominator].slice(1),
      },
    });
    expect(soundEvents(before, after, "nobody")).toEqual(["scrap"]);
  });

  it("plays a resource purchase", () => {
    const before = patch(s0, { phase: "resources" });
    const spaces = JSON.parse(JSON.stringify(before.resourceSpaces));
    const i = spaces.coal.findIndex((n: number) => n > 0);
    spaces.coal[i] -= 1;
    const after = { ...before, resourceSpaces: spaces };
    expect(soundEvents(before, after, "nobody")).toEqual(["buyResource"]);
  });

  it("plays a house being built", () => {
    const before = patch(s0, { phase: "build" });
    const after = {
      ...before,
      houses: { ...before.houses, ham: [nominator] },
    };
    expect(soundEvents(before, after, "nobody")).toEqual(["build"]);
  });

  it("plays payday only for the viewer's own income", () => {
    const before = patch(s0, { phase: "bureaucracy" });
    const after = {
      ...before,
      money: { ...before.money, [nominator]: before.money[nominator] + 22 },
    };
    expect(soundEvents(before, after, nominator)).toEqual(["payday"]);
    expect(soundEvents(before, after, other)).toEqual([]);
    expect(soundEvents(before, after, "spectator")).toEqual([]);
  });

  it("plays a single new-round cue when the last payday ends the round", () => {
    const before = patch(s0, { phase: "bureaucracy", round: 3, step: 1 });
    const after = {
      ...before,
      phase: "auction" as const,
      round: 4,
      money: { ...before.money, [nominator]: before.money[nominator] + 22 },
      current: other,
    };
    expect(soundEvents(before, after, nominator)).toEqual(["newRound"]);
    expect(soundEvents(before, after, other)).toEqual(["newRound"]);
    expect(soundEvents(before, after, "spectator")).toEqual(["newRound"]);
  });

  it("lets Step 2 starting replace the phase cue", () => {
    const before = patch(s0, { phase: "build", step: 1 });
    const after = patch(s0, { phase: "bureaucracy", step: 2 });
    expect(soundEvents(before, after, other)).toEqual(["step"]);
  });

  it("plays a step change on its own", () => {
    const after = patch(s0, { step: 2 });
    expect(soundEvents(s0, after, "nobody")).toEqual(["step"]);
  });

  it("plays a phase change", () => {
    expect(
      soundEvents(s0, patch(s0, { phase: "resources" }), "nobody"),
    ).toEqual(["phase"]);
  });

  it("never plays more than two sounds, or duplicates, for one change", () => {
    const before = patch(s0, { phase: "bureaucracy", round: 3, step: 1 });
    const after = {
      ...before,
      phase: "auction" as const,
      round: 4,
      step: 2 as const,
      money: { ...before.money, [nominator]: before.money[nominator] + 22 },
      current: other,
    };
    for (const who of [nominator, other, "spectator"]) {
      const out = soundEvents(before, after, who);
      expect(out.length).toBeLessThanOrEqual(2);
      expect(new Set(out).size).toBe(out.length);
    }
    expect(soundEvents(before, after, other)).toEqual(["step"]);
  });

  it("plays your turn alone when a phase moves to you, as a phase cue", () => {
    const before = patch(s0, { phase: "resources", current: other });
    const after = patch(s0, { phase: "build", current: nominator });
    expect(soundEvents(before, after, nominator)).toEqual(["phase"]);
  });

  it("plays win or lose when the game ends", () => {
    const before = patch(s0, { phase: "bureaucracy" });
    const after = {
      ...before,
      results: { scores: [], winners: [nominator] },
    };
    expect(soundEvents(before, after, nominator)).toEqual(["win"]);
    expect(soundEvents(before, after, other)).toEqual(["lose"]);
    expect(soundEvents(before, after, "spectator")).toEqual(["gameOver"]);
  });
});

// Plays whole rounds through the real engine and checks every single action.
describe("sound bursts over full rounds", () => {
  function seeded(seed: number): () => number {
    let x = seed;
    return () => {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      return x / 0x80000000;
    };
  }

  for (const count of [2, 4]) {
    it(`stays calm through a ${count}-player round`, () => {
      const spy = jest.spyOn(Math, "random").mockImplementation(seeded(count));
      try {
        const ids = ["p1", "p2", "p3", "p4"].slice(0, count);
        let g = reduce(
          {
            gameType: "powerGrid",
            maxPlayers: 4,
            createdAt: 0,
            createdBy: ids[0],
            status: "waiting",
            players: ids.map((id) => ({ id, name: id })),
          },
          { type: "start" },
          ids[0],
        );
        const log: string[] = [];
        let lastPower: PowerGridSound[][] = [];
        let bureaucracyActions = 0;
        for (let i = 0; i < 300 && st(g).round < 3; i++) {
          const prev = st(g);
          const action: PowerGridAction =
            prev.phase === "auction"
              ? prev.auction
                ? { type: "fold" }
                : prev.round === 1
                  ? { type: "nominate", plant: prev.market[0] }
                  : { type: "pass" }
              : prev.phase === "resources"
                ? { type: "doneResources" }
                : prev.phase === "build"
                  ? { type: "doneBuild" }
                  : { type: "power", plants: [] };
          const actor = prev.auction
            ? prev.auction.active[prev.auction.turn]
            : prev.current!;
          g = reduce(g, action, actor);
          const next = st(g);
          const perViewer = ids.map((v) => soundEvents(prev, next, v));
          for (const out of perViewer) {
            expect(out.length).toBeLessThanOrEqual(2);
            expect(new Set(out).size).toBe(out.length);
          }
          if (prev.phase === "bureaucracy") {
            bureaucracyActions++;
            lastPower = perViewer;
            // Only the player who ran their plants hears a payday, and never with a round cue.
            ids.forEach((v, k) => {
              if (v !== prev.current)
                expect(perViewer[k]).not.toContain("payday");
            });
            log.push(
              `${action.type} by ${prev.current}: ${JSON.stringify(perViewer)}`,
            );
          }
        }
        expect(bureaucracyActions).toBeGreaterThanOrEqual(count);
        // The last power action ends the round: one cue per viewer.
        lastPower.forEach((out) => expect(out).toEqual(["newRound"]));
        // Informational: shows the measured bursts when the test is run verbosely.
        expect(log.length).toBeGreaterThan(0);
      } finally {
        spy.mockRestore();
      }
    });
  }
});

describe("playPowerGridSound", () => {
  const original = window.AudioContext;
  afterEach(() => {
    window.AudioContext = original;
    localStorage.clear();
  });

  function mockAudio() {
    const node = () => ({
      connect: jest.fn(function (this: unknown, n: unknown) {
        return n;
      }),
      start: jest.fn(),
      stop: jest.fn(),
      type: "",
      frequency: {
        setValueAtTime: jest.fn(),
        exponentialRampToValueAtTime: jest.fn(),
      },
      gain: {
        setValueAtTime: jest.fn(),
        exponentialRampToValueAtTime: jest.fn(),
      },
      buffer: null,
    });
    const created = { osc: 0 };
    class FakeContext {
      state = "running";
      currentTime = 0;
      sampleRate = 8000;
      destination = {};
      createOscillator = () => {
        created.osc++;
        return node();
      };
      createGain = node;
      createBiquadFilter = () => ({ ...node(), type: "bandpass" });
      createBufferSource = node;
      createBuffer = () => ({ getChannelData: () => new Float32Array(10) });
      resume = jest.fn().mockResolvedValue(undefined);
    }
    window.AudioContext = FakeContext as unknown as typeof AudioContext;
    return created;
  }

  it("plays every sound without throwing, and is silent when muted", () => {
    const created = mockAudio();
    const all = [
      "yourTurn",
      "nominate",
      "bid",
      "fold",
      "buyPlant",
      "scrap",
      "buyResource",
      "build",
      "payday",
      "phase",
      "newRound",
      "step",
      "win",
      "lose",
      "gameOver",
    ] as const;
    all.forEach((id) => expect(() => playPowerGridSound(id)).not.toThrow());
    expect(created.osc).toBeGreaterThan(0);
    const played = created.osc;
    localStorage.setItem("boardgames.muted", "1");
    playPowerGridSound("bid");
    expect(created.osc).toBe(played);
  });
});
