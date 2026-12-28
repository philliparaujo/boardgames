import { useState } from "react";
import { LogEntry } from "./types";

export interface RecentLogProps {
  log: LogEntry[];
  limit?: number;
  colorOf?: (pid: string) => string;
}

// A few recent lines, newest first. Toggle shows the whole log.
export function RecentLog({ log, limit = 5, colorOf }: RecentLogProps) {
  const [all, setAll] = useState(false);
  const newest = [...log].reverse();
  const shown = all ? newest : newest.slice(0, limit);
  return (
    <div className="pgs-log">
      <div className="pgs-log-head">
        <h3>Log</h3>
        {log.length > limit && (
          <button
            type="button"
            className="pgs-log-toggle"
            onClick={() => setAll(!all)}
          >
            {all ? "Show fewer" : "Show all"}
          </button>
        )}
      </div>
      <ul>
        {shown.length === 0 && (
          <li>Nothing yet.</li>
        )}
        {shown.map((e, i) => (
          <li
            key={newest.length - i}
          >
            {colorOf && (
              <span
                className="pgs-log-dot"
                style={{ background: e.by ? colorOf(e.by) : "#d6d3c4" }}
              />
            )}
            <span>{e.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
