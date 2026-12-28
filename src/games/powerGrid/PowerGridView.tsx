import { useEffect, useRef, useState } from "react";
import { GameRecord } from "../../types";
import { Moment, MomentStack, newEntries, useMoments, useStateChange } from "../../ui/Moments";
import { ResultsDialog, useResults } from "../../ui/Results";
import { GameMenu } from "../../ui/shell";
import { WaitingRoom } from "../../ui/WaitingRoom";
import { GameViewProps } from "../types";
import { AuctionPanel } from "./AuctionPanel";
import { BuyResourcesPanel } from "./BuyResourcesPanel";
import { CoinIcon } from "./icons";
import { bestPowering } from "./income";
import { IncomePlanner } from "./IncomePlanner";
import { CITIES, cityName } from "./map/map";
import { plantData, storedTotal } from "./plants";
import { PlantCard, PlantTag } from "./PlantCard";
import { PlayersPanel } from "./PlayersPanel";
import "./powerGrid.css";
import { PowerGridMap } from "./PowerGridMap";
import { PowerGridRules } from "./PowerGridRules";
import { RecentLog } from "./RecentLog";
import { ResourceMarket } from "./ResourceMarket";
import {
  buildCost,
  housesAllowed,
  MIN_PLAYERS,
  ownedCities,
  payout,
} from "./rules";
import { StatusBanner } from "./StatusBanner";
import { statusText } from "./statusText";
import { PowerGridAction, PowerGridState } from "./types";
import { usePowerGridSounds } from "./usePowerGridSounds";

// Six colours that stay distinct for most colour-blind players.
export const PLAYER_COLORS = [
  "#2563eb",
  "#dc2626",
  "#16a34a",
  "#d97706",
  "#7c3aed",
  "#db2777",
];

