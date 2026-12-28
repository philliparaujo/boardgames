import { ReactNode } from "react";
import { getCover } from "../games/covers";
import { GameRecord } from "../types";
import { CopyButton, GameMenu, useShell } from "./shell";

// The screen every game shows before it starts: who's here, how to invite, the host's
// options and the start button.
export function WaitingRoom({
  game,
  playerId,
  title,
  about,
  minPlayers,
  options,
  rules,
  busy,
  error,
  notReady,
  onStart,
}: {
  game: GameRecord;
  playerId: string;
  title: string;
  about?: ReactNode;
  minPlayers: number;
  options?: ReactNode; // shown to the host only
  rules?: ReactNode;
  busy?: boolean;
  error?: string | null;
  notReady?: string; // what the host still has to choose; the game can't start until then
  onStart: () => void;
}) {
  const shell = useShell();
  const Cover = getCover(game.gameType);
  const n = game.players.length;
  const isHost = playerId === game.createdBy;
  const missing = minPlayers - n;
  const hostName = game.players.find((p) => p.id === game.createdBy)?.name;
  return (
    <div className="wait">
      <section className="wait-card" aria-label="Waiting room">
        <div className="wait-cover">
          {Cover && <Cover />}
          <div className="wait-menu">
            <GameMenu rules={rules} />
          </div>
        </div>
        <div className="wait-body">
          <h1>{title}</h1>
          {about && <p className="wait-about">{about}</p>}
          <h2>
            Players <span className="muted">{n} of {game.maxPlayers}</span>
          </h2>
          <ul className="wait-seats">
            {game.players.map((p) => (
              <li key={p.id}>
                <span className="wait-avatar" aria-hidden="true">
                  {p.name.charAt(0).toUpperCase()}
                </span>
                {p.name}
                {p.id === playerId && " (you)"}
                {p.id === game.createdBy && <small>host</small>}
              </li>
            ))}
            {Array.from({ length: Math.max(0, game.maxPlayers - n) }, (_, i) => (
              <li key={i} className="is-open">
                Open seat
              </li>
            ))}
          </ul>
          {isHost && options && <div className="wait-options">{options}</div>}
          <div className="wait-actions">
            {isHost ? (
              <button type="button" className="btn btn-primary btn-large" disabled={busy || missing > 0 || !!notReady} onClick={onStart}>
                {missing > 0
                  ? missing === 1
                    ? "Waiting for another player"
                    : `Waiting for ${missing} more players`
                  : (notReady ?? "Start game")}
              </button>
            ) : (
              <p className="wait-host">Waiting for the host{hostName ? `, ${hostName},` : ""} to start.</p>
            )}
            {shell && <CopyButton className="btn btn-large" text={shell.inviteUrl} label="Copy invite link" />}
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      </section>
    </div>
  );
}
