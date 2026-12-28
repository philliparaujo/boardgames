import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Moment, MomentStack, newEntries, useMoments, useStateChange } from "../../ui/Moments";
import { ResultsDialog, useResults } from "../../ui/Results";
import { GameMenu } from "../../ui/shell";
import { WaitingRoom } from "../../ui/WaitingRoom";
import { GameViewProps } from "../types";
import { cityLabel, ROUTES, RouteData } from "./map/europe";
import { TICKETS } from "./map/tickets";
import { CityMark, ROUTE_FILL, routeNeeds, TicketToRideBoard } from "./TicketToRideBoard";
import {
  CardFace,
  cardName,
  completedTickets,
  FinalTickets,
  Hand,
  PaymentPreview,
  PlayerFocus,
  playerColor,
  PlayerStrip,
  Swatch,
  TicketHover,
  TicketList,
  TicketOfferPanel,
  winners,
} from "./TicketToRidePanels";
import "./ticketToRide.css";
import { CardColor, TTRState, TrainColor } from "./types";
import { cardLabel, describeCards } from "./deck";
import { RulesPanel } from "./RulesPanel";
import * as rules from "./rules";
import { routeBlockReason } from "./rules";
import { routePoints } from "./scoring";
import {
  countOf,
  grayRouteColors,
  routePayment,
  stationColors,
  stationPayment,
  tunnelPayment,
} from "./payment";
import { isMuted, playSound, setMuted, soundsForChange, unlockAudio } from "./sounds";

const NONE = new Set<string>();

interface Recent {
  routeId?: string;
  city?: string;
  slots: number[];
  key: number;
}

const isUp = (st: TTRState, playerId: string) => st.phase === "playing" && st.order[st.current] === playerId;

// The cards a player just drew. On your turn the hand only grows by drawing, except when a
// tunnel is given up and its cards come back.
function cardsDrawn(prev: TTRState, next: TTRState, playerId: string): CardColor[] {
  const [before, after] = [prev.hands[playerId] ?? [], next.hands[playerId] ?? []];
  if (!isUp(prev, playerId) || prev.pendingTunnel || after.length <= before.length) return [];
  const gained = [...after];
  for (const c of before) {
    const i = gained.indexOf(c);
    if (i !== -1) gained.splice(i, 1);
  }
  return gained;
}

