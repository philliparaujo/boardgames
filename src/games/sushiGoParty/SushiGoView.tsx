import { CSSProperties, useState } from "react";
import { GameRecord } from "../../types";
import { GameViewProps } from "../types";
import { FoodArt } from "./art";
import { Card, CardBack, MenuTile, MiniCard } from "./Cards";
import { COLOR, FRUIT_PAIRS, Kind, label, menuProblem, MenuPreset, NAME, NIGIRI_TYPES, ONIGIRI_SHAPES, PRESETS } from "./data";
import { earlierCards, effOf, MAX_PLAYERS, MIN_PLAYERS, winnersOf } from "./rules";
import "./sushiGoParty.css";
import { Bonus, Eff, Played, SgpAction, SgpCard, SgpState, Targets, Want } from "./types";

// Pawn colours, by seat.
const PAWNS = ["#e53935", "#1e88e5", "#43a047", "#f9c80e", "#8e24aa", "#fb8c00", "#ec407a", "#37474f"];

function variantsOf(kind: Kind): string[] {
  if (kind === "nigiri") return [...NIGIRI_TYPES];
  if (kind === "onigiri") return [...ONIGIRI_SHAPES];
  if (kind === "fruit") return FRUIT_PAIRS;
  return [];
}

const needsTargets = (kind: Kind) => kind === "specialOrder" || kind === "takeout";

// What the player has chosen so far this turn.
interface Draft {
  cardId: number | null;
  targets: Targets;
  chop: { id: number; second: number | null; targets: Targets } | null;
  spoon: { id: number; kind: Kind | ""; v: string; targets: Targets } | null;
}

const EMPTY: Draft = { cardId: null, targets: {}, chop: null, spoon: null };

// Drops empty target fields so the server gets only what was chosen.
function cleanTargets(t: Targets): Targets | undefined {
  const out: Targets = {};
  if (t.copyId !== undefined) out.copyId = t.copyId;
  if (t.flipIds && t.flipIds.length > 0) out.flipIds = t.flipIds;
  return Object.keys(out).length > 0 ? out : undefined;
}

