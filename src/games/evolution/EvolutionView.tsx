import { ReactNode, useEffect, useState } from "react";
import { GameRecord } from "../../types";
import { SoundToggle } from "../powerGrid/SoundToggle";
import { playerColor } from "../texasHoldem/colors";
import { GameViewProps } from "../types";
import "./evolution.css";
import { CardArt } from "./CardArt";
import { Creature, WateringHole } from "./Creature";
import {
  attackCost,
  canNewSpecies,
  canPass,
  canTrait,
  eventName,
  EVENTS,
  feedOptions,
  hungryPop,
  MAX_PLAYERS,
  MIN_PLAYERS,
  playing,
  scores,
  setAside,
  signed,
  snows,
  suns,
  TRAIT_KEYS,
  TRAITS,
  weatherLoss,
  zoneFood,
  ZONES,
} from "./rules";
import { useAopSounds } from "./sounds";
import {
  AopAction,
  AopState,
  Card,
  EventKey,
  Fallen,
  FeedOption,
  PlayerState,
  Species,
  TraitGroup,
  TraitKey,
  Weather,
} from "./types";

// What the player is in the middle of choosing on their feeding turn.
type Mode =
  | { k: "hunt"; species: number }
  | {
      k: "pick"; // choosing cards to discard for Intelligence or Mud Wallowing
      n: number;
      cards: number[];
      then:
        | { k: "intel"; species: number }
        | { k: "attack"; species: number; prey: number; ignoreHorns: boolean };
    };

const STEPS: [AopState["phase"], string][] = [
  ["food", "Choose food"],
  ["play", "Play cards"],
  ["climate", "Climate"],
  ["feed", "Feeding"],
  ["results", "Results"],
];

function HourglassIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="aop-pre">
      <path
        d="M5 2h10M5 18h10M6 2c0 5 8 5 8 8s-8 3-8 8M14 2c0 5-8 5-8 8s8 3 8 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

// A trait's weather icons, as printed down the side of its card.
export function WeatherIcons({ t }: { t: TraitKey }) {
  const icons: Weather[] = [
    ...Array(suns(t)).fill("sun"),
    ...Array(snows(t)).fill("snow"),
  ];
  if (!icons.length) return null;
  return (
    <span className="aop-weathers">
      {icons.map((w, i) => (
        <WeatherIcon key={i} w={w} />
      ))}
    </span>
  );
}

