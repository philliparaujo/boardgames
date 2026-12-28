import { ReactNode, useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { createGame, deleteGame, isStale, joinGame, subscribeGames } from "../api/games";
import { getCover } from "../games/covers";
import { GAME_DEFINITIONS, getGameDefinition, isPlayersTurn } from "../games/registry";
import { AnyGameDefinition } from "../games/types";
import { GameRecord } from "../types";
import { ConfirmDialog } from "../ui/Dialog";
import { PlayerIdCard, Popover } from "../ui/shell";
import { getPlayer, logout } from "../utils/identity";
import { gamePath, HOME_PATH } from "../utils/navigation";
import { Brand } from "./Home";

// Only games with a reducer can actually be played; the rest are placeholders.
const PLAYABLE = GAME_DEFINITIONS.filter((def) => def.reduce);

const seatsText = (def: AnyGameDefinition) =>
  def.minPlayers === def.maxPlayers ? `${def.minPlayers} players` : `${def.minPlayers}–${def.maxPlayers} players`;

function Lobby() {
  const navigate = useNavigate();
  const [me] = useState(getPlayer);
  const [games, setGames] = useState<GameRecord[] | null>(null); // null while loading
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<AnyGameDefinition | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<GameRecord[] | null>(null); // waiting for confirmation

  useEffect(() => subscribeGames(setGames, (err) => setError(err.message)), []);

  if (!me) return <Navigate to={HOME_PATH} replace />;

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const create = (type: string, seats: number) => run(async () => navigate(gamePath(await createGame(type, seats, me))));
  const join = (g: GameRecord) =>
    run(async () => {
      await joinGame(g.id, me);
      navigate(gamePath(g.id));
    });
  const removeAll = (list: GameRecord[]) =>
    run(async () => {
      const results = await Promise.allSettled(list.map((g) => deleteGame(g.id)));
      setDeleting(null);
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
      if (failed.length)
        throw new Error(
          `${failed.length} of ${list.length} ${list.length === 1 ? "game" : "games"} couldn't be deleted. ${errorMessage(failed[0].reason)}`,
        );
    });

  const all = games ?? [];
  const isMine = (g: GameRecord) => g.players.some((p) => p.id === me.id);
  // Yours: games waiting for you first, finished ones last.
  const order = (g: GameRecord) => (isPlayersTurn(g, me.id) ? 0 : g.status === "finished" ? 2 : 1);
  const mine = all.filter(isMine).sort((a, b) => order(a) - order(b) || lastActive(b) - lastActive(a));
  const open = all.filter(
    (g) => g.status === "waiting" && !isMine(g) && g.players.length < g.maxPlayers && !isStale(g) && getGameDefinition(g.gameType),
  );
  const other = all.filter((g) => !isMine(g) && !open.includes(g));

  const card = (g: GameRecord, action: ReactNode) => (
    <GameCard key={g.id} game={g} me={me.id} action={action} onDelete={() => setDeleting([g])} />
  );
  const openLink = (g: GameRecord, label: string, primary = false) => (
    <Link className={`btn btn-small${primary ? " btn-primary" : ""}`} to={gamePath(g.id)}>
      {label}
    </Link>
  );

  return (
    <main className="lobby">
      <header className="lobby-header">
        <Brand />
        <Popover
          label={`${me.name}: your profile`}
          buttonClass="lobby-profile"
          button={
            <>
              <i aria-hidden="true">{me.name.charAt(0).toUpperCase()}</i>
              {me.name}
            </>
          }
        >
          {() => (
            <>
              <PlayerIdCard player={me} />
              <button
                type="button"
                className="ui-menu-item"
                onClick={() => {
                  logout();
                  navigate(HOME_PATH);
                }}
              >
                Log out
              </button>
            </>
          )}
        </Popover>
      </header>

      {error && <p role="alert">{error}</p>}

      <section aria-labelledby="new-heading">
        <div className="lobby-section-head">
          <h2 id="new-heading">New game</h2>
        </div>
        <div className="shelf">
          {PLAYABLE.map((def) => {
            const Cover = getCover(def.type);
            const on = chosen === def;
            return (
              <button
                key={def.type}
                type="button"
                className="shelf-game"
                aria-expanded={on}
                onClick={() => setChosen(on ? null : def)}
              >
                <span className="shelf-cover">{Cover && <Cover />}</span>
                <span className="shelf-name">{def.title}</span>
                <span className="shelf-count">{seatsText(def)}</span>
              </button>
            );
          })}
        </div>
        {chosen && (
          <NewGame key={chosen.type} def={chosen} busy={busy} onCreate={(seats) => create(chosen.type, seats)} />
        )}
      </section>

      {games === null && !error && <p className="lobby-none lobby-section">Loading games…</p>}

      {mine.length > 0 && (
        <section className="lobby-section" aria-labelledby="mine-heading">
          <div className="lobby-section-head">
            <h2 id="mine-heading">Your games</h2>
          </div>
          <ul className="game-cards">
            {mine.map((g) => {
              const turn = isPlayersTurn(g, me.id);
              return card(g, openLink(g, turn ? "Play" : g.status === "finished" ? "Results" : "Open", turn));
            })}
          </ul>
        </section>
      )}

      {games !== null && (
        <section className="lobby-section" aria-labelledby="open-heading">
          <div className="lobby-section-head">
            <h2 id="open-heading">Open games</h2>
            {open.length === 0 && (
              <p className="lobby-none">None right now. Pick a game above and send friends the link.</p>
            )}
          </div>
          <ul className="game-cards">
            {open.map((g) =>
              card(
                g,
                <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={() => join(g)}>
                  Join
                </button>,
              ),
            )}
          </ul>
        </section>
      )}

      {other.length > 0 && (
        <details className="lobby-section lobby-other">
          <summary>Other games ({other.length})</summary>
          <div className="lobby-other-tools">
            <p className="muted">
              Games you aren't in. If one of the seats is yours, open the game to take it back.
            </p>
            <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={() => setDeleting(other)}>
              Delete all {other.length}
            </button>
          </div>
          <ul className="game-cards">
            {other.map((g) => card(g, getGameDefinition(g.gameType) ? openLink(g, "Open") : null))}
          </ul>
        </details>
      )}

      {deleting && (
        <DeleteDialog
          games={deleting}
          me={me.id}
          busy={busy}
          onConfirm={() => removeAll(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </main>
  );
}

// The bar under the shelf: how many seats, then create.
function NewGame({ def, busy, onCreate }: { def: AnyGameDefinition; busy: boolean; onCreate: (seats: number) => void }) {
  const [seats, setSeats] = useState(def.maxPlayers);
  const options = Array.from({ length: def.maxPlayers - def.minPlayers + 1 }, (_, i) => def.minPlayers + i);
  return (
    <div className="shelf-setup">
      <p>{def.summary}</p>
      {options.length > 1 && (
        <fieldset className="seat-picker">
          <legend>Max seats</legend>
          {options.map((n) => (
            <label key={n}>
              <input type="radio" name="seats" checked={seats === n} onChange={() => setSeats(n)} />
              <span>{n}</span>
            </label>
          ))}
        </fieldset>
      )}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onCreate(seats)}>
        Create game
      </button>
    </div>
  );
}

function GameCard({
  game: g,
  me,
  action,
  onDelete,
}: {
  game: GameRecord;
  me: string;
  action: ReactNode;
  onDelete: () => void;
}) {
  const Cover = getCover(g.gameType);
  const turn = isPlayersTurn(g, me);
  const others = g.players.filter((p) => p.id !== me).map((p) => p.name);
  const mine = others.length < g.players.length;
  const who = mine ? (others.length ? `You and ${others.join(", ")}` : "Just you so far") : others.join(", ");
  const status = turn
    ? "Your turn"
    : g.status === "waiting"
      ? isStale(g)
        ? "Idle"
        : `${g.players.length} of ${g.maxPlayers} seats`
      : g.status === "started"
        ? "In progress"
        : "Finished";
  return (
    <li className={`game-card${turn ? " is-turn" : ""}`}>
      <div className="game-card-cover">{Cover && <Cover />}</div>
      <div style={{ minWidth: 0 }}>
        <h3>{getGameDefinition(g.gameType)?.title ?? `${g.gameType} (no longer available)`}</h3>
        <p title={who}>{who}</p>
        <span className={`pill${turn ? " pill-turn" : status !== "Idle" && g.status === "waiting" ? " pill-waiting" : ""}`}>{status}</span>
        <span className="pill-time">{timeAgo(lastActive(g))}</span>
      </div>
      <div className="game-card-side">
        {action}
        <Popover label="More" buttonClass="more-button" button="⋯">
          {(close) => (
            <>
              <ul className="id-list" aria-label="Player IDs">
                {g.players.map((p) => (
                  <li key={p.id}>
                    <strong>{p.name}</strong>
                    <code>{p.id}</code>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="ui-menu-item btn-danger"
                onClick={() => {
                  close();
                  onDelete();
                }}
              >
                Delete game…
              </button>
            </>
          )}
        </Popover>
      </div>
    </li>
  );
}

function DeleteDialog({
  games,
  me,
  busy,
  onConfirm,
  onClose,
}: {
  games: GameRecord[];
  me: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const n = games.length;
  const live = games.filter((g) => g.status === "started" && g.players.some((p) => p.id !== me)).length;
  const what = n === 1 ? `this ${getGameDefinition(games[0].gameType)?.title ?? games[0].gameType} game` : `${n} games`;
  return (
    <ConfirmDialog
      title={`Delete ${what}?`}
      confirmLabel={busy ? "Deleting…" : n === 1 ? "Delete game" : `Delete ${n} games`}
      busy={busy}
      onConfirm={onConfirm}
      onClose={onClose}
    >
      <p>
        {n === 1 ? "It's" : "They're"} deleted for everyone, and this can't be undone.
        {live > 0 &&
          (n === 1
            ? " It's still in progress, so the other players will lose it too."
            : ` ${live} of them ${live === 1 ? "is" : "are"} still in progress, so those players will lose their game.`)}
      </p>
    </ConfirmDialog>
  );
}

const lastActive = (g: GameRecord) => g.updatedAt ?? g.createdAt;

// "5 min ago", "3 h ago", "2 days ago": when the game last changed.
function timeAgo(ms: number): string {
  const minutes = Math.floor((Date.now() - ms) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export default Lobby;