export function PowerGridView({
  game: rawGame,
  playerId,
  onAction,
}: GameViewProps) {
  // The registry stores every game's state as unknown; this game's reducer owns the shape.
  const game = rawGame as GameRecord<PowerGridState>;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { muted, toggleMute } = usePowerGridSounds(game.state, playerId);

  async function send(action: PowerGridAction) {
    setBusy(true);
    setError(null);
    try {
      await onAction(action);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const colorOf = (pid: string) =>
    PLAYER_COLORS[
      Math.max(
        0,
        game.players.findIndex((p) => p.id === pid),
      ) % PLAYER_COLORS.length
    ];
  const nameOf = (pid: string) =>
    game.players.find((p) => p.id === pid)?.name ?? pid;

  if (game.status === "waiting" || !game.state) {
    return (
      <WaitingRoom
        game={game}
        playerId={playerId}
        title="Power Grid"
        about="Buy power plants, fuel them, and connect cities across Germany. Whoever can power the most cities at the end wins."
        minPlayers={MIN_PLAYERS}
        rules={<PowerGridRules />}
        busy={busy}
        error={error}
        onStart={() => send({ type: "start" })}
      />
    );
  }

  return (
    <PlayingBoard
      game={game}
      s={game.state}
      me={playerId}
      busy={busy}
      error={error}
      send={send}
      colorOf={colorOf}
      nameOf={nameOf}
      muted={muted}
      toggleMute={toggleMute}
    />
  );
}

interface PlayingBoardProps {
  game: GameRecord<PowerGridState>;
  s: PowerGridState;
  me: string;
  busy: boolean;
  error: string | null;
  send: (action: PowerGridAction) => Promise<void>;
  colorOf: (pid: string) => string;
  nameOf: (pid: string) => string;
  muted: boolean;
  toggleMute: () => void;
}

function PlayingBoard({
  game,
  s,
  me,
  busy,
  error,
  send,
  colorOf,
  nameOf,
  muted,
  toggleMute,
}: PlayingBoardProps) {
  const [buildPick, setBuildPick] = useState("");
  // The player's own override of the plants to run, tied to the turn it was made in.
  const [runPick, setRunPick] = useState<{
    key: string;
    plants: number[];
  } | null>(null);
  const autoSent = useRef("");
  const { moments, push } = useMoments();
  const [showResults, setShowResults] = useResults(s.results !== null, 900);
  const isPlaying = game.status === "started";

  useStateChange(s, (prev, next) => {
    // The log names the player, so its lines read as they are.
    const news: Moment[] = newEntries(prev.log, next.log)
      .filter((l) => (l.by ? l.by !== me && !/can't outbid|leaves the auction|must scrap/.test(l.text) : /Step [23]|final round/.test(l.text)))
      .map((l) => ({ text: l.text, color: l.by ? colorOf(l.by) : undefined }));
    const now = statusText(next, me, nameOf, isPlaying);
    const was = statusText(prev, me, nameOf, isPlaying);
    if (now.yourTurn && (!was.yourTurn || prev.phase !== next.phase)) news.push({ text: now.title, tone: "turn" });
    push(...news);
  });

  const seated = s.order.includes(me);
  const playing = game.status === "started";
  const myTurn = playing && s.current === me && s.pendingScrap === null;
  const myMoney = s.money[me] ?? 0;
  const myOwned = s.plants[me] ?? [];
  const myCities = ownedCities(s, me);
  const row = s.step === 3 ? s.market : s.market.slice(0, 4);
  const future = s.step === 3 ? [] : s.market.slice(4);
  const canNominate = myTurn && s.phase === "auction" && s.auction === null;
  const houseCap = housesAllowed(s.step);

  const canBuildHere = (cityId: string) =>
    myTurn &&
    s.phase === "build" &&
    !(s.houses[cityId] ?? []).includes(me) &&
    (s.houses[cityId] ?? []).length < houseCap &&
    buildCost(s, me, cityId) <= myMoney;

  const buildOptions = CITIES.filter((c) => canBuildHere(c.id))
    .map((c) => ({ id: c.id, cost: buildCost(s, me, c.id) }))
    .sort((a, b) => a.cost - b.cost);
  const pick =
    buildPick && buildOptions.some((o) => o.id === buildPick)
      ? buildPick
      : (buildOptions[0]?.id ?? "");

  const runnable = myOwned
    .filter((op) => storedTotal(op.stored) >= plantData(op.number).inputs)
    .map((op) => op.number);
  const turnKey = `${s.round}:${s.phase}:${s.current ?? ""}`;
  // Plants start selected as the best set. Tapping a card overrides it for this turn.
  const wanted =
    runPick && runPick.key === turnKey
      ? runPick.plants
      : bestPowering(s, me).plants;
  const runSelected = wanted.filter((n) => runnable.includes(n));
  const runCities = runSelected.reduce(
    (sum, n) => sum + plantData(n).cities,
    0,
  );
  const runPowered = Math.min(runCities, myCities.length);

  // Skip steps with nothing to decide: no runnable plant, or no city you can afford.
  const autoPower =
    myTurn && s.phase === "bureaucracy" && runnable.length === 0;
  const autoDone = myTurn && s.phase === "build" && buildOptions.length === 0;
  useEffect(() => {
    if (busy || (!autoPower && !autoDone)) return;
    if (autoSent.current === turnKey) return;
    autoSent.current = turnKey;
    void send(
      autoPower ? { type: "power", plants: [] } : { type: "doneBuild" },
    );
    // send is recreated every render. The ref guard makes this fire once per turn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPower, autoDone, busy, turnKey]);

  // The primary action for the current phase lives in the banner. The auction and resource
  // panels carry their own buttons, so the banner stays empty there.
  const bannerActions =
    myTurn && s.phase === "build" ? (
      <button
        className="btn btn-primary"
        disabled={busy}
        onClick={() => send({ type: "doneBuild" })}
      >
        Done building
      </button>
    ) : myTurn && s.phase === "bureaucracy" ? (
      <button
        className="btn btn-primary"
        disabled={busy}
        onClick={() => {
          send({ type: "power", plants: runSelected });
          setRunPick(null);
        }}
      >
        Power {runPowered === 0 ? "no cities" : `${runPowered} ${runPowered === 1 ? "city" : "cities"}`}
        {!s.finalRound && (
          <>
            {" "}
            for <CoinIcon size={18} /> {payout(runPowered)}
          </>
        )}
      </button>
    ) : null;

  const market = (
    <section className="pg-market" aria-label="Power plant market">
      <h3>
        Plants for sale <small>{s.step === 3 ? "All six can be auctioned" : "The faded row comes later"}</small>
      </h3>
      <div className="pg-market-row">
        {row.map((n) => (
          <PlantCard
            key={n}
            n={n}
            size="sm"
            row="current"
            discounted={s.discount === n}
            minBid={s.discount === n ? 1 : n}
            disabled={!canNominate || busy || myMoney < (s.discount === n ? 1 : n)}
            onClick={canNominate ? () => send({ type: "nominate", plant: n }) : undefined}
            title={canNominate ? `Auction plant ${n}` : undefined}
          />
        ))}
        {future.map((n) => (
          <PlantCard key={n} n={n} size="sm" row="future" />
        ))}
      </div>
    </section>
  );
  const bidding = s.auction !== null || s.pendingScrap !== null;
  const auctionPanel = playing && seated && (
    <AuctionPanel state={s} me={me} colorOf={colorOf} nameOf={nameOf} busy={busy} send={send} />
  );

  // Your own plants as full cards, except where another panel already shows them that way.
  const plantsShown =
    s.pendingScrap === me || (myTurn && (s.phase === "resources" || (s.phase === "bureaucracy" && !autoPower)));
  const myPlants = seated && playing && myOwned.length > 0 && !plantsShown && (
    <section className="pg-panel" aria-label="Your plants">
      <h3>Your plants</h3>
      <div className="pg-market-row">
        {myOwned.map((op) => (
          <PlantCard key={op.number} n={op.number} size="sm" stored={storedTotal(op.stored)} />
        ))}
      </div>
    </section>
  );

  return (
    <div className={`pg${myTurn && s.phase === "build" ? " is-build" : ""}`}>
      <header className="pg-top">
        <PlayersPanel state={s} me={me} nameOf={nameOf} colorOf={colorOf} />
        <div className="pg-round">
          <GameMenu rules={<PowerGridRules />} muted={muted} onToggleMute={toggleMute} />
          <span>
            Round {s.round}
            <br />
            Step {s.step}
          </span>
        </div>
      </header>

      <section className="pg-map" aria-label="Map and resource market">
        <div className="pg-board-wrap">
          <PowerGridMap
            state={s}
            me={me}
            colorOf={colorOf}
            nameOf={nameOf}
            canBuild={canBuildHere}
            onBuild={(id) => send({ type: "buildCity", city: id })}
            busy={busy}
          />
        </div>
        <ResourceMarket spaces={s.resourceSpaces} supply={s.supply} />
      </section>

      <aside className="pg-side">
        <StatusBanner state={s} me={me} playing={playing} nameOf={nameOf} colorOf={colorOf}>
          {s.results ? (
            <button className="btn btn-primary" onClick={() => setShowResults(true)}>
              See results
            </button>
          ) : (
            bannerActions
          )}
        </StatusBanner>
        {error && <p role="alert">{error}</p>}

        {bidding && auctionPanel}
        {s.phase === "auction" && !s.results && market}
        {!bidding && auctionPanel}
        {s.phase === "auction" && myPlants}

        {playing && seated && (
          <>
            <BuyResourcesPanel state={s} me={me} busy={busy} send={send} />

            {myTurn && s.phase === "build" && (
              <section className="pg-panel">
                {autoDone ? (
                  <p>You can't afford any city right now, so your build turn ends by itself.</p>
                ) : (
                  <details className="pg-pick">
                    <summary>Or pick from a list</summary>
                    <div className="pg-cities">
                      {buildOptions.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          className="btn btn-small"
                          aria-pressed={o.id === pick}
                          onClick={() => setBuildPick(o.id)}
                        >
                          {cityName(o.id)} <b>{o.cost}</b>
                        </button>
                      ))}
                    </div>
                    <button className="btn" disabled={busy || !pick} onClick={() => send({ type: "buildCity", city: pick })}>
                      Build in {cityName(pick)} for {buildOptions.find((o) => o.id === pick)?.cost}
                    </button>
                  </details>
                )}
              </section>
            )}

            {myTurn && s.phase === "bureaucracy" && (
              <section className="pg-panel">
                {autoPower ? (
                  <p>
                    {myOwned.length === 0
                      ? "You have no plants to run, so this step is skipped."
                      : "None of your plants has enough tokens to run, so this step is skipped."}
                  </p>
                ) : (
                  <>
                    <p>
                      Your best plants are chosen; click one to change it. They power <strong>{runPowered}</strong> of your{" "}
                      {myCities.length} cities.
                    </p>
                    <div className="pg-market-row">
                      {myOwned.map((op) => {
                        const ok = runnable.includes(op.number);
                        const on = runSelected.includes(op.number);
                        return (
                          <PlantCard
                            key={op.number}
                            n={op.number}
                            size="sm"
                            stored={storedTotal(op.stored)}
                            selected={on}
                            disabled={!ok || busy}
                            onClick={() =>
                              setRunPick({
                                key: turnKey,
                                plants: on ? runSelected.filter((n) => n !== op.number) : [...runSelected, op.number],
                              })
                            }
                            title={ok ? `Run plant ${op.number}` : `Plant ${op.number} needs more tokens`}
                          />
                        );
                      })}
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        )}

        {s.phase !== "auction" && myPlants}
        {s.phase !== "auction" && !s.results && (
          <details className="pg-more">
            <summary>
              Plant market
              <span className="pg-tags">
                {row.map((n) => (
                  <PlantTag key={n} n={n} />
                ))}
              </span>
            </summary>
            {market}
          </details>
        )}
        {seated && (
          <details className="pg-more">
            <summary>What cities pay</summary>
            <IncomePlanner state={s} pid={me} chartOnly />
          </details>
        )}
        <RecentLog log={s.log} limit={8} colorOf={colorOf} />
      </aside>

      <MomentStack moments={moments} />

      {s.results && showResults && (
        <ResultsDialog
          title={
            s.results.winners.length > 1
              ? `${s.results.winners.map(nameOf).join(" and ")} tie!`
              : s.results.winners[0] === me
                ? "You win!"
                : `${nameOf(s.results.winners[0])} wins!`
          }
          subtitle="Most cities powered in the last round wins. Coins break ties."
          me={me}
          columns={["Cities owned", "Coins"]}
          totalLabel="Powered"
          rows={s.results.scores.map((sc) => ({
            id: sc.id,
            name: nameOf(sc.id),
            rank: s.results!.winners.includes(sc.id)
              ? 1
              : 1 + s.results!.scores.filter((o) => o.capacity > sc.capacity || (o.capacity === sc.capacity && o.money > sc.money)).length,
            color: colorOf(sc.id),
            total: sc.capacity,
            cells: [sc.cities, sc.money],
          }))}
          onClose={() => setShowResults(false)}
        />
      )}
    </div>
  );
}