export function WeatherIcon({ w }: { w: Weather }) {
  return w === "sun" ? (
    <svg
      viewBox="0 0 20 20"
      className="aop-weather aop-sun"
      role="img"
      aria-label="Sun"
    >
      <circle cx="10" cy="10" r="4.2" fill="currentColor" />
      <path
        d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3M4 4l2.1 2.1M13.9 13.9L16 16M4 16l2.1-2.1M13.9 6.1L16 4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  ) : (
    <svg
      viewBox="0 0 20 20"
      className="aop-weather aop-snow"
      role="img"
      aria-label="Snowflake"
    >
      <path
        d="M10 1.5v17M2.6 5.75l14.8 8.5M2.6 14.25l14.8-8.5M7.5 2.8L10 5l2.5-2.2M7.5 17.2L10 15l2.5 2.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

const GROUP_LABEL: Record<TraitGroup, string> = {
  def: "Defence",
  carn: "Carnivore",
  eat: "Eating",
  clim: "Climate",
  other: "Other",
};

// A trait card. Every card is the same size: icons, name, picture, text, then a footer
// with its plant food. Long text is clipped; the full text is the card's tooltip.
export function TraitCard({
  card,
  selected,
  picked,
  disabled,
  onClick,
}: {
  card: Card;
  selected?: boolean;
  picked?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const t = TRAITS[card.t];
  return (
    <button
      type="button"
      className={`aop-card aop-${t.c}${selected ? " aop-card-sel" : ""}${picked ? " aop-card-picked" : ""}`}
      aria-pressed={!!(selected || picked)}
      disabled={disabled}
      onClick={onClick}
      title={`${t.n}: ${t.d}`}
    >
      <span className="aop-card-top">
        {t.pre ? (
          <span className="aop-card-pre" title="Acts before food is revealed">
            <HourglassIcon />
          </span>
        ) : (
          <span />
        )}
        <WeatherIcons t={card.t} />
      </span>
      <strong className="aop-card-name">{t.n}</strong>
      <span className="aop-card-pic">
        <CardArt t={card.t} index={card.id} />
      </span>
      <span className="aop-card-text">{t.d}</span>
      <span className="aop-card-foot">
        <span className="aop-card-kind">{GROUP_LABEL[t.c]}</span>
        <span
          className={`aop-card-food${t.f < 0 ? " aop-neg" : ""}`}
          title="Plant food when used as a food card"
        >
          {signed(t.f)}
        </span>
      </span>
    </button>
  );
}

export function EvolutionView({
  game: rawGame,
  playerId,
  onAction,
}: GameViewProps) {
  // The registry stores every game's state as unknown; this game's reducer owns the shape.
  const game = rawGame as GameRecord<AopState>;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [quick, setQuick] = useState(false);
  const s = game.state;
  const { muted, toggleMute } = useAopSounds(s, playerId);

  // A half-made choice only makes sense on the turn it was started.
  const turnKey = s ? `${s.round}:${s.phase}:${s.turn}` : "";
  useEffect(() => setMode(null), [turnKey]);

  async function send(action: AopAction) {
    setBusy(true);
    setError(null);
    try {
      await onAction(action);
      setSel(null);
      setMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const nameOf = (id: string) =>
    game.players.find((p) => p.id === id)?.name ?? id;
  const names = (text: string) =>
    text.replace(/\{([^}]+)\}/g, (_, id: string) => nameOf(id));

  if (game.status === "waiting" || !s) {
    const n = game.players.length;
    return (
      <section className="panel" style={{ maxWidth: 560 }}>
        <h2>Evolution</h2>
        <p className="muted">
          A card game of evolution for {MIN_PLAYERS} to {MAX_PLAYERS} players.
          Give your species traits, grow them, and compete for food at the
          Watering Hole — while carnivores hunt and the climate swings between
          ice age and scorching heat. Score for the food you eat, your surviving
          Population and your traits.
        </p>
        <ul>
          {game.players.map((p) => (
            <li key={p.id}>{p.name}</li>
          ))}
        </ul>
        {playerId === game.createdBy ? (
          <>
            <p>
              <label className="aop-check">
                <input
                  type="checkbox"
                  checked={quick || n === 6}
                  disabled={n === 6}
                  onChange={(e) => setQuick(e.target.checked)}
                />{" "}
                Quick play: everyone plays cards at the same time
                {n === 6 ? " (always on with 6 players)" : ""}
              </label>
            </p>
            <p className="muted">
              {setAside(n) > 0 &&
                `With ${n} players, ${setAside(n)} trait cards are set aside. `}
              Each species holds at most {n === 2 ? 3 : 4} traits.
            </p>
            <button
              className="btn btn-primary"
              disabled={busy || n < MIN_PLAYERS}
              onClick={() => send({ type: "start", quick })}
            >
              {n < MIN_PLAYERS ? "Waiting for another player" : "Start game"}
            </button>
          </>
        ) : (
          <p className="muted">Waiting for the host to start.</p>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    );
  }

  const me = s.players[playerId] ? playerId : null; // null for spectators
  const my: PlayerState | null = me ? s.players[me] : null;
  const over = s.phase === "over";
  const myTurnToPlay = !!me && playing(s, me);
  const myFeedTurn = !!me && s.phase === "feed" && s.order[s.turn] === me;
  const options: FeedOption[] = me ? feedOptions(s, me) : [];
  const selCard =
    my && sel !== null ? (my.hand.find((c) => c.id === sel) ?? null) : null;
  const colorOf = (id: string) => playerColor(s.order.indexOf(id));
  const current = s.order[s.turn];
  const hunting = mode?.k === "hunt" ? mode : null;
  const picking = mode?.k === "pick" ? mode : null;
  const ready = !busy;
  const pausing = s.phase === "climate" || s.phase === "results";
  const iContinued = !!me && s.ready.includes(me);
  // Weather loss in the current zone, counting only traits you can see on your own species.
  const threat = (sp: Species) => weatherLoss(sp, ZONES[s.climate]);

  // --- one species board ---
  function speciesBoard(owner: string, sp: Species, si: number) {
    const own = owner === me;
    const vis = own || over;
    const actions: ReactNode[] = [];
    let cls = "aop-species";

    if (hunting && myFeedTurn && my) {
      const hunterIndex = my.species.findIndex((x) => x.id === hunting.species);
      if (own && sp.id === hunting.species) cls += " aop-hunter";
      const o = options.find(
        (x) =>
          x.k === "attack" &&
          x.si === hunterIndex &&
          x.owner === owner &&
          x.ti === si,
      );
      if (o && o.k === "attack") {
        cls += " aop-target";
        const cost = attackCost(o);
        const attack = (ignoreHorns: boolean) => {
          const n = cost + (ignoreHorns ? 1 : 0);
          const then = {
            k: "attack" as const,
            species: hunting.species,
            prey: sp.id,
            ignoreHorns,
          };
          if (n === 0)
            send({
              type: "attack",
              species: hunting.species,
              prey: sp.id,
              cards: [],
            });
          else setMode({ k: "pick", n, cards: [], then });
        };
        actions.push(
          <button
            key="atk"
            className="btn btn-small aop-btn-hot"
            disabled={!ready}
            onClick={() => attack(false)}
          >
            Attack{cost ? ` · discard ${cost}` : ""}
          </button>,
        );
        if (o.horns && o.intel && my.hand.length > cost) {
          actions.push(
            <button
              key="horns"
              className="btn btn-small"
              disabled={!ready}
              onClick={() => attack(true)}
            >
              Ignore Horns · discard {cost + 1}
            </button>,
          );
        }
      }
    } else if (own && myTurnToPlay && selCard) {
      if (canTrait(s!, owner, si, selCard.t)) {
        actions.push(
          <button
            key="trait"
            className="btn btn-small btn-primary"
            disabled={!ready}
            onClick={() =>
              send({ type: "trait", card: selCard.id, species: sp.id })
            }
          >
            Add {TRAITS[selCard.t].n}
          </button>,
        );
      }
      if (sp.pop < 6) {
        actions.push(
          <button
            key="pop"
            className="btn btn-small"
            disabled={!ready}
            onClick={() =>
              send({
                type: "grow",
                card: selCard.id,
                species: sp.id,
                what: "pop",
              })
            }
          >
            +1 Pop
          </button>,
        );
      }
      if (sp.body < 6) {
        actions.push(
          <button
            key="body"
            className="btn btn-small"
            disabled={!ready}
            onClick={() =>
              send({
                type: "grow",
                card: selCard.id,
                species: sp.id,
                what: "body",
              })
            }
          >
            +1 Body
          </button>,
        );
      }
    } else if (own && myFeedTurn && !mode) {
      const mine = options.filter((o) => o.si === si);
      if (mine.some((o) => o.k === "plant")) {
        actions.push(
          <button
            key="eat"
            className="btn btn-small btn-primary"
            disabled={!ready}
            onClick={() => send({ type: "eat", species: sp.id })}
          >
            Eat plant
          </button>,
        );
      }
      const targets = mine.filter((o) => o.k === "attack").length;
      if (targets) {
        actions.push(
          <button
            key="hunt"
            className="btn btn-small aop-btn-hot"
            disabled={!ready}
            onClick={() => setMode({ k: "hunt", species: sp.id })}
          >
            Hunt ({targets} target{targets > 1 ? "s" : ""})
          </button>,
        );
      }
      if (mine.some((o) => o.k === "intel")) {
        actions.push(
          <button
            key="intel"
            className="btn btn-small"
            disabled={!ready}
            onClick={() =>
              setMode({
                k: "pick",
                n: 1,
                cards: [],
                then: { k: "intel", species: sp.id },
              })
            }
          >
            Intelligence: +2 plant
          </button>,
        );
      }
    }

    const slots = [];
    for (let i = sp.traits.length; i < s!.maxTraits; i++)
      slots.push(
        <span key={`e${i}`} className="aop-chip aop-chip-empty" aria-hidden />,
      );
    const cells = (filled: (i: number) => string) =>
      [1, 2, 3, 4, 5, 6].map((i) => <i key={i} className={filled(i)} />);

    return (
      <div
        key={sp.id}
        className={cls}
        style={{ ["--pc" as string]: colorOf(owner) }}
      >
        <Creature
          body={sp.body}
          traits={sp.traits.filter((c) => vis || !c.hidden).map((c) => c.t)}
          color={colorOf(owner)}
          name={sp.name}
        />
        <div className="aop-species-name">{sp.name}</div>
        <div className="aop-chips">
          {sp.traits.map((c, idx) =>
            c.hidden && !vis ? (
              <span
                key={c.id}
                className="aop-chip aop-chip-back"
                title="Face-down trait"
              >
                ?
              </span>
            ) : (
              <span
                key={c.id}
                className={`aop-chip aop-${TRAITS[c.t].c}${c.hidden ? " aop-chip-hidden" : ""}`}
                title={`${TRAITS[c.t].d}${c.hidden ? " (face-down until everyone is done)" : ""}`}
              >
                {TRAITS[c.t].n}
                {c.t === "fat" && sp.fat > 0 && ` · ${sp.fat}/${sp.body}`}
                {own && myTurnToPlay && (
                  <button
                    type="button"
                    className="aop-chip-x"
                    aria-label={`Remove ${TRAITS[c.t].n}`}
                    disabled={!ready}
                    onClick={() =>
                      send({ type: "drop", species: sp.id, trait: idx })
                    }
                  >
                    ×
                  </button>
                )}
              </span>
            ),
          )}
          {slots}
        </div>
        <div
          className="aop-track"
          title="Population. Food eaten this round is shown in gold."
        >
          <span>Pop {sp.pop}</span>
          <div className="aop-cells">
            {cells(
              (i) => `${i <= sp.pop ? "on" : ""}${i <= sp.food ? " fed" : ""}`,
            )}
          </div>
        </div>
        <div className="aop-track">
          <span>Body {sp.body}</span>
          <div className="aop-cells aop-body">
            {cells((i) => (i <= sp.body ? "on" : ""))}
          </div>
        </div>
        {s!.phase === "feed" && (
          <div className="aop-fed">
            {hungryPop(sp)
              ? `${hungryPop(sp)} hungry · ate ${sp.food}`
              : `fed · ate ${sp.food}`}
          </div>
        )}
        {own && !over && s!.phase !== "feed" && threat(sp) > 0 && (
          <div
            className="aop-threat"
            title="Population lost if the climate doesn't change this round"
          >
            {ZONES[s!.climate].n}: −{threat(sp)} Pop
          </div>
        )}
        {actions.length > 0 && (
          <div className="aop-species-actions">{actions}</div>
        )}
      </div>
    );
  }

  // A species that died this round stays on the board, faded, until the next round.
  function ghost(f: Fallen, k: number) {
    return (
      <div
        key={`ghost-${k}`}
        className="aop-species aop-ghost"
        title={`${f.name} ${names(f.fate)}`}
      >
        <Creature
          body={f.body}
          traits={f.traits}
          color="#9a9387"
          name={`${f.name} (extinct)`}
        />
        <div className="aop-species-name">{f.name}</div>
        <div className="aop-ghost-tag">Extinct</div>
        <div className="aop-ghost-fate">{names(f.fate)}</div>
      </div>
    );
  }
  const ghostsOf = (id: string) =>
    s!.fallen.filter((f) => f.owner === id).map((f, k) => ghost(f, k));

  function statusOf(id: string): string {
    const p = s!.players[id];
    if (s!.phase === "food")
      return p.foodCard ? "food card placed" : "choosing food";
    if (s!.phase === "play")
      return p.done ? "done" : playing(s!, id) ? "playing cards" : "";
    if (s!.phase === "feed" && s!.order[s!.turn] === id) return "feeding";
    if (pausing) return s!.ready.includes(id) ? "ready" : "reading";
    return "";
  }
  const isActive = (id: string) =>
    (s.phase === "play" && playing(s, id)) ||
    (s.phase === "feed" && current === id) ||
    (s.phase === "food" && !s.players[id].foodCard) ||
    (pausing && !s.ready.includes(id));

  // Opponents in turn order, starting to your left.
  const start = me ? s.order.indexOf(me) : -1;
  const others = s.order
    .map((_, k) => s.order[(start + 1 + k) % s.order.length])
    .filter((id) => id !== me);

  // --- what to do now ---
  let title = "";
  let text: ReactNode = "";
  let buttons: ReactNode = null;
  let urgent = false;
  const waitingFor = (ids: string[]) => ids.map(nameOf).join(", ");
  if (s.phase === "food") {
    if (my && !my.foodCard && my.hand.length) {
      urgent = true;
      title = "Choose a food card";
      text =
        "Pick a card from your hand to place face-down on the Watering Hole. Its number is the plant food it adds this round; negative numbers take food away.";
      buttons = (
        <button
          className="btn aop-btn-hot"
          disabled={!ready || !selCard}
          onClick={() => selCard && send({ type: "food", card: selCard.id })}
        >
          Place {selCard ? TRAITS[selCard.t].n : "card"} on the Watering Hole
        </button>
      );
    } else {
      title = "Choosing food cards";
      text = `Waiting for ${waitingFor(s.order.filter((id) => !s.players[id].foodCard && s.players[id].hand.length))}.`;
    }
  } else if (s.phase === "play") {
    if (myTurnToPlay) {
      urgent = true;
      title = "Your turn: play cards";
      text = selCard ? (
        <>
          <strong>{TRAITS[selCard.t].n}</strong> selected. Add it as a trait on
          a species, or discard it for +1 Population, +1 Body Size or a new
          species at either end of your row.
        </>
      ) : (
        "Select a card in your hand to use it. Traits stay face-down until everyone is done. Use × to remove a trait. You can keep cards for later."
      );
      buttons = (
        <button
          className="btn aop-btn-hot"
          disabled={!ready}
          onClick={() => send({ type: "donePlaying" })}
        >
          Done playing cards
        </button>
      );
    } else if (s.quick) {
      title = "Playing cards";
      text = `Waiting for ${waitingFor(s.order.filter((id) => !s.players[id].done))}.`;
    } else {
      title = `${nameOf(current)} is playing cards`;
      text = "Their new traits stay face-down until all players are done.";
    }
  } else if (pausing) {
    const results = s.phase === "results";
    title = results ? `Round ${s.round} results` : "The climate changes";
    const waiting = s.order.filter((id) => !s.ready.includes(id));
    if (me && !iContinued) {
      urgent = true;
      text = results
        ? "See what each species ate and what was lost, then continue to the next round."
        : "See how the climate moved and what it cost, then continue to feeding.";
      buttons = (
        <button
          className="btn aop-btn-hot"
          disabled={!ready}
          onClick={() => send({ type: "continue" })}
        >
          {results ? "Next round" : "Start feeding"}
        </button>
      );
    } else {
      text = `Waiting for ${waitingFor(waiting)} to continue.`;
    }
  } else if (s.phase === "feed") {
    if (myFeedTurn && my) {
      urgent = true;
      if (hunting) {
        title = `Choose prey for your ${my.species.find((x) => x.id === hunting.species)?.name ?? "species"}`;
        text =
          "Highlighted species can be attacked. The prey loses 1 Population and you take meat equal to its Body Size. Each defensive trait Intelligence ignores, and Mud Wallowing, costs a card.";
        buttons = (
          <button className="btn" onClick={() => setMode(null)}>
            Cancel
          </button>
        );
      } else if (picking) {
        title = `Discard ${picking.n} card${picking.n > 1 ? "s" : ""}`;
        text = `Select ${picking.n} card${picking.n > 1 ? "s" : ""} in your hand (${picking.cards.length} chosen).`;
        const confirm = () => {
          const t = picking.then;
          if (t.k === "intel")
            send({ type: "intel", species: t.species, card: picking.cards[0] });
          else
            send({
              type: "attack",
              species: t.species,
              prey: t.prey,
              cards: picking.cards,
              ignoreHorns: t.ignoreHorns,
            });
        };
        buttons = (
          <>
            <button
              className="btn aop-btn-hot"
              disabled={!ready || picking.cards.length !== picking.n}
              onClick={confirm}
            >
              Discard and continue
            </button>
            <button className="btn" onClick={() => setMode(null)}>
              Cancel
            </button>
          </>
        );
      } else {
        const forced = !canPass(s, me!);
        title = "Your feeding turn";
        text = forced
          ? "Feed one of your species. A hungry species must eat when it can."
          : "Everything left is optional: feed a species, or pass.";
        buttons = forced ? null : (
          <button
            className="btn"
            disabled={!ready}
            onClick={() => send({ type: "pass" })}
          >
            Pass
          </button>
        );
      }
    } else {
      title = `${nameOf(current)} is feeding`;
      text = `The Watering Hole holds ${s.wh} plant food.`;
    }
    // The latest feeding actions, so nothing happens unseen.
    const start = s.log
      .map((l) => l.text)
      .lastIndexOf(`Feeding starts with {${s.order[s.first]}}.`);
    const recent = s.log
      .slice(start >= 0 ? start + 1 : -4)
      .filter((l) => l.kind !== "pass" && l.kind !== "head")
      .slice(-4);
    if (recent.length) {
      text = (
        <>
          {text}
          <span className="aop-latest">
            {recent.map((l, i) => (
              <span key={i} className={l.kind ? `aop-log-${l.kind}` : ""}>
                {names(l.text)}
              </span>
            ))}
          </span>
        </>
      );
    }
  } else {
    const winners = (s.result ?? []).filter((r) => r.rank === 1);
    urgent = true;
    title =
      winners.length > 1 ? "A tie!" : `${nameOf(winners[0]?.id ?? "")} wins!`;
    text =
      "Food behind each screen, surviving Population and traits are added up. Ties go to traits, then Population.";
  }

  const result = s.result ?? (over ? scores(s) : null);
  const myScore = me ? scores(s).find((r) => r.id === me) : null;
  const handClickable =
    !!my &&
    ready &&
    ((s.phase === "food" && !my.foodCard) || myTurnToPlay || !!picking);
  const sum = s.revealed.reduce((a, r) => a + TRAITS[r.t].f, 0);
  const placed = s.order.filter((id) => s.players[id].foodCard).length;

  return (
    <div className="aop">
      <div className="aop-main">
        <header className="aop-bar">
          <strong className="aop-round">Round {s.round}</strong>
          {s.finalRound && !over && (
            <span className="aop-pill aop-pill-final">Final round</span>
          )}
          {over ? (
            <span className="aop-pill aop-pill-on">Game over</span>
          ) : (
            STEPS.map(([p, label]) => (
              <span
                key={p}
                className={`aop-pill${s.phase === p ? " aop-pill-on" : ""}`}
              >
                {label}
              </span>
            ))
          )}
          {s.quick && <span className="muted">Quick play</span>}
          <span className="aop-bar-meta muted">
            Deck {s.deck.length} · Discard {s.discard.length}
          </span>
          <SoundToggle muted={muted} onToggle={toggleMute} />
        </header>

        {(pausing || over) && (
          <RecapPanel s={s} me={me} names={names} nameOf={nameOf} />
        )}

        <div className="aop-opponents">
          {others.map((id) => {
            const p = s.players[id];
            const st = statusOf(id);
            return (
              <section
                key={id}
                className={`aop-player${isActive(id) ? " aop-active" : ""}`}
                style={{ ["--pc" as string]: colorOf(id) }}
              >
                <header>
                  <strong>{nameOf(id)}</strong>
                  {s.order[s.first] === id && (
                    <span className="aop-tag aop-tag-first">First player</span>
                  )}
                  {st && (
                    <span
                      className={`aop-tag${isActive(id) ? " aop-tag-now" : ""}`}
                    >
                      {st}
                    </span>
                  )}
                  <span className="muted aop-small">
                    {p.hand.length} card{p.hand.length === 1 ? "" : "s"} · food
                    screen: {over ? p.screen : "hidden"}
                  </span>
                </header>
                <div className="aop-row">
                  {p.species.map((sp, si) => speciesBoard(id, sp, si))}
                  {ghostsOf(id)}
                  {!p.species.length && !ghostsOf(id).length && (
                    <p className="muted aop-small">
                      No species. A new one arrives next round.
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        {me && my && (
          <section
            className={`aop-player aop-me${isActive(me) ? " aop-active" : ""}`}
            style={{ ["--pc" as string]: colorOf(me) }}
          >
            <header>
              <h3>Your species</h3>
              {s.order[s.first] === me && (
                <span className="aop-tag aop-tag-first">First player</span>
              )}
              {statusOf(me) && (
                <span
                  className={`aop-tag${isActive(me) ? " aop-tag-now" : ""}`}
                >
                  {statusOf(me)}
                </span>
              )}
              <span className="muted aop-small">
                Food behind your screen: <strong>{my.screen}</strong> · score so
                far: <strong>{myScore?.total ?? 0}</strong>
              </span>
            </header>
            <div className="aop-row">
              {myTurnToPlay && selCard && canNewSpecies(s) && (
                <button
                  className="aop-new"
                  disabled={!ready}
                  onClick={() =>
                    send({ type: "newSpecies", card: selCard.id, side: "L" })
                  }
                >
                  + New species here
                </button>
              )}
              {my.species.map((sp, si) => speciesBoard(me, sp, si))}
              {ghostsOf(me)}
              {!my.species.length && !ghostsOf(me).length && (
                <p className="muted aop-small">
                  No species. A new one arrives next round.
                </p>
              )}
              {myTurnToPlay && selCard && canNewSpecies(s) && (
                <button
                  className="aop-new"
                  disabled={!ready}
                  onClick={() =>
                    send({ type: "newSpecies", card: selCard.id, side: "R" })
                  }
                >
                  + New species here
                </button>
              )}
            </div>
            <h3 className="aop-hand-title">
              Your hand · {my.hand.length} card{my.hand.length === 1 ? "" : "s"}
            </h3>
            <div className="aop-hand">
              {my.hand.map((c) => (
                <TraitCard
                  key={c.id}
                  card={c}
                  selected={!picking && sel === c.id}
                  picked={!!picking && picking.cards.includes(c.id)}
                  disabled={!handClickable}
                  onClick={() => {
                    if (picking) {
                      const has = picking.cards.includes(c.id);
                      if (has)
                        setMode({
                          ...picking,
                          cards: picking.cards.filter((x) => x !== c.id),
                        });
                      else if (picking.cards.length < picking.n)
                        setMode({
                          ...picking,
                          cards: [...picking.cards, c.id],
                        });
                    } else setSel(sel === c.id ? null : c.id);
                  }}
                />
              ))}
              {my.foodCard && s.phase !== "feed" && (
                <div className="aop-own-food muted aop-small">
                  Your food card: <strong>{TRAITS[my.foodCard.t].n}</strong> (
                  {signed(TRAITS[my.foodCard.t].f)}){" "}
                  <WeatherIcons t={my.foodCard.t} />
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      <div className="aop-side">
        <div className="aop-middle">
          <ClimateBoard s={s} />
          <div>
            <WateringHole food={s.wh} />
            <div className="aop-food-cards">
              {s.phase === "food" && (
                <>
                  {Array.from({ length: placed }, (_, i) => (
                    <span
                      key={i}
                      className="aop-mini aop-mini-back"
                      aria-hidden
                    />
                  ))}
                  <span className="muted">
                    {placed} of {s.order.length} food cards placed
                  </span>
                </>
              )}
              {s.phase === "play" && (
                <>
                  {Array.from({ length: placed }, (_, i) => (
                    <span
                      key={i}
                      className="aop-mini aop-mini-back"
                      aria-hidden
                    />
                  ))}
                  <span className="muted">Face-down food cards</span>
                </>
              )}
              {(s.phase === "feed" || pausing || over) &&
                s.revealed.length > 0 && (
                  <>
                    {s.revealed.map((r, i) => (
                      <span key={i} className="aop-reveal">
                        <span
                          className={`aop-mini aop-${TRAITS[r.t].c}`}
                          title={TRAITS[r.t].n}
                        >
                          {signed(TRAITS[r.t].f)}
                          <WeatherIcons t={r.t} />
                        </span>
                        {nameOf(r.by)}
                      </span>
                    ))}
                    <strong>
                      Total {signed(sum)}
                      {s.env &&
                        s.env.food !== 0 &&
                        ` · ${s.env.label} ${signed(s.env.food)}`}
                    </strong>
                  </>
                )}
            </div>
          </div>
          <section
            className={`aop-prompt${urgent ? " aop-prompt-go" : ""}`}
            aria-live="polite"
          >
            <h3>{title}</h3>
            <p>{text}</p>
            {buttons && <div className="aop-buttons">{buttons}</div>}
            {error && <p role="alert">{error}</p>}
            {over && result && (
              <table className="aop-scores">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Player</th>
                    <th>Food</th>
                    <th>Pop</th>
                    <th>Traits</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {result.map((r) => (
                    <tr key={r.id} className={r.rank === 1 ? "aop-win" : ""}>
                      <td>{r.rank}</td>
                      <td>{nameOf(r.id)}</td>
                      <td>{r.food}</td>
                      <td>{r.pop}</td>
                      <td>{r.traits}</td>
                      <td>
                        <strong>{r.total}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <section className="panel aop-panel aop-log" aria-label="Game log">
          <h3>Log</h3>
          <ol reversed>
            {[...s.log].reverse().map((entry, i) => (
              <li key={i} className={entry.kind ? `aop-log-${entry.kind}` : ""}>
                {names(entry.text)}
              </li>
            ))}
          </ol>
        </section>
        <AopRules />
      </div>
    </div>
  );
}

const zoneEffect = (i: number) => {
  const z = ZONES[i];
  if (!z.kind) return "No weather losses";
  const sizes =
    z.sizes[0] === 1 && z.sizes[1] === 6
      ? "every species"
      : `Body Size ${z.sizes[0]}–${z.sizes[1]}`;
  return `${sizes} lose${sizes === "every species" ? "s" : ""} ${z.loss} Pop to the ${z.kind}`;
};

const EVENT_ICON: Record<EventKey, string> = {
  coldSnap: "❄",
  heatWave: "☀",
  thaw: "💧",
  desert: "🏜",
  meteor: "☄",
  wildfire: "🔥",
  volcano: "🌋",
};

// What just happened: the climate step, or the round's results. Shown while the game
// waits for everyone to continue, and with the final scores.
function RecapPanel({
  s,
  me,
  names,
  nameOf,
}: {
  s: AopState;
  me: string | null;
  names: (t: string) => string;
  nameOf: (id: string) => string;
}) {
  const env = s.env;
  if (s.phase === "climate" && env) {
    const moved =
      env.to === env.from
        ? `stays ${ZONES[env.to].n}`
        : `${env.to > env.from ? "warms" : "cools"} from ${ZONES[env.from].n} to ${ZONES[env.to].n}`;
    const died = s.fallen;
    return (
      <section className="aop-recap" aria-label="Climate step">
        <h3>Climate: {moved}</h3>
        <ul>
          <li>
            Food cards showed <strong>{env.suns} ☀</strong> and{" "}
            <strong>{env.snows} ❄</strong>
            {env.suns === env.snows ? ", a tie." : "."}
          </li>
          {env.event && (
            <li className="aop-recap-warn">
              Event: <strong>{EVENTS[env.event].n}</strong>.{" "}
              {EVENTS[env.event].d}
            </li>
          )}
          {env.losses.length ? (
            env.losses.map((l, i) => (
              <li key={i} className="aop-recap-warn">
                {nameOf(l.owner)}'s {l.name} loses {l.lost} Population ({l.why}
                ).
              </li>
            ))
          ) : (
            <li>No species lost Population to the weather.</li>
          )}
          {died.map((f, i) => (
            <li key={`d${i}`} className="aop-recap-dead">
              {nameOf(f.owner)}'s {f.name} goes extinct: {names(f.fate)}.
            </li>
          ))}
          <li>
            Plant food: cards {signed(env.cards)}
            {env.food !== 0 && `, ${env.label} ${signed(env.food)}`}. The
            Watering Hole{" "}
            {env.added
              ? `${env.added > 0 ? "gains" : "loses"} ${Math.abs(env.added)} and`
              : ""}{" "}
            holds <strong>{s.wh}</strong>.
            {s.pendingFood !== 0 &&
              ` (${signed(s.pendingFood)} more after feeding.)`}
          </li>
        </ul>
      </section>
    );
  }
  if ((s.phase === "results" || s.phase === "over") && s.recap) {
    const recap = s.recap;
    return (
      <section className="aop-recap" aria-label="Round results">
        <h3>Round {s.round} results</h3>
        <div className="aop-recap-grid">
          {s.order.map((id) => {
            const fed = recap.fed.filter((f) => f.owner === id);
            const died = s.fallen.filter((f) => f.owner === id);
            return (
              <div
                key={id}
                className="aop-recap-player"
                style={{ ["--pc" as string]: playerColor(s.order.indexOf(id)) }}
              >
                <strong>{id === me ? "You" : nameOf(id)}</strong>
                <ul>
                  {fed.map((f, i) => (
                    <li key={i} className={f.lost ? "aop-recap-warn" : ""}>
                      {f.name} ate {f.ate}
                      {f.lost ? `, starved −${f.lost}` : ""} → Pop {f.pop}
                    </li>
                  ))}
                  {died.map((f, i) => (
                    <li key={`d${i}`} className="aop-recap-dead">
                      {f.name}: extinct, {names(f.fate)}
                    </li>
                  ))}
                  {!fed.length && !died.length && (
                    <li className="muted">No species</li>
                  )}
                  {id === me && (
                    <li>
                      <strong>+{recap.banked[id] ?? 0} food</strong> behind your
                      screen
                    </li>
                  )}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    );
  }
  return null;
}

// The Climate Board: seven zones from Ice Age to Scorching, the marker, and the two events.
export function ClimateBoard({ s }: { s: AopState }) {
  const notes: string[] = [];
  if (s.thaw) notes.push(`Glacial Thaw: +${s.thaw} suns next round.`);
  if (s.volcano !== null)
    notes.push(
      `Volcanic Eruption: the marker moves to ${ZONES[s.volcano].n} after feeding.`,
    );
  if (s.pendingFood)
    notes.push(
      `Wildfire: ${signed(s.pendingFood)} plant food arrives after feeding.`,
    );
  if (s.meteor) notes.push("Meteorite: no more plant food is added this game.");
  const env = s.env;
  return (
    <section className="aop-climate" aria-label="Climate">
      <div className="aop-climate-head">
        <h3>Climate: {ZONES[s.climate].n}</h3>
        {env && (
          <span className="muted aop-small">
            Last round {env.suns}☀ vs {env.snows}❄
            {env.event && ` · ${EVENTS[env.event].n}`}
          </span>
        )}
      </div>
      <ol className="aop-zones">
        {ZONES.map((z, i) => {
          const evs = s.events.filter((ev) => ev.card.zone === i);
          const food = zoneFood(s, i);
          const sizes = z.kind
            ? z.sizes[0] === 1 && z.sizes[1] === 6
              ? "all sizes"
              : `size ${z.sizes[0]}–${z.sizes[1]}`
            : "";
          return (
            <li
              key={z.n}
              className={`aop-zone aop-zone-${z.kind ?? "mild"}${s.climate === i ? " aop-zone-on" : ""}`}
              title={`${z.n}: ${zoneEffect(i)}. ${food ? `${signed(food)} plant food each round.` : "No change to plant food."}`}
              aria-current={s.climate === i ? "true" : undefined}
            >
              <span className="aop-zone-mark" aria-hidden>
                {s.climate === i ? "▶" : ""}
              </span>
              <strong>{z.n}</strong>
              <span>{z.kind ? `−${z.loss} Pop, ${sizes}` : "no losses"}</span>
              <span className="aop-zone-food">
                {food ? `${signed(food)} food` : ""}
              </span>
              <span className="aop-zone-events">
                {evs.map((ev) => (
                  <span
                    key={ev.card.id}
                    className={`aop-event${ev.fresh ? " aop-event-fresh" : ""}`}
                    title={`${eventName(ev.card)}: ${EVENTS[ev.card.e].d}${ev.fresh ? " (just revealed: can't happen until next round)" : ""}`}
                  >
                    <span aria-hidden>{EVENT_ICON[ev.card.e]}</span>{" "}
                    {EVENTS[ev.card.e].n}
                    {ev.card.to !== undefined && ` → ${ZONES[ev.card.to].n}`}
                    {ev.card.fx &&
                      ` · size ${ev.card.fx.sizes[0]}${ev.card.fx.sizes[1] !== ev.card.fx.sizes[0] ? `–${ev.card.fx.sizes[1]}` : ""} −${ev.card.fx.loss}${ev.card.fx.kind === "cold" ? "❄" : "☀"}, ${signed(ev.card.fx.food)} food`}
                  </span>
                ))}
              </span>
            </li>
          );
        }).reverse()}
      </ol>
      <p className="aop-small aop-climate-now">
        {zoneEffect(s.climate)}
        {zoneFood(s, s.climate)
          ? `; ${signed(zoneFood(s, s.climate))} plant food`
          : ""}
        .
      </p>
      {notes.map((n) => (
        <p key={n} className="aop-small aop-climate-note">
          {n}
        </p>
      ))}
    </section>
  );
}

export function AopRules() {
  return (
    <details className="panel aop-panel aop-rules">
      <summary>
        <strong>Rules</strong>
      </summary>
      <p>
        Score the most points: <strong>1 per food</strong> your species ate,{" "}
        <strong>1 per Population</strong> of your surviving species and{" "}
        <strong>1 per trait</strong> on them. Ties go to the most trait points,
        then Population.
      </p>
      <ol>
        <li>
          <strong>Deal.</strong> Anyone with no species gets one (Population 1,
          Body Size 1). Everyone draws 4 cards plus 1 per species. If the deck
          runs out, it is reshuffled and this is the final round.
        </li>
        <li>
          <strong>Choose food.</strong> Everyone puts one card face-down on the
          Watering Hole.
        </li>
        <li>
          <strong>Play cards.</strong> In turn order (all at once in quick
          play), play cards face-down as traits (no duplicates, at most 4 per
          species, 3 with two players), or discard them for +1 Population, +1
          Body Size (up to 6) or a new species at either end of your row. You
          may also remove traits.
        </li>
        <li>
          <strong>Modify the environment.</strong> Fertile, Fat Tissue and Long
          Neck act first. Then the food cards are revealed. More suns than
          snowflakes on them moves the climate one zone warmer; more snowflakes,
          one colder. If the marker is in a zone with an event, the event
          happens and a new one is revealed. Species in the zone's Body Size
          range lose Population to the heat or cold. Finally the food cards'
          total, plus the zone's plant food, is added to the Watering Hole (a
          negative total removes food).
        </li>
        <li>
          <strong>Feeding.</strong> In turn order, feed one species per turn: it
          takes 1 plant food, or a Carnivore attacks. You must feed a hungry
          species if you can. Feeding ends when nobody can or wants to eat.
        </li>
      </ol>
      <p>
        A Carnivore never eats plant food. It can attack any species — yours too
        — with a smaller Body Size, if it gets past the prey's defensive traits.
        The prey loses 1 Population and the Carnivore takes meat equal to the
        prey's Body Size. A hungry Carnivore must attack if it can.
      </p>
      <p>
        After feeding, each species keeps only as much Population as it ate; one
        that ate nothing goes extinct, and its owner draws a card per trait it
        had. Eaten food goes behind your screen. Leftover plant food stays. If
        the deck had to be reshuffled after an extinction, the next round is the
        last.
      </p>
      <p>
        <strong>Climate zones</strong> (loss · Body Sizes hit · plant food):
      </p>
      <ul>
        {ZONES.map((z, i) => (
          <li key={z.n}>
            <strong>{z.n}:</strong> {zoneEffect(i)}; plant food{" "}
            {signed(z.food[0])} (2–3 players) or {signed(z.food[1])} (4–6
            players).
          </li>
        ))}
      </ul>
      <p>
        Traits reduce weather losses: heat by Burrowing, Mud Wallowing,
        Migratory and Nocturnal (1 each) and Cooling Frills (3); cold by
        Burrowing, Defensive Herding, Hibernation and Migratory (1 each) and
        Heavy Fur (4).
      </p>
      <p>
        <strong>Events.</strong> One hot and one cold event sit on the board. At
        most one happens per round, and a newly revealed event can't happen
        until the next round.
      </p>
      <ul>
        {(Object.keys(EVENTS) as EventKey[]).map((k) => (
          <li key={k}>
            <strong>{EVENTS[k].n}:</strong> {EVENTS[k].d}
          </li>
        ))}
      </ul>
      <ul className="aop-trait-list">
        {TRAIT_KEYS.map((k) => (
          <li key={k} className={`aop-${TRAITS[k].c}`}>
            <strong>
              {TRAITS[k].n} ({signed(TRAITS[k].f)})
            </strong>{" "}
            {TRAITS[k].d}
          </li>
        ))}
      </ul>
    </details>
  );
}
