import { FormEvent, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getCover } from "../games/covers";
import { GAME_DEFINITIONS } from "../games/registry";
import { getPlayer, getStoredId, login, MAX_ID_LENGTH, playerIdError } from "../utils/identity";
import { LOBBY_PATH } from "../utils/navigation";

// The brand mark: a die seen from above one corner. Each face has its own corner and two edges;
// pips are drawn on a flat unit square and tilted onto the face.
const DIE_FACES = [
  { at: [24, 3], u: [18, 10], v: [-18, 10], fill: "#ffd869", pips: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]] },
  { at: [6, 13], u: [18, 10], v: [0, 21], fill: "#f5b21f", pips: [[0.5, 0.5]] },
  { at: [24, 23], u: [18, -10], v: [0, 21], fill: "#d98e06", pips: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]] },
];

export function Brand({ heading = false }: { heading?: boolean }) {
  const Title = heading ? "h1" : "span";
  return (
    <div className="brand">
      <svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true">
        {DIE_FACES.map(({ at, u, v, fill, pips }) => (
          <g key={fill} transform={`matrix(${u[0]} ${u[1]} ${v[0]} ${v[1]} ${at[0]} ${at[1]})`}>
            <rect x="0.02" y="0.02" width="0.96" height="0.96" rx="0.16" fill={fill} stroke={fill} strokeWidth="0.04" />
            {pips.map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="0.105" fill="#1b1f3b" />
            ))}
          </g>
        ))}
      </svg>
      <Title className="brand-title">Boardgames</Title>
    </div>
  );
}

function Home() {
  const navigate = useNavigate();
  const location = useLocation();
  // Where to go after login: the page that redirected here (e.g. a shared game link).
  const from = (location.state as { from?: unknown } | null)?.from;
  const next = typeof from === "string" && from.startsWith("/") ? from : LOBBY_PATH;
  const invited = next !== LOBBY_PATH;
  const [name, setName] = useState(() => getPlayer()?.name ?? "");
  const [playerId, setPlayerId] = useState(() => getStoredId() ?? "");
  const idError = playerIdError(playerId.trim());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || idError) return;
    login(trimmed, playerId);
    navigate(next);
  };

  return (
    <main className="home">
      <div className="home-art" aria-hidden="true">
        {GAME_DEFINITIONS.map((d) => {
          const Cover = getCover(d.type);
          return (
            Cover && (
              <div key={d.type}>
                <Cover />
              </div>
            )
          );
        })}
      </div>
      <div className="home-panel">
        <Brand heading={!invited} />
        {invited && (
          <>
            <h1>You're invited to a game</h1>
            <p>Pick a name to take your seat.</p>
          </>
        )}
        <form className="home-form" onSubmit={submit}>
          <label htmlFor="home-name">Your name</label>
          <input
            id="home-name"
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={30}
            placeholder="e.g. Ada"
            autoComplete="nickname"
            autoFocus
          />
          <button type="submit" className="btn btn-primary btn-large" disabled={!name.trim() || !!idError}>
            {invited ? "Join the game" : "Continue"}
          </button>
          <details open={!!playerId || undefined}>
            <summary>Need to rejoin a game?</summary>
            <label htmlFor="home-id">Player ID</label>
            <input
              id="home-id"
              className="field"
              value={playerId}
              onChange={(e) => setPlayerId(e.target.value)}
              maxLength={MAX_ID_LENGTH}
              placeholder="Leave blank for a new one"
              autoComplete="off"
              spellCheck={false}
            />
            {idError ? (
              <p role="alert" className="home-hint">
                {idError}
              </p>
            ) : (
              <p className="home-hint muted">
                Enter the ID you played with. You can also make up an easy one now and reuse it.
              </p>
            )}
          </details>
        </form>
      </div>
    </main>
  );
}

export default Home;
