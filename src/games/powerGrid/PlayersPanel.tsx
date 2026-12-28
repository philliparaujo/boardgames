import { ReactNode } from "react";
import { PlantStrip } from "./PlantCard";
import { CoinIcon, HouseIcon } from "./icons";
import { powerSummary, powerTooltip } from "./power";
import { playerStatus } from "./playerStatus";
import { storedTotal } from "./plants";
import { PowerGridState } from "./types";

export interface PlayersPanelProps {
  state: PowerGridState;
  me: string;
  nameOf: (pid: string) => string;
  colorOf: (pid: string) => string;
  renderExtra?: (pid: string) => ReactNode;
}

function Bolt() {
  return (
    <svg width="11" height="13" viewBox="0 0 12 14" aria-hidden="true">
      <path d="M7.5 0 1 8h4l-1 6 7-9H7z" fill="currentColor" />
    </svg>
  );
}

// Everyone at a glance, in turn order: money, cities, how many they can power, and their plants.
export function PlayersPanel({ state: s, me, nameOf, colorOf, renderExtra }: PlayersPanelProps) {
  return (
    <ol className="pgs-players" aria-label="Players in turn order">
      {s.order.map((pid) => {
        const st = playerStatus(s, pid);
        const sum = powerSummary(s, pid);
        return (
          <li
            key={pid}
            className={`pgs-prow is-${st.kind}${pid === me ? " pgs-prow-me" : ""}`}
            style={{ ["--pc" as string]: colorOf(pid) }}
          >
            <div className="pgs-name">
              <strong>
                {nameOf(pid)}
                {pid === me ? " (you)" : ""}
              </strong>
              {st.kind !== "waiting" && <span className="pgs-badge">{st.label}</span>}
              <span className="pgs-stats">
                <span title={`${s.money[pid] ?? 0} coins`}>
                  <CoinIcon size={16} /> {s.money[pid] ?? 0}
                </span>
                <span title={`${sum.owned} cities owned`}>
                  <HouseIcon size={16} /> {sum.owned}
                </span>
                <span className={`pgs-pow${sum.wasted ? " pgs-pow-waste" : ""}`} title={`powers ${sum.reach}. ${powerTooltip(sum)}`}>
                  <Bolt /> {sum.reach}
                </span>
                {renderExtra?.(pid)}
              </span>
            </div>
            <div className="pgs-plants">
              {(s.plants[pid] ?? []).map((op) => (
                <PlantStrip key={op.number} n={op.number} stored={storedTotal(op.stored)} />
              ))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
