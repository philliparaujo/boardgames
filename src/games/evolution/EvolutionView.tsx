import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { GameRecord } from "../../types";
import { playerColor } from "../texasHoldem/colors";
import { inkOn } from "../../ui/color";
import { Dialog } from "../../ui/Dialog";
import { Moment, MomentStack, newEntries, useMoments, useStateChange } from "../../ui/Moments";
import { ResultsDialog, useResults } from "../../ui/Results";
import { GameMenu } from "../../ui/shell";
import { WaitingRoom } from "../../ui/WaitingRoom";
import { GameViewProps } from "../types";
import "./evolution.css";
import { useBoardFx } from "./boardFx";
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
import { needsMe, useAopSounds } from "./sounds";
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

const LOG_SHORT = 6; // log lines shown until you ask for all of them

const STEPS: [AopState["phase"], string][] = [
  ["food", "Food"],
  ["play", "Cards"],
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

// Shorter trait names for the small boards. The full name is in the tooltip.
const SHORT: Partial<Record<TraitKey, string>> = {
  herding: "Herding",
  frills: "Frills",
  mud: "Mud Wallow",
  fat: "Fat",
  pack: "Pack Hunt",
};

const GROUP_LABEL: Record<TraitGroup, string> = {
  def: "Defence",
  carn: "Carnivore",
  eat: "Eating",
  clim: "Climate",
  other: "Other",
};

// A trait card: its plant food and weather icons on top, where they show even when cards
// overlap, then name, picture (on tall screens) and text. Selecting a card shows its full text.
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
        <span
          className={`aop-card-food${t.f < 0 ? " aop-neg" : ""}`}
          title="Plant food when used as a food card"
        >
          {signed(t.f)}
        </span>
        {t.pre && (
          <span className="aop-card-pre" title="Acts before food is revealed">
            <HourglassIcon />
          </span>
        )}
        <WeatherIcons t={card.t} />
      </span>
      <strong className="aop-card-name">{t.n}</strong>
      <span className="aop-card-pic">
        <CardArt t={card.t} index={card.id} />
      </span>
      <span className={`aop-card-text${t.d.length > 95 ? " is-longest" : t.d.length > 60 ? " is-long" : ""}`}>{t.d}</span>
      <span className="sr-only">{GROUP_LABEL[t.c]}</span>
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
  const [info, setInfo] = useState<TraitKey | null>(null); // trait whose rules are open
  const [allLog, setAllLog] = useState(false);
  const [dropping, setDropping] = useState<{ species: number; trait: number; name: string; from: string } | null>(null);
  const s = game.state;
  const { muted, toggleMute } = useAopSounds(s, playerId);
  const fx = useBoardFx(s); // what just changed, for the board's animations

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

  const over = s?.phase === "over";
  const pausing = s?.phase === "climate" || s?.phase === "results";
  const [showResults, setShowResults] = useResults(over, 900);
  // The recap opens by itself at each pause; closing it leaves the board to look at.
  const pauseKey = pausing ? turnKey : "";
  const [closedRecap, setClosedRecap] = useState("");
  const { moments, push } = useMoments();
  useStateChange(s, (prev, next) => {
    const news: Moment[] = newEntries(prev.log, next.log)
      .filter((l) => l.kind === "meat" || l.kind === "warn")
      .filter((l) => !l.text.startsWith(`{${playerId}}`))
      .map((l) => ({ text: names(l.text), tone: l.kind === "warn" ? "bad" : "info" }));
    if (needsMe(next, playerId) && !needsMe(prev, playerId))
      news.push({
        text: next.phase === "food" ? "Choose a food card" : next.phase === "play" ? "Your turn to play cards" : "Your turn to feed",
        tone: "turn",
      });
    // Climate and round recaps say it all; don't repeat them as callouts.
    if (next.phase !== "climate" && next.phase !== "results" && next.phase !== "over") push(...news);
  });
  // Bring a species that can be attacked into view.
  const board = useRef<HTMLDivElement>(null);
  const huntKey = mode?.k === "hunt" ? mode.species : null;
  useEffect(() => {
    if (huntKey !== null) board.current?.querySelector(".aop-target")?.scrollIntoView?.({ block: "nearest" });
  }, [huntKey]);
  // With many opponents, keep the one who is moving in view.
  const mover = s && (s.phase === "feed" || (s.phase === "play" && !s.quick)) ? s.order[s.turn] : null;
  useEffect(() => {
    if (mover && mover !== playerId) board.current?.querySelector(".aop-opponents .aop-active")?.scrollIntoView?.({ block: "nearest" });
  }, [mover, playerId]);

  if (game.status === "waiting" || !s) {
    const n = game.players.length;
    return (
      <WaitingRoom
        game={game}
        playerId={playerId}
        title="Evolution"
        about="Give your species traits, grow them, and compete for food at the Watering Hole, while carnivores hunt and the climate swings between ice age and scorching heat."
        minPlayers={MIN_PLAYERS}
        rules={<AopRules />}
        busy={busy}
        error={error}
        onStart={() => send({ type: "start", quick })}
        options={
          <>
            <label className="aop-check">
              <input
                type="checkbox"
                checked={quick || n === MAX_PLAYERS}
                disabled={n === MAX_PLAYERS}
                onChange={(e) => setQuick(e.target.checked)}
              />
              Quick play: everyone plays cards at the same time
              {n === MAX_PLAYERS ? " (always on with 6 players)" : ""}
            </label>
            <p className="muted" style={{ margin: "6px 0 0" }}>
              {setAside(n) > 0 && `With ${n} players, ${setAside(n)} trait cards are set aside. `}
              Each species holds at most {n === 2 ? 3 : 4} traits.
            </p>
          </>
        }
      />
    );
  }

  const me = s.players[playerId] ? playerId : null; // null for spectators
  const my: PlayerState | null = me ? s.players[me] : null;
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
  const iContinued = !!me && s.ready.includes(me);
  // Weather loss in the current zone, counting only traits you can see on your own species.
  const threat = (sp: Species) => weatherLoss(sp, ZONES[s.climate]);

  // --- one species board: a full one for your species, a compact one for everyone else's ---
  function speciesBoard(owner: string, sp: Species, si: number) {
    const own = owner === me;
    const vis = own || over;
    const actions: ReactNode[] = [];
    let cls = `aop-species${own ? "" : " aop-compact"}`;
    // Clicking the board itself does its most likely action: eat, or attack the highlighted prey.
    let primary: { label: string; go: () => void } | null = null;
    // Where a selected card can go: shown in the trait slot and next to Population and Body
    // Size, in space that is always there, so picking a card doesn't move the board.
    const card = own && myTurnToPlay && !hunting ? selCard : null;
    const canAdd = !!card && canTrait(s!, owner, si, card.t);

    if (hunting && myFeedTurn && my) {
      const hunterIndex = my.species.findIndex((x) => x.id === hunting.species);
      const isHunter = own && sp.id === hunting.species;
      const o = options.find((x) => x.k === "attack" && x.si === hunterIndex && x.owner === owner && x.ti === si);
      cls += isHunter ? " aop-hunter" : o ? " aop-target" : " aop-safe";
      if (o && o.k === "attack") {
        const cost = attackCost(o);
        const attack = (ignoreHorns: boolean) => {
          const n = cost + (ignoreHorns ? 1 : 0);
          const then = { k: "attack" as const, species: hunting.species, prey: sp.id, ignoreHorns };
          if (n === 0) send({ type: "attack", species: hunting.species, prey: sp.id, cards: [] });
          else setMode({ k: "pick", n, cards: [], then });
        };
        if (ready) primary = { label: `Attack the ${sp.name}`, go: () => attack(false) };
        actions.push(
          <button key="atk" className="btn btn-small aop-btn-hot" disabled={!ready} onClick={() => attack(false)}>
            Attack{cost ? ` (−${cost} card${cost > 1 ? "s" : ""})` : ""}
          </button>,
        );
        if (o.horns && o.intel && my.hand.length > cost)
          actions.push(
            <button key="horns" className="btn btn-small" disabled={!ready} onClick={() => attack(true)}>
              Ignore Horns (−{cost + 1})
            </button>,
          );
      }
    } else if (own && myFeedTurn && !mode) {
      const mine = options.filter((o) => o.si === si);
      if (mine.some((o) => o.k === "plant") && ready)
        primary = { label: `The ${sp.name} eats plant food`, go: () => send({ type: "eat", species: sp.id }) };
      if (mine.some((o) => o.k === "plant"))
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
      const targets = mine.filter((o) => o.k === "attack").length;
      if (targets)
        actions.push(
          <button
            key="hunt"
            className="btn btn-small aop-btn-hot"
            disabled={!ready}
            onClick={() => setMode({ k: "hunt", species: sp.id })}
          >
            Hunt ({targets})
          </button>,
        );
      if (mine.some((o) => o.k === "intel"))
        actions.push(
          <button
            key="intel"
            className="btn btn-small"
            disabled={!ready}
            title="Intelligence: discard a card to eat 2 plant food"
            onClick={() => setMode({ k: "pick", n: 1, cards: [], then: { k: "intel", species: sp.id } })}
          >
            Discard: eat 2
          </button>,
        );
    }

    const cells = (filled: (i: number) => string) => [1, 2, 3, 4, 5, 6].map((i) => <i key={i} className={filled(i)} />);
    const grow = (what: "pop" | "body", label: string) =>
      card && sp[what] < 6 ? (
        <button
          type="button"
          className="aop-plus"
          disabled={!ready}
          aria-label={`Discard ${TRAITS[card.t].n} for +1 ${label} on ${sp.name}`}
          onClick={() => send({ type: "grow", card: card.id, species: sp.id, what })}
        >
          +1
        </button>
      ) : null;
    const hungryNow = s!.phase === "feed" ? hungryPop(sp) : 0;
    const danger = !over && s!.phase !== "feed" ? (own ? threat(sp) : 0) : 0;
    const f = fx.species[sp.id];
    if (f) cls += ` ${f.cls.join(" ")}`;
    if (primary) cls += " aop-clickable";
    // Population cells: a lost one flashes and fades, a new or newly fed one pops in.
    const popCell = (i: number) => {
      let c = `${i <= sp.pop ? "on" : ""}${i <= sp.food ? " fed" : ""}`;
      if (f && i > sp.pop && i <= f.pop) c += " lost";
      if (f && ((i <= sp.food && i > f.food) || (i <= sp.pop && i > f.pop))) c += " just";
      return c;
    };

    return (
      <div
        key={f ? `${sp.id}-${fx.n}` : sp.id}
        className={cls}
        style={{ ["--pc" as string]: colorOf(owner) }}
        title={primary?.label}
        onClick={
          primary
            ? (e) => {
                if (!(e.target as HTMLElement).closest("button")) primary!.go();
              }
            : undefined
        }
      >
        <div className="aop-portrait">
          <Creature
            body={sp.body}
            traits={sp.traits.filter((c) => vis || !c.hidden).map((c) => c.t)}
            color={colorOf(owner)}
            name={sp.name}
          />
          {danger > 0 && (
            <span className="aop-threat" title={`${ZONES[s!.climate].n}: Population lost if the climate doesn't change this round`}>
              −{danger} Pop
            </span>
          )}
        </div>
        <div className="aop-species-name">{sp.name}</div>
        <div className="aop-chips">
          {sp.traits.map((c, idx) =>
            c.hidden && !vis ? (
              <span key={c.id} className="aop-chip aop-chip-back" title="Face-down trait">
                ?
              </span>
            ) : (
              <span
                key={c.id}
                className={`aop-chip aop-${TRAITS[c.t].c}${c.hidden ? " aop-chip-hidden" : ""}${fx.flipped.includes(c.id) ? " aop-fx-flip" : ""}`}
              >
                <button
                  type="button"
                  className="aop-chip-name"
                  title={`${TRAITS[c.t].d}${c.hidden ? " (face-down until everyone is done)" : ""}`}
                  onClick={() => setInfo(info === c.t ? null : c.t)}
                >
                  {own ? TRAITS[c.t].n : (SHORT[c.t] ?? TRAITS[c.t].n)}
                  {c.t === "fat" && sp.fat > 0 && ` ${sp.fat}/${sp.body}`}
                </button>
                {own && myTurnToPlay && (
                  <button
                    type="button"
                    className="aop-chip-x"
                    aria-label={`Remove ${TRAITS[c.t].n}`}
                    disabled={!ready}
                    onClick={() => setDropping({ species: sp.id, trait: idx, name: TRAITS[c.t].n, from: sp.name })}
                  >
                    ×
                  </button>
                )}
              </span>
            ),
          )}
          {own &&
            Array.from({ length: s!.maxTraits - sp.traits.length }, (_, i) =>
              i === 0 && card && canAdd ? (
                <button
                  key="add"
                  type="button"
                  className="aop-chip aop-chip-add"
                  disabled={!ready}
                  onClick={() => send({ type: "trait", card: card.id, species: sp.id })}
                >
                  + {TRAITS[card.t].n}
                </button>
              ) : (
                <span key={`e${i}`} className="aop-chip aop-chip-empty" aria-hidden />
              ),
            )}
        </div>
        <div className="aop-stats">
          <div className="aop-track" title="Population. Food eaten this round is shown in gold.">
            <span>
              Pop <b>{sp.pop}</b>
              {grow("pop", "Population")}
            </span>
            <div className="aop-cells">
              {cells(popCell)}
            </div>
          </div>
          <div className="aop-track" title="Body Size">
            <span>
              Body <b>{sp.body}</b>
              {grow("body", "Body Size")}
            </span>
            <div className="aop-cells aop-body">{cells((i) => (i <= sp.body ? "on" : ""))}</div>
          </div>
        </div>
        {s!.phase === "feed" && (
          <div className={`aop-fed${hungryNow ? " is-hungry" : ""}`} title={`Ate ${sp.food} this round`}>
            {hungryNow ? `${hungryNow} hungry` : "Fed"}
          </div>
        )}
        {actions.length > 0 && <div className="aop-species-actions">{actions}</div>}
      </div>
    );
  }

  // A species that died this round stays on the board, faded, until the next round.
  function ghost(f: Fallen, k: number) {
    return (
      <div
        key={`ghost-${k}`}
        className={`aop-species aop-compact aop-ghost${k >= fx.ghostsFrom ? " aop-ghost-new" : ""}`}
        title={`${f.name} ${names(f.fate)}`}
      >
        <div className="aop-portrait">
          <Creature body={f.body} traits={f.traits} color="#9a9387" name={`${f.name} (extinct)`} />
        </div>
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
        "Pick a card to place face-down on the Watering Hole. Its number, top left, is the plant food it adds or takes away.";
      buttons = (
        <button
          className="btn aop-btn-hot"
          disabled={!ready || !selCard}
          onClick={() => selCard && send({ type: "food", card: selCard.id })}
        >
          {selCard ? `Place ${TRAITS[selCard.t].n} (${signed(TRAITS[selCard.t].f)})` : "Select a card"}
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
          <strong>{TRAITS[selCard.t].n}:</strong> {TRAITS[selCard.t].d} Add it to a species, or discard it for +1
          Population, +1 Body Size or a new species.
        </>
      ) : (
        "Select a card to use it. New traits stay face-down until everyone is done, and you can keep cards for later."
      );
      buttons = (
        <button
          className="btn aop-btn-hot"
          disabled={!ready}
          onClick={() => send({ type: "donePlaying" })}
        >
          Done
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
          "Highlighted species can be attacked. The prey loses 1 Population and you take meat equal to its Body Size.";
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
  } else {
    const winners = (s.result ?? []).filter((r) => r.rank === 1);
    urgent = true;
    title =
      winners.length > 1 ? "A tie!" : `${nameOf(winners[0]?.id ?? "")} wins!`;
    text =
      "Banked food, surviving Population and traits are added up. Ties go to traits, then Population.";
  }

  const result = s.result ?? (over ? scores(s) : null);
  const myScore = me ? scores(s).find((r) => r.id === me) : null;
  const handClickable =
    !!my &&
    ready &&
    ((s.phase === "food" && !my.foodCard) || myTurnToPlay || !!picking);
  const sum = s.revealed.reduce((a, r) => a + TRAITS[r.t].f, 0);
  const placed = s.order.filter((id) => s.players[id].foodCard).length;

  // The latest log lines that matter, shown in the bar on wide screens.
  const latest = [...s.log].reverse().find((l) => l.kind !== "pass" && l.kind !== "head");
  const canAddSpecies = myTurnToPlay && !!selCard && canNewSpecies(s);
  const newSpecies = (side: "L" | "R") => (
    <button
      type="button"
      className="aop-new"
      aria-label={`New species on the ${side === "L" ? "left" : "right"}`}
      title="Discard the selected card for a new species here"
      disabled={!ready || !canAddSpecies}
      onClick={() => selCard && send({ type: "newSpecies", card: selCard.id, side })}
    >
      <b>+</b>
      <span>New species</span>
    </button>
  );
  const tags = (id: string) => (
    <>
      {s.order[s.first] === id && <span className="aop-tag aop-tag-first">First</span>}
      {statusOf(id) && <span className={`aop-tag${isActive(id) ? " aop-tag-now" : ""}`}>{statusOf(id)}</span>}
    </>
  );
  const playerVars = (id: string) => ({
    ["--pc" as string]: colorOf(id),
    ["--pc-ink" as string]: inkOn(colorOf(id)),
  });

  return (
    <div className={`aop aop-n${s.order.length}`} style={{ ["--aop-tint" as string]: TINT[s.climate] }}>
      <header className="aop-bar">
        <strong className="aop-round">{s.finalRound && !over ? "Final round" : `Round ${s.round}`}</strong>
        <ol className="aop-steps" aria-label="Phase">
          {over ? (
            <li className="is-on">Game over</li>
          ) : (
            STEPS.map(([p, label]) => (
              <li key={p} className={s.phase === p ? "is-on" : ""} aria-current={s.phase === p ? "step" : undefined}>
                {label}
              </li>
            ))
          )}
        </ol>
        <span className="aop-latest">{latest && names(latest.text)}</span>
        {!over && (
          <span
            className="aop-deck"
            title={`The round in which the draw deck runs out is the last. It holds ${s.deck.length} cards, and everyone draws 4 a round plus 1 per species.`}
          >
            <span className="aop-wide">
              {s.deck.length} card{s.deck.length === 1 ? "" : "s"} left ·{" "}
            </span>
            {roundsLeft(s)}
          </span>
        )}
        <GameMenu rules={<AopRules />} muted={muted} onToggleMute={toggleMute} />
      </header>

      <div className="aop-main" ref={board}>
        <div className="aop-opponents">
          {others.map((id) => {
            const p = s.players[id];
            return (
              <section key={id} className={`aop-player${isActive(id) ? " aop-active" : ""}`} style={playerVars(id)}>
                <header>
                  <strong>{nameOf(id)}</strong>
                  {tags(id)}
                  <span className="aop-cards" title={over ? undefined : "How much food they have banked is hidden until the end"}>
                    {over ? `${p.screen} food banked` : `${p.hand.length} card${p.hand.length === 1 ? "" : "s"}`}
                  </span>
                </header>
                <div className="aop-row">
                  {p.species.map((sp, si) => speciesBoard(id, sp, si))}
                  {ghostsOf(id)}
                  {!p.species.length && !ghostsOf(id).length && (
                    <p className="aop-none">No species. A new one arrives next round.</p>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        {me && my && (
          <section className={`aop-player aop-me${isActive(me) ? " aop-active" : ""}`} style={playerVars(me)}>
            <header>
              <strong>Your species</strong>
              {tags(me)}
              <span className="aop-cards" title="Every food your species eat is banked after feeding, and is worth 1 point at the end">
                {my.screen} food banked · <b>{myScore?.total === 1 ? "1 point" : `${myScore?.total ?? 0} points`}</b> so far
              </span>
            </header>
            <div className="aop-row">
              {myTurnToPlay && newSpecies("L")}
              {my.species.map((sp, si) => speciesBoard(me, sp, si))}
              {ghostsOf(me)}
              {!my.species.length && !ghostsOf(me).length && (
                <p className="aop-none">No species. A new one arrives next round.</p>
              )}
              {myTurnToPlay && newSpecies("R")}
            </div>
          </section>
        )}
      </div>

      <div className="aop-side">
        <ClimateBoard s={s} />
        <section className="aop-hole-wrap" aria-label="Watering Hole">
          <WateringHole food={s.wh} prev={fx.wh} />
          <div className="aop-food-cards">
            {(s.phase === "food" || s.phase === "play") && (
              <>
                {Array.from({ length: placed }, (_, i) => (
                  <span key={i} className="aop-mini aop-mini-back" aria-hidden />
                ))}
                <span>
                  {s.phase === "food" ? `${placed} of ${s.order.length} food cards placed` : "food cards, face-down"}
                </span>
              </>
            )}
            {(s.phase === "feed" || pausing || over) && s.revealed.length > 0 && (
              <>
                {s.revealed.map((r, i) => (
                  <span key={i} className={`aop-mini aop-${TRAITS[r.t].c}`} title={`${nameOf(r.by)}: ${TRAITS[r.t].n}`}>
                    {signed(TRAITS[r.t].f)}
                  </span>
                ))}
                <span>
                  = {signed(sum)}
                  {s.env && s.env.food !== 0 && `, ${s.env.label} ${signed(s.env.food)}`}
                </span>
              </>
            )}
          </div>
        </section>
        <section className="aop-log" aria-label="Game log">
          <h3>
            Log
            {s.log.length > LOG_SHORT && (
              <button type="button" className="btn btn-small" aria-expanded={allLog} onClick={() => setAllLog(!allLog)}>
                {allLog ? "Show less" : "Show all"}
              </button>
            )}
          </h3>
          <ol reversed>
            {[...s.log].reverse().slice(0, allLog ? undefined : LOG_SHORT).map((entry, i) => (
              <li key={i} className={entry.kind ? `aop-log-${entry.kind}` : ""}>
                {names(entry.text)}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className={`aop-dock${urgent ? " is-urgent" : ""}`}>
        <section className="aop-prompt" aria-live="polite">
          <div>
            <h2>{title}</h2>
            <p>{text}</p>
            {error && <p role="alert">{error}</p>}
          </div>
          {over ? (
            <button type="button" className="btn btn-primary" onClick={() => setShowResults(true)}>
              See results
            </button>
          ) : (
            <>
              {pausing && closedRecap === pauseKey && (
                <button type="button" className="btn" onClick={() => setClosedRecap("")}>
                  What happened?
                </button>
              )}
              {buttons}
            </>
          )}
        </section>
        {my && !over && (my.hand.length > 0 || (my.foodCard && !pausing && s.phase !== "feed")) && (
          <div className="aop-hand" role="group" aria-label={`Your hand · ${my.hand.length} card${my.hand.length === 1 ? "" : "s"}`}>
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
                    if (has) setMode({ ...picking, cards: picking.cards.filter((x) => x !== c.id) });
                    else if (picking.cards.length < picking.n) setMode({ ...picking, cards: [...picking.cards, c.id] });
                  } else setSel(sel === c.id ? null : c.id);
                }}
              />
            ))}
            {my.foodCard && s.phase !== "feed" && !pausing && (
              <div className="aop-own-food">
                Your food card
                <strong>
                  {TRAITS[my.foodCard.t].n} {signed(TRAITS[my.foodCard.t].f)}
                </strong>
                <WeatherIcons t={my.foodCard.t} />
              </div>
            )}
          </div>
        )}
      </div>

      <MomentStack moments={moments} />

      {pausing && closedRecap !== pauseKey && (
        <Dialog label={title} className="aop-recap" onClose={() => setClosedRecap(pauseKey)}>
          <RecapPanel s={s} me={me} names={names} nameOf={nameOf} />
          {me && iContinued && <p className="aop-recap-wait">{text}</p>}
          <div className="ui-dialog-actions">
            <button type="button" className="btn" onClick={() => setClosedRecap(pauseKey)}>
              Look at the board
            </button>
            {buttons}
          </div>
        </Dialog>
      )}

      {info && (
        <Dialog label={TRAITS[info].n} className="ui-confirm" onClose={() => setInfo(null)}>
          <h2>{TRAITS[info].n}</h2>
          <p>{TRAITS[info].d}</p>
          <div className="ui-dialog-actions">
            <button type="button" className="btn btn-primary" onClick={() => setInfo(null)}>
              Got it
            </button>
          </div>
        </Dialog>
      )}

      {dropping && (
        <Dialog label={`Remove ${dropping.name}`} className="ui-confirm" onClose={() => setDropping(null)}>
          <h2>
            Remove {dropping.name} from {dropping.from}?
          </h2>
          <p>The card is discarded and you can't get it back.</p>
          <div className="ui-dialog-actions">
            <button type="button" className="btn" onClick={() => setDropping(null)}>
              Keep it
            </button>
            <button
              type="button"
              className="btn btn-danger-solid"
              disabled={!ready}
              onClick={() => {
                setDropping(null);
                send({ type: "drop", species: dropping.species, trait: dropping.trait });
              }}
            >
              Remove trait
            </button>
          </div>
        </Dialog>
      )}

      {over && result && showResults && (
        <ResultsDialog
          title={title}
          subtitle="One point for each food eaten, surviving Population and trait."
          me={me}
          columns={["Food", "Population", "Traits"]}
          rows={result.map((r) => ({
            id: r.id,
            name: nameOf(r.id),
            rank: r.rank,
            color: colorOf(r.id),
            total: r.total,
            cells: [r.food, r.pop, r.traits],
          }))}
          onClose={() => setShowResults(false)}
        />
      )}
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

// How much longer the game goes on. It ends with the round in which the draw deck runs out, so
// this is the cards left over what everyone draws each round.
export function roundsLeft(s: AopState): string {
  if (s.finalRound) return "Last round";
  if (s.endNext) return "Next round is the last";
  const each = s.order.reduce((n, id) => n + 4 + Math.max(1, s.players[id].species.length), 0);
  const n = Math.max(1, Math.ceil(s.deck.length / each));
  return `about ${n} more round${n === 1 ? "" : "s"}`;
}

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
    const lost = env.losses.reduce((n, l) => n + l.lost, 0);
    // One entry per species: Wildfire and the weather can both hit the same one.
    const hits = (id: string) => {
      const out: { name: string; lost: number; why: string[]; dead: boolean }[] = [];
      for (const l of env.losses.filter((x) => x.owner === id)) {
        const seen = out.find((x) => x.name === l.name);
        if (seen) {
          seen.lost += l.lost;
          seen.why.push(l.why);
        } else
          out.push({ name: l.name, lost: l.lost, why: [l.why], dead: s.fallen.some((f) => f.owner === id && f.name === l.name) });
      }
      return out;
    };
    const hit = [...s.order].sort((a, b) => Number(b === me) - Number(a === me)).filter((id) => hits(id).length > 0);
    return (
      <section>
        <h2>The climate step</h2>
        <dl className="aop-facts">
          <div>
            <dt>Climate</dt>
            <dd>
              {env.to === env.from ? `Stays ${ZONES[env.to].n}` : `${ZONES[env.from].n} → ${ZONES[env.to].n}`}
            </dd>
          </div>
          <div>
            <dt>Watering Hole</dt>
            <dd>{env.added ? `${s.wh - env.added} → ${s.wh}` : `Stays at ${s.wh}`}</dd>
          </div>
          <div className={lost ? "is-bad" : ""}>
            <dt>Population lost</dt>
            <dd>
              {lost || "None"}
              {s.fallen.length > 0 && ` (${s.fallen.length} extinct)`}
            </dd>
          </div>
        </dl>
        {env.event && (
          <p className="aop-recap-event">
            <strong>
              <span aria-hidden>{EVENT_ICON[env.event]}</span> {EVENTS[env.event].n}
            </strong>{" "}
            {EVENTS[env.event].d}
          </p>
        )}
        {hit.length > 0 && (
          <ul className="aop-hits">
            {hit.map((id) => (
              <li key={id} style={{ ["--pc" as string]: playerColor(s.order.indexOf(id)) }}>
                <strong>{id === me ? "You" : nameOf(id)}</strong>
                {hits(id).map((h) => (
                  <span key={h.name} className={h.dead ? "is-dead" : ""} title={h.why.join(", ")}>
                    {h.name} −{h.lost}
                    {h.dead && ", extinct"}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        )}
        <p className="aop-recap-why">
          Food cards: {env.suns} ☀ and {env.snows} ❄{env.suns === env.snows && ", a tie"}, {signed(env.cards)} plant food.
          {env.food !== 0 && ` ${env.label}: ${signed(env.food)} plant food.`}
          {s.pendingFood !== 0 && ` ${signed(s.pendingFood)} plant food arrives after feeding.`}
        </p>
      </section>
    );
  }
  if ((s.phase === "results" || s.phase === "over") && s.recap) {
    const recap = s.recap;
    return (
      <section>
        <h2>Round {s.round} results</h2>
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
                      <strong>+{recap.banked[id] ?? 0} food</strong> banked, worth 1 point each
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

// The page is tinted by the climate, from icy blue to scorched orange.
const TINT = ["#9fcdf299", "#b6d9f377", "#cfe5f355", "#dfece633", "#00000000", "#f6dfae33", "#f3c78f55", "#eeb07477", "#e98a5599"];

// The Climate Board: nine zones from Ice Age to Scorching, the marker, and the two events.
// When the climate moves, the marker (the current zone's dark plate) slides from the old
// zone to the new one.
export function ClimateBoard({ s }: { s: AopState }) {
  const listRef = useRef<HTMLOListElement>(null);
  const lastTop = useRef<number | null>(null);
  useLayoutEffect(() => {
    const li = listRef.current?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!li) return;
    const top = li.offsetTop;
    const from = lastTop.current;
    lastTop.current = top;
    if (from === null || from === top || typeof li.animate !== "function") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timing = { duration: 750, easing: "cubic-bezier(0.5, 0, 0.2, 1.15)" };
    const plate: KeyframeAnimationOptions = { ...timing, pseudoElement: "::before" };
    li.animate([{ transform: `translateY(${from - top}px)` }, { transform: "none" }], plate);
    // Dark text until the plate arrives under it.
    const ink = getComputedStyle(li).getPropertyValue("--ink").trim() || "#2c1c0e";
    li.animate([{ color: ink }, { color: ink, offset: 0.7 }, { color: "#fff" }], timing);
  }, [s.climate]);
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
          <span className="muted">
            Last: {env.suns}☀ {env.snows}❄
            {env.event && ` · ${EVENTS[env.event].n}`}
          </span>
        )}
      </div>
      <ol ref={listRef} className="aop-zones">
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
              <span>{z.kind ? `−${z.loss} Pop, ${sizes}` : ""}</span>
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
    <div className="aop-rules">
      <h2>Evolution rules</h2>
      <p>
        Score the most points: <strong>1 per food</strong> your species ate,{" "}
        <strong>1 per Population</strong> of your surviving species and{" "}
        <strong>1 per trait</strong> on them. Ties go to the most trait points,
        then Population.
      </p>
      <p>
        <strong>How long it lasts:</strong> until the draw deck runs out. The round when that happens is the last, so
        the more species there are, the sooner the game ends. The bar at the top shows about how many rounds are left.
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
        had. Food they ate is banked: it's worth 1 point each at the end, and other players can't see how much you have. Leftover plant food stays at the Watering Hole. If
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
    </div>
  );
}
