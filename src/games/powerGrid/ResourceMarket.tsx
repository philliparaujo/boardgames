import { ResourceIcon, RESOURCE_COLOR, RESOURCE_NAME } from "./icons";
import { RESOURCE_SPACES, SPACE_CAPACITY, tokensIn } from "./resources";
import { Resource, RESOURCES } from "./types";

// The resource market: one track per resource. Each space shows its price and the tokens on
// it, cheapest first, with dots for the room left.
export function ResourceMarket({
  spaces,
  supply,
}: {
  spaces: Record<Resource, number[]>;
  supply: Record<Resource, number>;
}) {
  return (
    <div className="pg-res" aria-label="Resource market: the price of one token, and how many are left at that price">
      {RESOURCES.map((r) => {
        const cap = SPACE_CAPACITY[r];
        const left = tokensIn(spaces, r);
        return (
          <div key={r} className="pg-res-track" style={{ ["--rc" as string]: RESOURCE_COLOR[r] }}>
            <span className="pg-res-name" title={`${RESOURCE_NAME[r]}: ${left} on the market, ${supply[r]} in the supply`}>
              <ResourceIcon r={r} size={26} />
              {left}
            </span>
            {RESOURCE_SPACES[r].map((price, i) => {
              const n = spaces[r][i] ?? 0;
              return (
                <span
                  key={price}
                  className={`pg-res-space${n ? "" : " is-empty"}`}
                  title={`${RESOURCE_NAME[r]} costs ${price} each here: ${n} on the space`}
                >
                  <b>{price}</b>
                  <span>
                    {Array.from({ length: cap }, (_, k) =>
                      k < n ? <ResourceIcon key={k} r={r} size={cap > 1 ? 12 : 17} /> : <i key={k} />,
                    )}
                  </span>
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
