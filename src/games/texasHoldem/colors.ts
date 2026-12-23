// One color per seat, used for the seat's initial and the player's line in the chip graph, so a
// player is the same color everywhere. The order is a colorblind-checked categorical palette:
// neighboring seats get colors that stay distinct with the common color-vision deficiencies.
export const PLAYER_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];

export function playerColor(seatIndex: number): string {
  return PLAYER_COLORS[seatIndex % PLAYER_COLORS.length];
}

// Text on top of a player color: white, except on the yellow, where it would be unreadable.
export function playerInk(seatIndex: number): string {
  return playerColor(seatIndex) === "#f2a600" ? "#0b0b0b" : "#ffffff";
}