export function TicketToRideView({ game, playerId, onAction }: GameViewProps) {
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [grayColor, setGrayColor] = useState<TrainColor | null>(null);
  const [stationMode, setStationMode] = useState(false);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  // undefined = automatic choice; null = pay with rainbows only.
  const [stationColor, setStationColor] = useState<TrainColor | null | undefined>(undefined);
  const [keepIds, setKeepIds] = useState<number[]>([]);
  // Ticket hovered (or tapped) in a ticket list; its endpoints are highlighted on the map.
  const [hoveredTicket, setHoveredTicket] = useState<number | null>(null);
  const highlightTicket = hoveredTicket !== null ? TICKETS[hoveredTicket] ?? null : null;
  const ticketHover: TicketHover = { active: hoveredTicket, set: setHoveredTicket };
  // Player hovered in the player strip; their pieces are highlighted on the map.
  const [focusedPlayer, setFocusedPlayer] = useState<string | null>(null);
  const playerFocus: PlayerFocus = { active: focusedPlayer, set: setFocusedPlayer };
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [muted, setMutedState] = useState(isMuted);
  const [recent, setRecent] = useState<Recent | null>(null);
  // Cards I drew this turn, marked in the hand so a blind draw's color is obvious.
  const [drawnCards, setDrawnCards] = useState<CardColor[]>([]);

  // Audio can only start after a user gesture; unlock it on the first click or key.
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // For changes between snapshots (yours and other players' moves): play sounds and
  // briefly highlight the newest route, station and face-up cards. The first snapshot
  // after loading is silent.
  const prevState = useRef<TTRState | null>(null);
  useEffect(() => {
    const next = (game.state as TTRState | undefined) ?? null;
    const prev = prevState.current;
    prevState.current = next;
    if (!prev || !next) return;
    soundsForChange(prev, next, playerId).forEach((name, i) => playSound(name, i * 0.45));

    const routeId = Object.keys(next.owners ?? {}).find((id) => !prev.owners?.[id]);
    const city = Object.keys(next.stations ?? {}).find((c) => !prev.stations?.[c]);
    const slots = (next.faceUp ?? [])
      .map((card, i) => (prev.faceUp?.[i] !== card ? i : -1))
      .filter((i) => i >= 0);
    if (routeId || city || slots.length) {
      setRecent((r) => ({ routeId, city, slots, key: (r?.key ?? 0) + 1 }));
    }

    const gained = cardsDrawn(prev, next, playerId);
    if (gained.length) setDrawnCards((d) => (prev.drawnThisTurn > 0 ? [...d, ...gained] : gained));
    else if (isUp(next, playerId) && !isUp(prev, playerId)) setDrawnCards([]);
  }, [game.state, playerId]);

  const toggleMute = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };

  const names = Object.fromEntries(game.players.map((p) => [p.id, p.name]));
  const nameOf = (id: string | null) => (id ? names[id] ?? id : "");

  // Runs an action and shows any rejection from the reducer.
  const run = async (action: unknown, after?: () => void) => {
    setError(null);
    setBusy(true);
    try {
      await onAction(action);
      after?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const s = (game.state as TTRState | undefined) ?? null;
  const myHand = s?.hands?.[playerId] ?? [];
  const phase = s?.phase;
  const myOffer = s?.offers?.[playerId];
  const currentId = s ? s.order[s.current] : null;
  const isMyTurn = phase === "playing" && currentId === playerId && !myOffer;

  // Stable callbacks so the memoized map tracks don't re-render on every hover.
  const latest = useRef({ s, myHand, isMyTurn, grayColor });
  latest.current = { s, myHand, isMyTurn, grayColor };
  const buildStatus = useCallback(
    (route: RouteData) => {
      const { s, myHand, isMyTurn, grayColor } = latest.current;
      if (!s) return "";
      const blocked = routeBlockReason(s, playerId, route);
      if (blocked) return blocked;
      if (!isMyTurn) return "Buildable (not your turn)";
      return routePayment(myHand, route, grayColor) ? "Buildable" : "Not enough matching cards";
    },
    [playerId],
  );
  // Which open routes could be claimed this second, and which never can be.
  const { claimable, closed } = useMemo(() => {
    const claimable = new Set<string>();
    const closed = new Set<string>();
    if (!s || phase !== "playing") return { claimable, closed };
    const canClaim = isMyTurn && !s.drawnThisTurn && !s.pendingTunnel;
    for (const route of ROUTES) {
      if (s.owners[route.id]) continue;
      if (routeBlockReason(s, playerId, route)) closed.add(route.id);
      else if (canClaim && routePayment(s.hands[playerId] ?? [], route, null)) claimable.add(route.id);
    }
    return { claimable, closed };
  }, [s, phase, isMyTurn, playerId]);
  const myCompleted = useMemo(
    () => (s ? completedTickets(s, playerId) : new Set<number>()),
    [s, playerId],
  );

  const { moments, push } = useMoments({ replace: true });
  const [showResults, setShowResults] = useResults(phase === "finished" && !!s?.results, 1200);
  useStateChange(s ?? undefined, (prev, next) => {
    const news: Moment[] = [];
    const gained = cardsDrawn(prev, next, playerId);
    if (gained.length)
      news.push({ text: `You drew ${describeCards(gained)}`, color: gained[0] === "loco" ? undefined : ROUTE_FILL[gained[0]] });
    for (const l of newEntries(prev.log, next.log)) {
      if (/^Last round!/.test(l.text)) news.push({ text: "Last round!", detail: "Everyone gets one more turn.", tone: "bad" });
      else if (/^Tunnel at/.test(l.text)) news.push({ text: l.text });
      else if (l.by && l.by !== playerId)
        news.push({
          text: `${nameOf(l.by)} ${l.text}`,
          detail: l.cards?.length ? `Paid ${describeCards(l.cards)}` : undefined,
          color: playerColor(next, l.by),
        });
    }
    const before = completedTickets(prev, playerId);
    completedTickets(next, playerId).forEach((id) => {
      const t = TICKETS[id];
      // Keeping a ticket that is already connected isn't news worth a second callout.
      if (t && !before.has(id) && prev.tickets[playerId]?.includes(id))
        news.push({ text: `Connected: ${cityLabel(t.from)} – ${cityLabel(t.to)}`, detail: `+${t.points} points`, tone: "good" });
    });
    if (isUp(next, playerId) && !isUp(prev, playerId)) news.push({ text: "Your turn", tone: "turn" });
    push(...news);
  });

  // Station picking only makes sense on your own turn; leave it when the turn passes.
  useEffect(() => {
    if (!isMyTurn) {
      setStationMode(false);
      setSelectedCity(null);
    }
  }, [isMyTurn]);
  const onSelectRoute = useCallback((id: string) => {
    setSelectedRouteId(id);
    setStationMode(false);
    setSelectedCity(null);
    setError(null);
  }, []);
  const onSelectCity = useCallback((city: string) => {
    setSelectedCity(city);
    setError(null);
  }, []);

  if (game.status === "waiting" || !s) {
    return (
      <WaitingRoom
        game={game}
        playerId={playerId}
        title="Ticket to Ride: Europe"
        about="Collect train cards, claim routes across Europe, and connect the cities on your secret tickets."
        minPlayers={2}
        rules={<RulesPanel />}
        busy={busy}
        error={error}
        onStart={() => run({ type: "start" })}
      />
    );
  }

  const selectedRoute = ROUTES.find((r) => r.id === selectedRouteId) ?? null;
  const drawn = isMyTurn ? s.drawnThisTurn ?? 0 : 0;
  // A tunnel claim waiting for its player to pay the extra cards or give up.
  const tunnel = s.pendingTunnel ?? null;
  const myTunnel = tunnel && tunnel.playerId === playerId ? tunnel : null;
  const tunnelRoute = tunnel ? ROUTES.find((r) => r.id === tunnel.routeId) ?? null : null;
  const tunnelPay = myTunnel ? tunnelPayment(myHand, myTunnel.payColor, myTunnel.extra) : null;
  const mayPass = isMyTurn && canPassSafe(s, playerId);

  // Why the turn actions are unavailable, shown on the disabled buttons.
  const turnBlock: string | null =
    phase === "finished"
      ? "The game is over."
      : myOffer
        ? "Choose your tickets first."
        : phase === "setup"
          ? "Waiting for the other players to choose tickets."
          : !isMyTurn
            ? `Waiting for ${nameOf(currentId)}.`
            : myTunnel
              ? "Pay for the tunnel or give it up first."
              : null;
  const afterDrawBlock = drawn > 0 ? "You've started drawing cards; take one more card." : null;

  const toggleKeep = (id: number) =>
    setKeepIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const keepTickets = () => run({ type: "keepTickets", ids: keepIds }, () => setKeepIds([]));

  // Stations
  const ownedStations = Object.values(s.stations).filter((o) => o === playerId).length;
  const stationCost = ownedStations + 1;
  const stationBlock =
    turnBlock ?? afterDrawBlock ?? (ownedStations >= 3 ? "You've built all 3 stations." : null);
  const stationChoices = stationColors(myHand, stationCost);
  const chosenStationColor =
    stationColor !== undefined && stationChoices.includes(stationColor)
      ? stationColor
      : stationChoices[0];
  const stationPay =
    chosenStationColor === undefined ? null : stationPayment(myHand, stationCost, chosenStationColor);
  const placeStation = () => {
    if (!selectedCity) return;
    if (!stationPay) {
      setError(`You need ${stationCost} matching card(s) for a station.`);
      return;
    }
    run({ type: "placeStation", city: selectedCity, payment: stationPay }, () => {
      setSelectedCity(null);
      setStationMode(false);
    });
  };

  // Routes
  const grayChoices = selectedRoute?.color === "gray" ? grayRouteColors(myHand, selectedRoute) : [];
  const payment = selectedRoute ? routePayment(myHand, selectedRoute, grayColor) : null;
  const payColor = payment?.find((c) => c !== "loco") as TrainColor | undefined;
  const routeBlock = selectedRoute
    ? turnBlock ??
      afterDrawBlock ??
      routeBlockReason(s, playerId, selectedRoute) ??
      (payment ? null : "Not enough matching cards in your hand.")
    : null;
  const claim = (route: RouteData) => {
    if (!payment) {
      setError("You don't have enough matching cards for this route.");
      return;
    }
    run({ type: "claimRoute", routeId: route.id, payment }, () => setSelectedRouteId(null));
  };

  // Turn banner
  const winnerIds = phase === "finished" ? winners(s) : [];
  const turnColor = currentId ? playerColor(s, currentId) : undefined;
  const turnTitle =
    phase === "finished"
      ? "Game over"
      : phase === "setup"
        ? myOffer
          ? "Choose your tickets"
          : "Waiting for others"
        : myOffer
          ? "Choose your tickets"
        : isMyTurn
          ? "Your turn"
          : `${nameOf(currentId)}'s turn`;
  const turnHint =
    phase === "finished"
      ? winnerIds.length
        ? `${winnerIds.map(nameOf).join(" & ")} win${winnerIds.length > 1 ? "" : "s"} with ${s.results?.[winnerIds[0]]?.total ?? 0} points.`
        : "Final scores are in."
      : phase === "setup"
        ? myOffer
          ? `Keep at least ${myOffer.min} destination tickets.`
          : "Other players are still choosing tickets."
        : myOffer
          ? `Keep at least ${myOffer.min}. The rest go back.`
          : myTunnel
            ? `Tunnel! Pay ${myTunnel.extra} more card${myTunnel.extra === 1 ? "" : "s"} or give it up.`
          : tunnel && tunnelRoute
            ? `${nameOf(tunnel.playerId)} is deciding on the ${cityLabel(tunnelRoute.from)}–${cityLabel(tunnelRoute.to)} tunnel.`
          : mayPass
            ? "No legal move is left: you may pass."
          : isMyTurn
            ? drawn > 0
              ? "Take 1 more card (no face-up rainbow)."
              : claimable.size > 0
                ? "Draw 2 cards, or claim a route."
                : "Draw 2 cards, take new tickets, or build a station."
            : "Watch the map for their move.";

  const colorChoice = <T extends TrainColor | null>(
    choices: T[],
    value: T | undefined,
    onPick: (c: T) => void,
  ) => (
    <div className="ttr-choices" role="group" aria-label="Pay with color">
      {choices.map((c) => (
        <button
          key={c ?? "loco"}
          type="button"
          className="btn btn-small"
          aria-pressed={c === value}
          onClick={() => onPick(c)}
          title={c ? cardName(c) : "Rainbows only"}
          aria-label={c ? `${cardName(c)}, you have ${countOf(myHand, c)}` : "Rainbows only"}
        >
          <Swatch card={c ?? "loco"} />
          {countOf(myHand, c ?? "loco")}
        </button>
      ))}
    </div>
  );

  const recentSlots = recent?.slots ?? [];
  const log = s.log.slice(-4).reverse();
  const myTickets = s.tickets[playerId] ?? [];
  const seated = s.order.includes(playerId);

  // Stars on the map for the cities you're trying to reach.
  const marks: Record<string, CityMark> = {};
  const mark = (id: number, m: CityMark) => {
    const t = TICKETS[id];
    if (t) for (const c of [t.from, t.to]) if (marks[c] !== "open" && marks[c] !== "offer") marks[c] = m;
  };
  if (phase !== "finished") {
    myOffer?.ids.forEach((id) => mark(id, "offer"));
    myTickets.forEach((id) => mark(id, myCompleted.has(id) ? "done" : "open"));
  }

  // The cards the move being planned would take from your hand.
  const using = myTunnel ? tunnelPay : stationMode ? stationPay : selectedRoute ? payment : null;
  // Planning a route or station replaces the draw cards, unless you're halfway through drawing.
  const planning = !!selectedRoute || stationMode;

  const actions = (
    <section className="ttr-panel ttr-actions" aria-label="Turn actions">
      {myTunnel ? (
        <div className="ttr-plan">
          <h3>Tunnel{tunnelRoute && `: ${cityLabel(tunnelRoute.from)} – ${cityLabel(tunnelRoute.to)}`}</h3>
          <div className="ttr-revealed">
            {myTunnel.revealed.map((c, i) => (
              <CardFace key={i} card={c} />
            ))}
            <p>
              Costs {myTunnel.extra} more{" "}
              {myTunnel.payColor === "loco" ? "rainbow" : `${myTunnel.payColor} or rainbow`}{" "}
              {myTunnel.extra === 1 ? "card" : "cards"}.{" "}
              {tunnelPay ? (
                <PaymentPreview payment={tunnelPay} />
              ) : (
                <span className="ttr-bad">You don't have them.</span>
              )}
            </p>
          </div>
          <div className="ttr-buttons">
            <button
              className="btn btn-primary"
              disabled={busy || !tunnelPay}
              onClick={() => tunnelPay && run({ type: "payTunnel", payment: tunnelPay })}
            >
              Pay {myTunnel.extra} more
            </button>
            <button className="btn" disabled={busy} onClick={() => run({ type: "declineTunnel" })}>
              Give up
            </button>
          </div>
        </div>
      ) : selectedRoute ? (
        <div className="ttr-plan">
          <h3>
            {cityLabel(selectedRoute.from)} – {cityLabel(selectedRoute.to)}
          </h3>
          <p>
            {routeNeeds(selectedRoute)} · <b>{routePoints(selectedRoute.length)} pts</b>
          </p>
          {selectedRoute.color === "gray" &&
            grayChoices.length > 1 &&
            colorChoice(grayChoices, payColor, (c) => setGrayColor(c))}
          {payment && (
            <p>
              Pay <PaymentPreview payment={payment} />
            </p>
          )}
          {routeBlock && <p className={payment ? "ttr-note" : "ttr-bad"}>{routeBlock}</p>}
          <div className="ttr-buttons">
            <button className="btn btn-primary" disabled={busy || !!routeBlock} onClick={() => claim(selectedRoute)}>
              Claim route
            </button>
            <button className="btn" onClick={() => setSelectedRouteId(null)}>
              {routeBlock ? "Close" : "Cancel"}
            </button>
          </div>
        </div>
      ) : stationMode ? (
        <div className="ttr-plan">
          <h3>{selectedCity ? `Station in ${cityLabel(selectedCity)}` : "Pick a city on the map"}</h3>
          <p>A station lets you use one rival route into its city for your tickets.</p>
          {stationChoices.length > 1 && colorChoice(stationChoices, chosenStationColor, (c) => setStationColor(c))}
          <p>
            {stationPay ? (
              <>
                Pay <PaymentPreview payment={stationPay} />
              </>
            ) : (
              <span className="ttr-bad">You need {stationCost} cards of one color. Rainbows count as any color.</span>
            )}
          </p>
          <div className="ttr-buttons">
            <button
              className="btn btn-primary"
              disabled={busy || !!stationBlock || !selectedCity || !stationPay}
              title={stationBlock ?? (selectedCity ? undefined : "Pick a city first")}
              onClick={placeStation}
            >
              Place station
            </button>
            <button
              className="btn"
              onClick={() => {
                setStationMode(false);
                setSelectedCity(null);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {mayPass && (
        <button className="btn btn-primary ttr-wide" disabled={busy} onClick={() => run({ type: "pass" })}>
          Pass this turn
        </button>
      )}

      {!myTunnel && (!planning || drawn > 0) && (
        <>
          <div className="ttr-draw">
            {s.faceUp.map((card, slot) => {
              const lockedLoco = card === "loco" && drawn > 0;
              const reason = turnBlock ?? (lockedLoco ? "You can't take a face-up rainbow as your second card." : null);
              return (
                <button
                  key={`${slot}-${recent?.key ?? 0}`}
                  className={`ttr-cardbtn${recentSlots.includes(slot) ? " is-new" : ""}${lockedLoco ? " is-locked" : ""}`}
                  disabled={busy || !!reason}
                  title={reason ?? `Take the ${cardLabel(card)} card`}
                  aria-label={`Take face-up ${cardName(card)} card`}
                  onClick={() => run({ type: "drawFaceUp", slot })}
                >
                  <CardFace card={card} />
                </button>
              );
            })}
            <button
              className="ttr-cardbtn"
              disabled={busy || !!turnBlock}
              title={
                turnBlock ??
                `Draw the top card of the deck without seeing it first. ${s.deck.length} left; the ${s.discard.length} discards are shuffled in when it runs out.`
              }
              aria-label={`Draw from the deck, ${s.deck.length} cards left`}
              onClick={() => run({ type: "drawDeck" })}
            >
              <span className="ttr-deck">
                Deck
                <b>{s.deck.length}</b>
              </span>
            </button>
          </div>
          <div className="ttr-buttons">
            <button
              className="btn"
              disabled={busy || !!turnBlock || !!afterDrawBlock}
              title={turnBlock ?? afterDrawBlock ?? "Draw 3 destination tickets and keep at least 1"}
              onClick={() => run({ type: "drawTickets" })}
            >
              New tickets
            </button>
            <button
              className="btn"
              disabled={busy || !!stationBlock}
              title={stationBlock ?? `Your next station costs ${stationCost} card${stationCost > 1 ? "s" : ""}`}
              onClick={() => {
                setStationMode(true);
                setSelectedRouteId(null);
                setError(null);
              }}
            >
              Build a station
            </button>
          </div>
        </>
      )}
    </section>
  );

  return (
    <div className="ttr">
      <header className="ttr-top">
        <PlayerStrip state={s} playerId={playerId} nameOf={nameOf} focus={playerFocus} />
        <div className="ttr-menu">
          <GameMenu rules={<RulesPanel />} muted={muted} onToggleMute={toggleMute} />
        </div>
      </header>

      <div className="ttr-map">
        <TicketToRideBoard
          state={s}
          names={names}
          buildStatus={buildStatus}
          claimable={stationMode ? NONE : claimable}
          closed={closed}
          selectedRouteId={tunnel ? tunnel.routeId : selectedRouteId}
          onSelectRoute={onSelectRoute}
          stationMode={stationMode}
          selectedCity={selectedCity}
          onSelectCity={onSelectCity}
          marks={marks}
          highlightTicket={highlightTicket}
          highlightPlayer={focusedPlayer}
          recent={recent}
        />
      </div>

      <aside className="ttr-side" aria-label="Game panel">
        <section
          className={`ttr-banner${isMyTurn || (myOffer && phase !== "finished") ? " is-mine" : ""}`}
          style={{ ["--pc" as string]: (phase === "playing" && turnColor) || "var(--line-strong)" }}
          aria-label="Status"
        >
          <div role="status">
            <h2>{turnTitle}</h2>
            <p>{turnHint}</p>
          </div>
          {s.lastRoundBy && phase !== "finished" && (
            <span className="ttr-lastround">
              Last round
              {typeof s.finalTurnsLeft === "number" && (
                <small>
                  {s.finalTurnsLeft} {s.finalTurnsLeft === 1 ? "turn" : "turns"} left
                </small>
              )}
            </span>
          )}
          {phase === "finished" && s.results && (
            <button className="btn btn-primary" onClick={() => setShowResults(true)}>
              See results
            </button>
          )}
        </section>

        {phase !== "finished" && seated && (
          <div className="ttr-dock">
            {error && <p role="alert">{error}</p>}
            {myOffer ? (
              <TicketOfferPanel
                offer={myOffer}
                keepIds={keepIds}
                onToggle={toggleKeep}
                onKeep={keepTickets}
                busy={busy}
                hover={ticketHover}
              />
            ) : (
              actions
            )}
            <section className="ttr-panel ttr-handbox" aria-label="Your hand">
              <Hand hand={myHand} using={using ?? undefined} drawn={drawnCards} />
            </section>
          </div>
        )}

        {phase === "finished" && s.results ? (
          <section className="ttr-panel">
            <FinalTickets state={s} nameOf={nameOf} hover={ticketHover} />
          </section>
        ) : (
          myTickets.length > 0 && (
            <section className="ttr-panel" aria-label="Your tickets">
              <h3>
                Your tickets{" "}
                <small>
                  {myCompleted.size} of {myTickets.length} connected
                </small>
              </h3>
              <TicketList ids={myTickets} completed={myCompleted} hover={ticketHover} />
            </section>
          )
        )}

        <section className="ttr-log" aria-label="Recent moves">
          <ul>
            {log.map((entry, i) => (
              <li
                key={s.log.length - i}
                style={{ ["--pc" as string]: entry.by ? playerColor(s, entry.by) : "transparent" }}
              >
                {entry.by ? `${nameOf(entry.by)} ${entry.text}` : entry.text}
                {entry.cards?.length ? (
                  <>
                    {" "}
                    <PaymentPreview payment={entry.cards} />
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      </aside>

      <MomentStack moments={moments} />

      {s.results && showResults && (
        <ResultsDialog
          title={
            winnerIds.length > 1
              ? `${winnerIds.map(nameOf).join(" and ")} tie!`
              : winnerIds[0] === playerId
                ? "You win!"
                : `${nameOf(winnerIds[0])} wins!`
          }
          subtitle="Tickets are added when connected and subtracted when not. The longest route earns 10."
          me={playerId}
          columns={["Routes", "Tickets", "Stations", "Longest"]}
          rows={s.order
            .filter((pid) => s.results![pid])
            .map((pid) => {
              const res = s.results![pid];
              return {
                id: pid,
                name: nameOf(pid),
                rank: winnerIds.includes(pid)
                  ? 1
                  : Math.max(2, 1 + s.order.filter((o) => (s.results![o]?.total ?? 0) > res.total).length),
                color: playerColor(s, pid),
                total: res.total,
                cells: [
                  res.routePoints,
                  <span title={`${res.ticketsCompleted} connected, ${res.ticketsFailed} missed`}>
                    {res.ticketPoints > 0 ? `+${res.ticketPoints}` : res.ticketPoints}
                  </span>,
                  res.stationPoints ?? 0,
                  <span title={res.longestBonus ? "Longest route: +10 points" : undefined}>
                    {res.longestRoute} trains{res.longestBonus && <b className="ttr-bonus">+10</b>}
                  </span>,
                ],
              };
            })}
          onClose={() => setShowResults(false)}
        >
          <FinalTickets state={s} nameOf={nameOf} hover={ticketHover} />
        </ResultsDialog>
      )}
    </div>
  );
}

// Whether the rules allow passing (only when no other move is possible).
function canPassSafe(s: TTRState, playerId: string): boolean {
  try {
    return typeof rules.canPass === "function" && rules.canPass(s, playerId);
  } catch {
    return false;
  }
}
