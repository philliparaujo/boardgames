import { KeyboardEvent, PointerEvent, useState } from "react";
import { playerColor } from "./colors";
import { ChipSnapshot } from "./types";

// Drawn in a fixed coordinate space that scales to the panel's width.
const W = 320;
const H = 180;
const M = { left: 36, right: 10, top: 10, bottom: 22 };

/** Round tick values from 0 to at least `max`: about `count` steps of 1, 2, 2.5 or 5 times a power of ten. */
export function niceTicks(max: number, count = 4, integer = false): number[] {
  if (max <= 0) return [0];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const factors = integer && mag < 10 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const step = Math.max(integer ? 1 : 0, factors.map((f) => f * mag).find((st) => st >= raw)!);
  const ticks: number[] = [];
  for (let v = 0; v < max + step; v += step) {
    ticks.push(v);
    if (v >= max) break;
  }
  return ticks;
}

/** 950 → "950", 1000 → "1k", 2500 → "2.5k". */
export function shortChips(n: number): string {
  return n >= 1000 ? `${Number((n / 1000).toFixed(1))}k` : String(n);
}

interface ChipGraphProps {
  history: ChipSnapshot[];
  order: string[]; // seat order: a player's index here picks their color
  nameOf: (id: string) => string;
  me: string | null;
  startingChips: number;
}

/** Everyone's chips after each hand, one line per player. */
export function ChipGraph({ history, order, nameOf, me, startingChips }: ChipGraphProps) {
  const [at, setAt] = useState<number | null>(null); // the snapshot under the pointer or keyboard

  if (history.length < 2) {
    return <p className="muted holdem-graph-empty">The graph starts once the first hand is over.</p>;
  }

  const last = history.length - 1;
  const chipsOf = (k: number, id: string) => history[k].chips[id] ?? 0;
  const first = history[0].hand;
  const xSpan = Math.max(1, history[last].hand - first);
  const yTicks = niceTicks(Math.max(startingChips, ...history.flatMap((_, k) => order.map((id) => chipsOf(k, id)))));
  const yMax = yTicks[yTicks.length - 1];
  const xTicks = niceTicks(xSpan, 4, true)
    .map((t) => t + first)
    .filter((t) => t <= history[last].hand);
  const x = (hand: number) => M.left + ((hand - first) / xSpan) * (W - M.left - M.right);
  const y = (chips: number) => H - M.bottom - (chips / yMax) * (H - M.top - M.bottom);

  // Your line goes on top.
  const drawOrder = [...order].sort((a, b) => Number(a === me) - Number(b === me));
  const path = (id: string) =>
    history.map((h, k) => `${k ? "L" : "M"}${x(h.hand).toFixed(1)},${y(chipsOf(k, id)).toFixed(1)}`).join("");

  function pointAt(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    history.forEach((h, k) => {
      if (Math.abs(x(h.hand) - vx) < Math.abs(x(history[best].hand) - vx)) best = k;
    });
    setAt(best);
  }

  function onKey(e: KeyboardEvent) {
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    setAt((k) => Math.max(0, Math.min(last, (k ?? last) + step)));
  }

  const handName = (k: number) => (history[k].hand === 0 ? "Start" : `After hand ${history[k].hand}`);
  const ranked = (k: number) => [...order].sort((a, b) => chipsOf(k, b) - chipsOf(k, a));
  const tipLeft = at === null ? 0 : (x(history[at].hand) / W) * 100;

  return (
    <div className="holdem-graph">
      <div
        className="holdem-graph-plot"
        tabIndex={0}
        role="group"
        aria-label="Chips after each hand. Use the arrow keys to step through hands."
        onKeyDown={onKey}
        onFocus={() => setAt((k) => k ?? last)}
        onBlur={() => setAt(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          onPointerMove={pointAt}
          onPointerDown={pointAt}
          onPointerLeave={() => setAt(null)}
          aria-hidden
        >
          {yTicks.map((t) => (
            <g key={t}>
              <line className={t === 0 ? "holdem-graph-base" : "holdem-graph-grid"} x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} />
              <text className="holdem-graph-tick" x={M.left - 6} y={y(t)} textAnchor="end" dominantBaseline="middle">
                {shortChips(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} className="holdem-graph-tick" x={x(t)} y={H - 6} textAnchor="middle">
              {t}
            </text>
          ))}
          <line
            className="holdem-graph-start"
            x1={M.left}
            x2={W - M.right}
            y1={y(startingChips)}
            y2={y(startingChips)}
          />
          {drawOrder.map((id) => (
            <path
              key={id}
              d={path(id)}
              className={id === me ? "holdem-graph-line holdem-graph-line-me" : "holdem-graph-line"}
              stroke={playerColor(order.indexOf(id))}
            />
          ))}
          {at !== null && (
            <g>
              <line className="holdem-graph-cross" x1={x(history[at].hand)} x2={x(history[at].hand)} y1={M.top} y2={H - M.bottom} />
              {drawOrder.map((id) => (
                <circle
                  key={id}
                  className="holdem-graph-dot"
                  cx={x(history[at].hand)}
                  cy={y(chipsOf(at, id))}
                  r={4}
                  fill={playerColor(order.indexOf(id))}
                />
              ))}
            </g>
          )}
        </svg>
        {at !== null && (
          <div
            className="holdem-graph-tip"
            style={tipLeft > 55 ? { right: `${100 - tipLeft + 3}%` } : { left: `${tipLeft + 3}%` }}
          >
            <div className="holdem-graph-tip-title">{handName(at)}</div>
            {ranked(at).map((id) => (
              <div key={id} className="holdem-graph-tip-row">
                <span className="holdem-graph-key" style={{ background: playerColor(order.indexOf(id)) }} />
                <strong>{chipsOf(at, id)}</strong> <span className="muted">{nameOf(id)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <ul className="holdem-graph-legend" aria-label="Chips now">
        {ranked(last).map((id) => {
          const diff = chipsOf(last, id) - startingChips;
          return (
            <li key={id}>
              <span className="holdem-graph-key" style={{ background: playerColor(order.indexOf(id)) }} />
              <span className="holdem-graph-name">
                {nameOf(id)}
                {id === me && " (you)"}
              </span>
              <strong>{chipsOf(last, id)}</strong>
              <span className="muted holdem-graph-diff">{diff > 0 ? `+${diff}` : diff === 0 ? "±0" : diff}</span>
            </li>
          );
        })}
      </ul>

      <details className="holdem-graph-table">
        <summary>Table</summary>
        <div className="holdem-graph-table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Hand</th>
                {order.map((id) => (
                  <th key={id} scope="col">
                    {nameOf(id)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history
                .map((h, k) => (
                  <tr key={k}>
                    <th scope="row">{h.hand === 0 ? "Start" : h.hand}</th>
                    {order.map((id) => (
                      <td key={id}>{chipsOf(k, id)}</td>
                    ))}
                  </tr>
                ))
                .reverse()}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
