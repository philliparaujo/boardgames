import { ReactNode } from "react";
import { CoinIcon } from "./icons";
import { ownedCities } from "./rules";
import { statusText } from "./statusText";
import { Phase, PowerGridState } from "./types";

export interface StatusBannerProps {
  state: PowerGridState;
  me: string;
  playing: boolean; // game.status === 'started'
  nameOf: (pid: string) => string;
  colorOf: (pid: string) => string;
  children?: ReactNode; // primary action area (buttons)
}

const PHASES: { id: Phase; label: string }[] = [
  { id: "auction", label: "Auction" },
  { id: "resources", label: "Resources" },
  { id: "build", label: "Build" },
  { id: "bureaucracy", label: "Bureaucracy" },
];

export function StatusBanner({
  state: s,
  me,
  playing,
  nameOf,
  children,
}: StatusBannerProps) {
  const t = statusText(s, me, nameOf, playing);
  const cities = ownedCities(s, me).length;
  const over = s.results !== null;
  return (
    <div className={`pgs-banner${t.yourTurn ? " pgs-banner-go" : ""}`} role="status">
      {playing && !over && (
        <ol className="pgs-track" aria-label="Phases of a round">
          {PHASES.map((p) => (
            <li key={p.id} className={s.phase === p.id ? "pgs-on" : undefined} aria-current={s.phase === p.id ? "step" : undefined}>
              {p.label}
            </li>
          ))}
        </ol>
      )}
      <div className="pgs-banner-top">
        <h2>{t.title}</h2>
        {s.order.includes(me) && (
          <span className="pgs-mine" title={`You have ${s.money[me] ?? 0} coins and ${cities} cities`}>
            <CoinIcon size={20} /> {s.money[me] ?? 0}
          </span>
        )}
      </div>
      <p>
        {s.finalRound && !over && <strong className="pgs-final">Final round. </strong>}
        {t.hint}
      </p>
      {children && <div className="pgs-banner-actions">{children}</div>}
    </div>
  );
}
