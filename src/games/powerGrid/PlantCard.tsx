import { EcoIcon, HouseIcon, ResourceIcon, RESOURCE_COLOR } from "./icons";
import { plantCapacity, plantData } from "./plants";
import { PlantKind } from "./types";

// Band colour for each plant kind. Hybrids are split between coal and oil.
function bandStyle(kind: PlantKind): string {
  if (kind === "hybrid")
    return `linear-gradient(135deg, ${RESOURCE_COLOR.coal} 50%, ${RESOURCE_COLOR.oil} 50%)`;
  if (kind === "eco") return "#15803d";
  return RESOURCE_COLOR[kind];
}

export interface PlantCardProps {
  n: number;
  // Small cards are used in the player panel. Large cards are used in the market and choices.
  size?: "lg" | "sm";
  // Minimum bid shown on the card. Defaults to the plant number.
  minBid?: number;
  // Shows the discount token (minimum bid 1).
  discounted?: boolean;
  // Current market (blue outline), future market (faded), or a plain card.
  row?: "current" | "future" | "plain";
  // Tokens on the plant, out of its capacity. Shown on owned plants.
  stored?: number;
  selected?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}

const tipOf = (n: number, minBid = n) => {
  const d = plantData(n);
  return `Plant ${n}: ${d.kind}, ${d.inputs} to run, ${d.cities} cities, minimum bid ${minBid}`;
};

export function PlantCard({
  n,
  size = "lg",
  minBid,
  discounted = false,
  row = "plain",
  stored,
  selected = false,
  onClick,
  disabled = false,
  title,
}: PlantCardProps) {
  const d = plantData(n);
  const large = size === "lg";
  const icon = large ? 26 : 19;
  const className = `pg-plant is-${size} is-${row}${selected ? " is-selected" : ""}`;
  const discountTip = `Discount token: this plant's minimum bid is 1 coin this round (instead of ${n})`;

  const body = (
    <>
      <span className="pg-plant-band" style={{ background: bandStyle(d.kind) }}>
        <b>{n}</b>
        <span>{d.kind}</span>
      </span>
      <span className="pg-plant-body">
        <span title="Tokens to run">
          {d.inputs > 0 ? (
            <>
              {d.inputs}
              {(d.kind === "hybrid" ? d.fuel : [d.fuel[0]]).map((r) => (
                <ResourceIcon key={r} r={r} size={icon} />
              ))}
            </>
          ) : (
            <>
              <EcoIcon size={icon} />
              <small>Free</small>
            </>
          )}
        </span>
        <span title="Cities powered">
          <HouseIcon size={icon} />
          {d.cities}
        </span>
      </span>
      {stored !== undefined && d.inputs > 0 && (
        <span className="pg-plant-stored" title={`${stored} tokens stored, needs ${d.inputs} to run`}>
          {Array.from({ length: plantCapacity(d) }, (_, i) => (
            <i key={i} className={i < stored ? "is-full" : ""} />
          ))}
        </span>
      )}
      {discounted && (
        <span className="pg-plant-sale" title={discountTip} aria-label={discountTip}>
          From 1 coin
        </span>
      )}
    </>
  );

  const tip = title ?? tipOf(n, minBid);
  if (onClick) {
    return (
      <button type="button" title={tip} onClick={onClick} disabled={disabled} className={className} aria-label={tip}>
        {body}
      </button>
    );
  }
  return (
    <div title={tip} className={className} role="img" aria-label={tip}>
      {body}
    </div>
  );
}

// An owned plant in the players bar: everything its card says, in one small strip.
export function PlantStrip({ n, stored }: { n: number; stored: number }) {
  const d = plantData(n);
  const tip = `${tipOf(n)}${d.inputs > 0 ? `. ${stored} of ${plantCapacity(d)} tokens stored` : ""}`;
  return (
    <span className="pg-strip" title={tip} role="img" aria-label={tip}>
      <b style={{ background: bandStyle(d.kind) }}>{n}</b>
      <span>
        {d.inputs > 0 ? (
          <>
            {d.inputs}
            {(d.kind === "hybrid" ? d.fuel : [d.fuel[0]]).map((r) => (
              <ResourceIcon key={r} r={r} size={16} />
            ))}
          </>
        ) : (
          <EcoIcon size={16} />
        )}
      </span>
      <span>
        <HouseIcon size={15} />
        {d.cities}
      </span>
      {d.inputs > 0 && (
        <span className="pg-strip-fuel">
          {Array.from({ length: plantCapacity(d) }, (_, i) => (
            <i key={i} className={i < stored ? "is-full" : ""} />
          ))}
        </span>
      )}
    </span>
  );
}

// A plant for sale as a small tag: its number and how many cities it powers.
export function PlantTag({ n }: { n: number }) {
  const d = plantData(n);
  const tip = tipOf(n);
  return (
    <span className="pg-tag" style={{ background: bandStyle(d.kind) }} title={tip} role="img" aria-label={tip}>
      <b>{n}</b>
      <HouseIcon size={13} color="#fff" />
      {d.cities}
    </span>
  );
}
