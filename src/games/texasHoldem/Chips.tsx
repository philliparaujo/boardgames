import { CSSProperties } from "react";

// Chip colors by value, biggest first.
const DENOMINATIONS = [
  { value: 1000, color: "#d99a1e" },
  { value: 500, color: "#6f3796" },
  { value: 100, color: "#25211c" },
  { value: 25, color: "#2b7d47" },
  { value: 5, color: "#b8262d" },
  { value: 1, color: "#e9e4d8" },
];
const MAX_STACKS = 4;
const MAX_HEIGHT = 10; // chips drawn per stack; bigger stacks are drawn this tall
const CHIP_STEP = 3; // each chip sits this many table units (--u) above the one below
// A length in the table's unit (--u, which grows with a big table), or px off the table.
const u = (n: number) => `calc(${n} * var(--u, 1px))`;

// The fewest chips that make `amount`: [value, count] per denomination, biggest first.
export function chipBreakdown(amount: number): { value: number; color: string; count: number }[] {
  const out: { value: number; color: string; count: number }[] = [];
  let left = amount;
  for (const d of DENOMINATIONS) {
    const count = Math.floor(left / d.value);
    if (count > 0) out.push({ ...d, count });
    left -= count * d.value;
  }
  return out;
}

export function Chip({ color = DENOMINATIONS[3].color }: { color?: string }) {
  return <span className="holdem-chip holdem-chip-icon" style={{ "--chip": color } as CSSProperties} aria-hidden />;
}

// Stacks of chips for an amount, with the amount written beside them.
export function ChipPile({ amount, prefix = "", className = "", style, label = true }: {
  amount: number;
  prefix?: string;
  className?: string;
  style?: CSSProperties;
  label?: boolean; // write the amount beside the chips
}) {
  const stacks = chipBreakdown(amount).slice(0, MAX_STACKS);
  return (
    <span className={`holdem-chips ${className}`} style={style} aria-label={`${prefix}${amount} chips`}>
      <span className="holdem-chip-stacks" aria-hidden>
        {stacks.map((st) => {
          const n = Math.min(st.count, MAX_HEIGHT);
          return (
            <span key={st.value} className="holdem-chip-stack" style={{ height: u(20 + (n - 1) * CHIP_STEP) }}>
              {Array.from({ length: n }, (_, i) => (
                <span
                  key={i}
                  className="holdem-chip"
                  style={{ bottom: u(i * CHIP_STEP), "--chip": st.color } as CSSProperties}
                />
              ))}
            </span>
          );
        })}
      </span>
      {label && (
        <span className="holdem-chips-amount">
          {prefix}
          {amount}
        </span>
      )}
    </span>
  );
}
