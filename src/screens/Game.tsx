import { ReactNode, useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { dispatchAction, joinGame, leaveGame, newerGame, subscribeGame } from "../api/games";
import { getGameDefinition, isPlayersTurn } from "../games/registry";
import { GamePlayer, GameRecord } from "../types";
import { Dialog } from "../ui/Dialog";
import { Shell, ShellContext } from "../ui/shell";
import { getPlayer, takeSeat } from "../utils/identity";
import { HOME_PATH, LOBBY_PATH } from "../utils/navigation";

function Game() {
  const { gameId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [player, setPlayer] = useState<GamePlayer | null>(getPlayer);
  // The game from the server listener. undefined = still loading, null = not found.
  const [serverGame, setServerGame] = useState<GameRecord | null | undefined>(undefined);
  // This client's latest write (predicted, then confirmed). Shown until the listener
  // catches up, so your own moves appear without waiting for the round trip.
  const [ownWrite, setOwnWrite] = useState<GameRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState<GamePlayer | null>(null); // seat to take back
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    if (!gameId) return;
    setServerGame(undefined);
    setOwnWrite(null);
    return subscribeGame(gameId, setServerGame, (err) => setError(err.message));
  }, [gameId]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const game = serverGame ? newerGame(serverGame, ownWrite) : serverGame;

  // If you're already in the game but changed your display name, sync it once.
  // (Two tabs sharing an id but with different names would otherwise overwrite
  // each other forever.)
  const isMember = !!player && !!game?.players.some((p) => p.id === player.id);
  const memberName = game?.players.find((p) => p.id === player?.id)?.name;
  const syncedName = useRef<string | null>(null);
  useEffect(() => {
    if (!gameId || !player || !isMember || memberName === player.name) return;
    const key = `${gameId}:${player.id}:${player.name}`;
    if (syncedName.current === key) return;
    syncedName.current = key;
    joinGame(gameId, player).catch((err) => setError(errorMessage(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, isMember, memberName, player?.id, player?.name]);

  const definition = game ? getGameDefinition(game.gameType) : null;
  const myTurn = !!game && !!player && isPlayersTurn(game, player.id);
  const title = definition?.title;
  useEffect(() => {
    document.title = title ? `${myTurn ? "● Your turn · " : ""}${title}` : "Boardgames";
    return () => {
      document.title = "Boardgames";
    };
  }, [title, myTurn]);

  if (!player) return <Navigate to={HOME_PATH} replace state={{ from: location.pathname }} />;
  if (!gameId) return <Navigate to={LOBBY_PATH} replace />;
  if (game === undefined) {
    return <Message title={error ? "Couldn't load the game" : "Setting up the table…"}>{error && <p role="alert">{error}</p>}</Message>;
  }
  if (game === null) {
    return (
      <Message title="Game not found">
        <p>It may have been deleted, or the link may be wrong.</p>
      </Message>
    );
  }
  if (!definition) {
    return (
      <Message title="This game isn't available any more">
        <p>It was saved as "{game.gameType}", which this version of the site doesn't have.</p>
      </Message>
    );
  }

  const isFull = game.players.length >= game.maxPlayers;
  const canJoin = !isMember && !isFull && game.status === "waiting";

  // Shows the predicted result immediately; rolls it back if the write fails.
  const onAction = async (action: unknown) => {
    let predicted: GameRecord | null = null;
    try {
      const written = await dispatchAction(gameId, action, player.id, {
        base: game,
        onPredicted: (g) => {
          predicted = g;
          setOwnWrite(g);
        },
      });
      setOwnWrite((prev) => (prev === predicted || !prev ? written : newerGame(prev, written)));
    } catch (err) {
      setOwnWrite((prev) => (prev === predicted ? null : prev));
      throw err;
    }
  };

  const run = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const join = () => run(() => joinGame(gameId, player));

  const leave = () =>
    run(async () => {
      await leaveGame(gameId, player.id);
      navigate(LOBBY_PATH);
    });

  const rejoinAs = (seat: GamePlayer) => {
    setError(null);
    setClaiming(null);
    setPlayer(takeSeat(seat));
  };

  const shell: Shell = {
    title: definition.title,
    me: player,
    inviteUrl: window.location.href,
    goToLobby: () => navigate(LOBBY_PATH),
    leave: isMember && game.status === "waiting" ? leave : undefined,
  };

  return (
    <ShellContext.Provider value={shell}>
      <main className={`game-page theme-${definition.type}`}>
        {(!isMember || !online || error) && (
          <div className="game-notice">
            {!online && <span role="status">You're offline. Reconnecting…</span>}
            {error && <span role="alert">{error}</span>}
            {canJoin && (
              <>
                <span>There's a seat open.</span>
                <button type="button" className="btn" onClick={join}>
                  Join game
                </button>
              </>
            )}
            {!isMember && game.status !== "waiting" && <span>You're watching.</span>}
            {!isMember && game.players.length > 0 && (
              <>
                <span>Is one of these seats yours?</span>
                {game.players.map((p) => (
                  <button type="button" className="btn" key={p.id} onClick={() => setClaiming(p)}>
                    {p.name}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
        <div className="game-body">
          <definition.Component game={game} playerId={player.id} onAction={onAction} />
        </div>
        {claiming && (
          <Dialog label="Take this seat" className="ui-confirm" onClose={() => setClaiming(null)}>
            <h2>Play as {claiming.name}?</h2>
            <p>Only do this if it's your seat. This tab will use {claiming.name}'s player ID from now on.</p>
            <div className="ui-dialog-actions">
              <button type="button" className="btn" onClick={() => setClaiming(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={() => rejoinAs(claiming)}>
                Take my seat back
              </button>
            </div>
          </Dialog>
        )}
      </main>
    </ShellContext.Provider>
  );
}

function Message({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="game-message">
      <h1>{title}</h1>
      {children}
      <Link className="btn" to={LOBBY_PATH}>
        Back to lobby
      </Link>
    </main>
  );
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export default Game;
