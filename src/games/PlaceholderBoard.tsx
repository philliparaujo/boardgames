import { GameRecord } from "../types";
import { GameMenu } from "../ui/shell";

// Shared placeholder in-game view: lists who is in the game and nothing else.
export function PlaceholderBoard({
  title,
  game,
}: {
  title: string;
  game: GameRecord;
}) {
  return (
    <section className="panel" style={{ width: "min(520px, calc(100% - 24px))", margin: "24px auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        <GameMenu />
      </div>
      <p className="muted">This game isn't playable yet; it's a placeholder.</p>
      <h3 style={{ margin: "12px 0 6px" }}>
        Players ({game.players.length}/{game.maxPlayers})
      </h3>
      {game.players.length === 0 ? (
        <p className="muted">No players yet.</p>
      ) : (
        <ul>
          {game.players.map((p) => (
            <li key={p.id}>{p.name}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