export function SushiGoView({ game, playerId, onAction }: GameViewProps<SgpState, SgpAction>) {
  const s = game.state;
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: SgpAction) => {
    setError(null);
    try {
      await onAction(action);
      setDraft(EMPTY);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  if (game.status === "waiting" || !s) {
    return <Lobby game={game} playerId={playerId} run={run} error={error} />;
  }
  return <Table s={s} playerId={playerId} run={run} error={error} draft={draft} setDraft={setDraft} />;
}

// --- Lobby ------------------------------------------------------------------------

function Lobby({
  game,
  playerId,
  run,
  error,
}: {
  game: GameRecord<SgpState>;
  playerId: string;
  run: (a: SgpAction) => Promise<void>;
  error: string | null;
}) {
  const [menu, setMenu] = useState(PRESETS[0].id);
  const isHost = playerId === game.createdBy;
  const n = game.players.length;
  const chosen = PRESETS.find((p) => p.id === menu) ?? PRESETS[0];
  const problem = menuProblem(chosen, n);
  const canStart = n >= MIN_PLAYERS && n <= MAX_PLAYERS && !problem;

  return (
    <div className="sgp sgp-lobby">
      <section className="sgp-panel sgp-lobby-head">
        <h2>Choose tonight's menu</h2>
        <p className="muted">
          Nigiri are on every menu, plus one roll, three appetizers, two specials and a dessert. {n} of {MAX_PLAYERS} seats are
          taken.
        </p>
        <div className="sgp-lobby-players">
          {game.players.map((p, i) => (
            <span key={p.id} className="sgp-player-tag">
              <Pawn color={PAWNS[i % PAWNS.length]} />
              {p.name}
            </span>
          ))}
        </div>
      </section>

      <div className="sgp-menus">
        {PRESETS.map((p) => (
          <MenuOption key={p.id} preset={p} players={n} selected={menu === p.id} disabled={!isHost} onPick={() => setMenu(p.id)} />
        ))}
      </div>

      <div className="sgp-lobby-foot">
        {isHost ? (
          <button type="button" className="sgp-primary sgp-big" disabled={!canStart} onClick={() => run({ type: "start", menu })}>
            Start with {chosen.name}
          </button>
        ) : (
          <p className="muted">Waiting for the host to choose the menu and start the game.</p>
        )}
        {n < MIN_PLAYERS && <p className="muted">Need at least {MIN_PLAYERS} players.</p>}
        {error && (
          <p role="alert" className="sgp-error">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function MenuOption({
  preset,
  players,
  selected,
  disabled,
  onPick,
}: {
  preset: MenuPreset;
  players: number;
  selected: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  const problem = menuProblem(preset, players);
  return (
    <label className={`sgp-menu${problem ? " is-off" : ""}${selected ? " is-on" : ""}`}>
      <input type="radio" name="sgp-menu" checked={selected} disabled={disabled || !!problem} onChange={onPick} />
      <span className="sgp-menu-info">
        <strong>{preset.name}</strong>
        <span className="muted">{preset.summary}</span>
        {problem && <span className="sgp-warn">{problem}</span>}
      </span>
      <span className="sgp-menu-strip">
        {(["nigiri", ...preset.cards] as Kind[]).map((k) => (
          <MenuTile key={k} kind={k} compact />
        ))}
      </span>
    </label>
  );
}

// --- Pieces -----------------------------------------------------------------------

function Pawn({ color, size = 14 }: { color: string; size?: number }) {
  return <span className="sgp-pawn" style={{ background: color, width: size, height: size }} aria-hidden="true" />;
}

// The menu tiles on the board, then the score track.
function Board({ s, colorOf }: { s: SgpState; colorOf: (p: string) => string }) {
  return (
    <section className="sgp-board">
      <div className="sgp-board-tiles">
        {s.kinds.map((k) => (
          <MenuTile key={k} kind={k} />
        ))}
      </div>
      <ScoreTrack s={s} colorOf={colorOf} />
    </section>
  );
}

function ScoreTrack({ s, colorOf }: { s: SgpState; colorOf: (p: string) => string }) {
  const best = Math.max(0, ...s.order.map((p) => s.totals[p]));
  const end = Math.max(50, Math.ceil((best + 1) / 10) * 10);
  const every = end <= 60 ? 5 : 10;
  const cells = [];
  for (let i = 0; i <= end; i++) {
    const here = s.order.filter((p) => Math.max(0, s.totals[p]) === i);
    cells.push(
      <span key={i} className={`sgp-track-cell${i % every === 0 ? " is-major" : ""}`}>
        {i % every === 0 && <span className="sgp-track-num">{i}</span>}
        <span className="sgp-track-pawns">
          {here.map((p) => (
            <Pawn key={p} color={colorOf(p)} size={12} />
          ))}
        </span>
      </span>,
    );
  }
  return (
    <div className="sgp-track" aria-label="Score track">
      <div className="sgp-track-cells">{cells}</div>
      <div className="sgp-track-legend">
        {s.order.map((p) => (
          <span key={p} className="sgp-player-tag">
            <Pawn color={colorOf(p)} />
            {s.names[p]} <strong>{s.totals[p]}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}

// Played cards grouped in columns of the same colour, with each nigiri on its wasabi.
function Tableau({ entries }: { entries: Played[] }) {
  if (entries.length === 0) return <p className="sgp-empty">Nothing played yet this round.</p>;
  const live = entries.filter((e) => !e.flipped);
  const flipped = entries.filter((e) => e.flipped);
  const order: string[] = [];
  const cols: Record<string, Played[]> = {};
  for (const e of live) {
    if (e.wasabiId !== undefined && live.some((w) => w.id === e.wasabiId)) continue; // drawn with its wasabi
    const key = COLOR[effOf(e).kind];
    if (!cols[key]) {
      cols[key] = [];
      order.push(key);
    }
    cols[key].push(e);
    if (e.covered) {
      const nigiri = live.find((n) => n.wasabiId === e.id);
      if (nigiri) cols[key].push(nigiri);
    }
  }
  return (
    <div className="sgp-tableau">
      {order.map((key) => (
        <div key={key} className="sgp-col">
          {cols[key].map((e) => {
            const eff = effOf(e);
            return <MiniCard key={e.id} kind={eff.kind} v={eff.v} copy={!!e.as} badge={e.wasabiId !== undefined ? "×3" : undefined} />;
          })}
        </div>
      ))}
      {flipped.length > 0 && (
        <div className="sgp-col" title="Flipped by a takeout box: 2 points each">
          {flipped.map((e) => (
            <CardBack key={e.id} badge="2" title={`Takeout: was ${label(effOf(e).kind, effOf(e).v)}, now worth 2`} />
          ))}
        </div>
      )}
    </div>
  );
}

function Desserts({ entries }: { entries: Played[] }) {
  if (entries.length === 0) return null;
  return (
    <div className="sgp-desserts" title="Desserts are kept until the end of the game">
      <span className="sgp-label">Desserts kept</span>
      <span className="sgp-desserts-row">
        {entries.map((e) => (
          <FoodArt key={e.id} kind={effOf(e).kind} v={effOf(e).v} className="sgp-dessert-icon" />
        ))}
      </span>
    </div>
  );
}

function statusOf(s: SgpState, p: string): { text: string; kind: "done" | "wait" | "menu" | "none" } {
  if (s.done) return { text: "", kind: "none" };
  if (s.pending?.pid === p) return { text: "Ordering from the menu…", kind: "menu" };
  if (s.picks[p] || s.pending) return { text: "Picked", kind: "done" };
  return { text: "Choosing…", kind: "wait" };
}

// Another player's place at the table.
function Seat({ s, pid, color }: { s: SgpState; pid: string; color: string }) {
  const status = statusOf(s, pid);
  const handCount = s.hands[pid]?.length ?? 0;
  const backs = [];
  for (let i = 0; i < Math.min(handCount, 10); i++) backs.push(<CardBack key={i} size="tiny" />);
  return (
    <section className="sgp-seat" style={{ "--sgp-pawn": color } as CSSProperties}>
      <header className="sgp-seat-head">
        <Pawn color={color} />
        <strong className="sgp-seat-name">{s.names[pid]}</strong>
        <span className="sgp-seat-score">{s.totals[pid]} pts</span>
        {status.kind !== "none" && <span className={`sgp-chip-status is-${status.kind}`}>{status.text}</span>}
      </header>
      {!s.done && (
        <div className="sgp-fan" title={`${handCount} cards in hand`}>
          {backs}
          <span className="sgp-fan-count">{handCount}</span>
        </div>
      )}
      <Tableau entries={s.tableau[pid] ?? []} />
      <Desserts entries={s.aside[pid] ?? []} />
    </section>
  );
}

// Choices a card needs when it's played: which earlier card a special order copies, or which a takeout box flips.
function TargetsPicker({
  kind,
  earlier,
  value,
  onChange,
}: {
  kind: Kind;
  earlier: Played[];
  value: Targets;
  onChange: (t: Targets) => void;
}) {
  if (kind === "specialOrder") {
    if (earlier.length === 0) return <p className="sgp-hint">Nothing to copy yet, so this special order will be discarded.</p>;
    return (
      <div className="sgp-option">
        <span className="sgp-label">Special order copies:</span>
        <div className="sgp-pick-row">
          {earlier.map((c) => (
            <MiniCard
              key={c.id}
              kind={effOf(c).kind}
              v={effOf(c).v}
              selected={value.copyId === c.id}
              onClick={() => onChange({ copyId: value.copyId === c.id ? undefined : c.id })}
            />
          ))}
        </div>
      </div>
    );
  }
  if (kind === "takeout") {
    const flippable = earlier.filter((c) => !c.flipped);
    if (flippable.length === 0) return <p className="sgp-hint">No earlier cards to flip.</p>;
    const chosen = value.flipIds ?? [];
    return (
      <div className="sgp-option">
        <span className="sgp-label">Takeout box flips (2 points each):</span>
        <div className="sgp-pick-row">
          {flippable.map((c) => (
            <MiniCard
              key={c.id}
              kind={effOf(c).kind}
              v={effOf(c).v}
              selected={chosen.includes(c.id)}
              onClick={() => onChange({ flipIds: chosen.includes(c.id) ? chosen.filter((id) => id !== c.id) : [...chosen, c.id] })}
            />
          ))}
        </div>
      </div>
    );
  }
  return null;
}

// --- Table ------------------------------------------------------------------------

function Table({
  s,
  playerId,
  run,
  error,
  draft,
  setDraft,
}: {
  s: SgpState;
  playerId: string;
  run: (a: SgpAction) => Promise<void>;
  error: string | null;
  draft: Draft;
  setDraft: (d: Draft | ((d: Draft) => Draft)) => void;
}) {
  const me = playerId;
  const seated = s.order.includes(me);
  const colorOf = (p: string) => PAWNS[Math.max(0, s.order.indexOf(p)) % PAWNS.length];
  // Opponents in seat order starting after me, so the player you pass to comes first.
  const mine = s.order.indexOf(me);
  const others = seated ? [...s.order.slice(mine + 1), ...s.order.slice(0, mine)] : s.order;

  const hand = seated ? s.hands[me] ?? [] : [];
  const earlier = seated ? earlierCards(s, me) : [];
  const chopEntry = earlier.find((e) => effOf(e).kind === "chopsticks" && !e.flipped);
  const spoonEntry = earlier.find((e) => effOf(e).kind === "spoon" && !e.flipped);
  const myPick = seated ? s.picks[me] : undefined;
  const pendingMenu = s.pending;
  const choosing = seated && !s.done && !pendingMenu && !myPick;
  const selected = hand.find((c) => c.id === draft.cardId) ?? null;
  const second = draft.chop ? hand.find((c) => c.id === draft.chop!.second) ?? null : null;
  const waitingOn = s.order.filter((p) => !s.picks[p]).map((p) => s.names[p]);
  const passTo = seated ? s.names[s.order[(mine + 1) % s.order.length]] : "";

  const clickHandCard = (c: SgpCard) => {
    setDraft((d) => {
      if (d.cardId === c.id) return { ...d, cardId: null, targets: {} };
      if (d.chop && d.chop.second === c.id) return { ...d, chop: { ...d.chop, second: null, targets: {} } };
      if (d.chop && d.cardId !== null && d.chop.second === null) return { ...d, chop: { ...d.chop, second: c.id, targets: {} } };
      return { ...d, cardId: c.id, targets: {} };
    });
  };

  const submitPick = () => {
    if (!selected) return;
    const bonuses: Bonus[] = [];
    if (draft.chop && draft.chop.second !== null) {
      bonuses.push({ type: "chopsticks", id: draft.chop.id, second: draft.chop.second, targets: cleanTargets(draft.chop.targets) });
    }
    if (draft.spoon && draft.spoon.kind) {
      const want: Want = { kind: draft.spoon.kind, v: draft.spoon.v || undefined };
      bonuses.push({ type: "spoon", id: draft.spoon.id, want, targets: cleanTargets(draft.spoon.targets) });
    }
    void run({ type: "pick", cardId: selected.id, targets: cleanTargets(draft.targets), bonuses: bonuses.length ? bonuses : undefined });
  };

  const menuCard = pendingMenu?.options.find((c) => c.id === draft.cardId) ?? null;
  const canKeep = !!selected && !(draft.chop && draft.chop.second === null) && !(draft.spoon && !draft.spoon.kind);

  let message: string;
  if (s.done) message = "Thanks for dining! Final scores are below.";
  else if (pendingMenu)
    message = pendingMenu.pid === me ? "Your menu arrived: choose one dish to play now." : `${s.names[pendingMenu.pid]} is ordering from the menu…`;
  else if (!seated) message = "You're watching this game.";
  else if (myPick) message = `Waiting for ${waitingOn.join(", ")}…`;
  else if (!selected) message = `Pick one card to keep. The rest pass to ${passTo}.`;
  else if (draft.chop && draft.chop.second === null) message = "Chopsticks: now pick a second card from your hand.";
  else message = `Keep ${label(selected.kind, selected.v)}?`;

  return (
    <div className="sgp">
      <div className="sgp-main">
        {error && (
          <p role="alert" className="sgp-error">
            {error}
          </p>
        )}
        {s.done && <FinalScores s={s} colorOf={colorOf} />}

        {others.length > 0 && (
          <div className="sgp-seats">
            {others.map((p) => (
              <Seat key={p} s={s} pid={p} color={colorOf(p)} />
            ))}
          </div>
        )}

        {seated && (
          <section className="sgp-me" style={{ "--sgp-pawn": colorOf(me) } as CSSProperties}>
            <header className="sgp-seat-head">
              <Pawn color={colorOf(me)} />
              <strong className="sgp-seat-name">{s.names[me]} (you)</strong>
              <span className="sgp-seat-score">{s.totals[me]} pts</span>
              {s.immediate[me] > 0 && !s.done && <span className="sgp-chip-status is-done">+{s.immediate[me]} uramaki this round</span>}
            </header>
            <Tableau entries={s.tableau[me] ?? []} />
            <Desserts entries={s.aside[me] ?? []} />
            {!s.done && <p className="sgp-prompt">{message}</p>}

            {!s.done && pendingMenu && pendingMenu.pid === me && (
              <div className="sgp-menu-draw">
                <h3>The menu</h3>
                <div className="sgp-belt">
                  <div className="sgp-belt-track">
                    {pendingMenu.options.map((c) => (
                      <Card
                        key={c.id}
                        kind={c.kind}
                        v={c.v}
                        selected={draft.cardId === c.id}
                        dim={c.kind === "menu"}
                        onClick={c.kind === "menu" ? undefined : () => setDraft({ ...EMPTY, cardId: c.id })}
                      />
                    ))}
                  </div>
                </div>
                <div className="sgp-actions">
                  {menuCard && needsTargets(menuCard.kind) && (
                    <TargetsPicker kind={menuCard.kind} earlier={earlier} value={draft.targets} onChange={(t) => setDraft((d) => ({ ...d, targets: t }))} />
                  )}
                  <button
                    type="button"
                    className="sgp-primary sgp-big"
                    disabled={!menuCard}
                    onClick={() => menuCard && run({ type: "menuPick", cardId: menuCard.id, targets: cleanTargets(draft.targets) })}
                  >
                    {menuCard ? `Play ${label(menuCard.kind, menuCard.v)}` : "Choose a dish"}
                  </button>
                </div>
              </div>
            )}

            {!s.done && !(pendingMenu && pendingMenu.pid === me) && (
              <div className="sgp-hand-area">
                <div className="sgp-belt">
                  <div className="sgp-belt-track">
                    {hand.map((c) => {
                      const isMain = myPick ? myPick.cardId === c.id : draft.cardId === c.id;
                      const isSecond = myPick
                        ? (myPick.bonuses ?? []).some((b) => b.type === "chopsticks" && b.second === c.id)
                        : draft.chop?.second === c.id;
                      return (
                        <Card
                          key={c.id}
                          kind={c.kind}
                          v={c.v}
                          selected={isMain || isSecond}
                          dim={!!myPick && !isMain && !isSecond}
                          badge={isMain ? "Keep" : isSecond ? "2nd" : undefined}
                          onClick={choosing ? () => clickHandCard(c) : undefined}
                        />
                      );
                    })}
                  </div>
                </div>

                {choosing && (
                  <div className="sgp-actions">
                    {(chopEntry || spoonEntry) && (
                      <div className="sgp-bonus-row">
                        {chopEntry && (
                          <button
                            type="button"
                            className={`sgp-toggle${draft.chop ? " is-on" : ""}`}
                            aria-pressed={!!draft.chop}
                            onClick={() => setDraft((d) => ({ ...d, chop: d.chop ? null : { id: chopEntry.id, second: null, targets: {} } }))}
                          >
                            <FoodArt kind="chopsticks" className="sgp-toggle-icon" />
                            Call chopsticks: keep two cards
                          </button>
                        )}
                        {spoonEntry && (
                          <button
                            type="button"
                            className={`sgp-toggle${draft.spoon ? " is-on" : ""}`}
                            aria-pressed={!!draft.spoon}
                            onClick={() => setDraft((d) => ({ ...d, spoon: d.spoon ? null : { id: spoonEntry.id, kind: "", v: "", targets: {} } }))}
                          >
                            <FoodArt kind="spoon" className="sgp-toggle-icon" />
                            Call spoon: take a card
                          </button>
                        )}
                      </div>
                    )}

                    {draft.spoon && (
                      <div className="sgp-option">
                        <span className="sgp-label">Spoon asks the next player who has:</span>
                        <div className="sgp-pick-row">
                          {s.kinds.map((k) => (
                            <button
                              key={k}
                              type="button"
                              className={`sgp-want${draft.spoon!.kind === k ? " is-on" : ""}`}
                              aria-pressed={draft.spoon!.kind === k}
                              onClick={() => setDraft((d) => ({ ...d, spoon: d.spoon && { ...d.spoon, kind: k, v: "", targets: {} } }))}
                            >
                              <FoodArt kind={k} className="sgp-want-icon" />
                              {NAME[k]}
                            </button>
                          ))}
                        </div>
                        {draft.spoon.kind && variantsOf(draft.spoon.kind).length > 0 && (
                          <div className="sgp-pick-row">
                            {["", ...variantsOf(draft.spoon.kind)].map((v) => (
                              <button
                                key={v || "any"}
                                type="button"
                                className={`sgp-want is-small${draft.spoon!.v === v ? " is-on" : ""}`}
                                aria-pressed={draft.spoon!.v === v}
                                onClick={() => setDraft((d) => ({ ...d, spoon: d.spoon && { ...d.spoon, v } }))}
                              >
                                {v ? label(draft.spoon!.kind as Kind, v) : "Any"}
                              </button>
                            ))}
                          </div>
                        )}
                        {draft.spoon.kind && needsTargets(draft.spoon.kind) && (
                          <TargetsPicker
                            kind={draft.spoon.kind}
                            earlier={earlier}
                            value={draft.spoon.targets}
                            onChange={(t) => setDraft((d) => ({ ...d, spoon: d.spoon && { ...d.spoon, targets: t } }))}
                          />
                        )}
                      </div>
                    )}

                    {selected && needsTargets(selected.kind) && (
                      <TargetsPicker kind={selected.kind} earlier={earlier} value={draft.targets} onChange={(t) => setDraft((d) => ({ ...d, targets: t }))} />
                    )}
                    {second && needsTargets(second.kind) && (
                      <TargetsPicker
                        kind={second.kind}
                        earlier={earlier}
                        value={draft.chop?.targets ?? {}}
                        onChange={(t) => setDraft((d) => ({ ...d, chop: d.chop && { ...d.chop, targets: t } }))}
                      />
                    )}

                    <button type="button" className="sgp-primary sgp-big" disabled={!canKeep} onClick={submitPick}>
                      {selected ? `Keep ${label(selected.kind, selected.v)}${second ? ` + ${label(second.kind, second.v)}` : ""}` : "Pick a card"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>

      <aside className="sgp-side">
        {/* Spectators and finished games have no hand area, so the message shows here. */}
        <StatusBar s={s} message={seated && !s.done ? undefined : message} />
        <Board s={s} colorOf={colorOf} />
        {!s.done && <LastTurn s={s} colorOf={colorOf} />}
        {s.rounds.length > 0 && <RoundTable s={s} colorOf={colorOf} />}
        <section className="sgp-panel">
          <h3>Log</h3>
          <ol className="sgp-log">
            {s.log
              .slice(-14)
              .reverse()
              .map((line, i) => (
                <li key={i}>{line}</li>
              ))}
          </ol>
        </section>
      </aside>
    </div>
  );
}

function StatusBar({ s, message }: { s: SgpState; message?: string }) {
  const turns = [];
  for (let t = 1; t <= s.handSize; t++) {
    turns.push(<span key={t} className={`sgp-pip${t < s.turn ? " is-past" : t === s.turn && !s.done ? " is-now" : ""}`} />);
  }
  return (
    <header className="sgp-status">
      <div className="sgp-status-meta">
        <span className="sgp-status-rounds" aria-label={`Round ${s.round} of 3`}>
          {[1, 2, 3].map((r) => (
            <span key={r} className={`sgp-round${r < s.round || s.done ? " is-past" : r === s.round ? " is-now" : ""}`}>
              {r}
            </span>
          ))}
        </span>
        <span>
          <strong>{s.done ? "Game over" : `Round ${s.round} of 3 · Turn ${s.turn} of ${s.handSize}`}</strong>
          <span className="sgp-status-menu"> · {s.menuName}</span>
        </span>
        {!s.done && <span className="sgp-pips">{turns}</span>}
      </div>
      {message && <div className="sgp-status-msg">{message}</div>}
    </header>
  );
}

function LastTurn({ s, colorOf }: { s: SgpState; colorOf: (p: string) => string }) {
  if (Object.keys(s.reveal).length === 0) return null;
  return (
    <section className="sgp-panel">
      <h3>Last turn</h3>
      <ul className="sgp-reveal">
        {s.order.map((p) => (
          <li key={p}>
            <span className="sgp-player-tag">
              <Pawn color={colorOf(p)} />
              {s.names[p]}
            </span>
            <span className="sgp-reveal-cards">
              {(s.reveal[p] ?? []).map((e, i) =>
                typeof e === "string" ? (
                  <span key={i} className="sgp-reveal-text">
                    {e}
                  </span>
                ) : (
                  <RevealCard key={i} e={e} />
                ),
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RevealCard({ e }: { e: Eff }) {
  return <MiniCard kind={e.kind} v={e.v} />;
}

function RoundTable({ s, colorOf }: { s: SgpState; colorOf: (p: string) => string }) {
  return (
    <section className="sgp-panel">
      <h3>Scores</h3>
      <table className="sgp-scores">
        <thead>
          <tr>
            <th>Player</th>
            {s.rounds.map((r) => (
              <th key={r.round}>R{r.round}</th>
            ))}
            {s.dessertScores && <th>Dessert</th>}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {s.order.map((p) => (
            <tr key={p}>
              <td>
                <span className="sgp-player-tag">
                  <Pawn color={colorOf(p)} size={10} />
                  {s.names[p]}
                </span>
              </td>
              {s.rounds.map((r) => (
                <td key={r.round}>{r.points[p] ?? 0}</td>
              ))}
              {s.dessertScores && <td>{s.dessertScores[p] ?? 0}</td>}
              <td>
                <strong>{s.totals[p]}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function FinalScores({ s, colorOf }: { s: SgpState; colorOf: (p: string) => string }) {
  const winners = winnersOf(s);
  const ranked = [...s.order].sort((a, b) => s.totals[b] - s.totals[a] || s.aside[b].length - s.aside[a].length);
  return (
    <section className="sgp-final">
      <h2>{winners.length === 1 ? `${s.names[winners[0]]} wins!` : `It's a tie: ${winners.map((p) => s.names[p]).join(" and ")}!`}</h2>
      <ol className="sgp-podium">
        {ranked.map((p, i) => (
          <li key={p} className={winners.includes(p) ? "is-winner" : ""}>
            <span className="sgp-podium-place">{i + 1}</span>
            <Pawn color={colorOf(p)} size={18} />
            <span className="sgp-podium-name">{s.names[p]}</span>
            <span className="sgp-podium-break">
              {s.rounds.map((r) => r.points[p] ?? 0).join(" + ")} + desserts {s.dessertScores?.[p] ?? 0}
            </span>
            <span className="sgp-podium-total">{s.totals[p]}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
