import { ReactNode, useEffect, useRef, useState } from "react";
import { Dialog } from "./Dialog";
import { useShell } from "./shell";

export interface ResultRow {
  id: string;
  name: string;
  rank: number;
  color: string;
  total: ReactNode;
  cells?: ReactNode[]; // one per column
}

// The end-of-game screen: winner, everyone's place, and where the points came from.
export function ResultsDialog({
  title,
  subtitle,
  rows,
  columns = [],
  totalLabel = "Total",
  me,
  children,
  onClose,
}: {
  title: string;
  subtitle?: ReactNode;
  rows: ResultRow[];
  columns?: string[];
  totalLabel?: string;
  me: string | null;
  children?: ReactNode;
  onClose: () => void;
}) {
  const shell = useShell();
  const sorted = [...rows].sort((a, b) => a.rank - b.rank);
  return (
    <Dialog label="Final results" className="ui-results" onClose={onClose}>
      <header className="ui-results-head">
        <span className="ui-results-kicker">Game over</span>
        <h2 tabIndex={-1} data-focus-first>
          {title}
        </h2>
        {subtitle && <p>{subtitle}</p>}
      </header>
      <div className="ui-table-scroll">
        <table className="ui-results-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Place</span>
              </th>
              <th scope="col">Player</th>
              {columns.map((c) => (
                <th scope="col" key={c}>
                  {c}
                </th>
              ))}
              <th scope="col">{totalLabel}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id} className={r.rank === 1 ? "is-winner" : ""}>
                <td>
                  <span className={`ui-place ui-place-${r.rank}`}>{r.rank}</span>
                </td>
                <th scope="row">
                  <i className="ui-dot" style={{ background: r.color }} />
                  {r.name}
                  {r.id === me && " (you)"}
                </th>
                {columns.map((c, i) => (
                  <td key={c}>{r.cells?.[i] ?? ""}</td>
                ))}
                <td className="ui-total">{r.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {children}
      <div className="ui-dialog-actions">
        <button type="button" className="btn" onClick={onClose}>
          Look at the board
        </button>
        {shell && (
          <button type="button" className="btn btn-primary" onClick={shell.goToLobby}>
            Back to lobby
          </button>
        )}
      </div>
    </Dialog>
  );
}

// Open/closed state for the results: opens when the game ends (or was already over on load).
export function useResults(over: boolean, delay = 0): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(over);
  const was = useRef(over);
  useEffect(() => {
    if (over === was.current) return;
    was.current = over;
    if (!over) {
      setOpen(false);
      return;
    }
    const t = setTimeout(() => setOpen(true), delay);
    return () => clearTimeout(t);
  }, [over, delay]);
  return [open, setOpen];
}
