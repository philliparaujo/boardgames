import { TraitKey } from "./types";

// Card pictures live in public/adaptOrPerish/cards. To add one, put the file there and
// list its name here under the trait's key. Traits that aren't listed show text only.
// Pictures are cropped to fill a 4:3 box, so a landscape image works best.
// These .jpg files are git-ignored. A copy without them shows text only (TraitCard hides a missing picture).
export const TRAIT_ART: Partial<Record<TraitKey, string>> = {
  ambush: "ambush.jpg",
  burrowing: "burrowing.jpg",
  carnivore: "carnivore.jpg",
  climbing: "climbing.jpg",
  cooperation: "cooperation.jpg",
  herding: "herding.jpg",
  fat: "fat.jpg",
  fertile: "fertile.jpg",
  foraging: "foraging.jpg",
  hardshell: "hardshell.jpg",
  horns: "horns.jpg",
  intelligence: "intelligence.jpg",
  longneck: "longneck.jpg",
  pack: "pack.jpg",
  scavenger: "scavenger.jpg",
  symbiosis: "symbiosis.jpg",
  warning: "warning.jpg",
};

const CARDS = `${process.env.PUBLIC_URL ?? ""}/adaptOrPerish/cards`;

export function artUrl(t: TraitKey): string | null {
  const file = TRAIT_ART[t];
  return file ? `${CARDS}/${file}` : null;
}
