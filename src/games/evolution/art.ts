import { TraitKey } from "./types";

// Card pictures live in public/evolution/cards. To add one, put the file there and
// list its name here under the trait's key. Traits that aren't listed show text only.
// Pictures are cropped to fill a 4:3 box, so a landscape image works best.
// TraitCard hides a missing picture, so a card without one shows text only.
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
  frills: "frills.jpg",
  fur: "fur.jpg",
  hibernation: "hibernation.jpg",
  migratory: "migratory.jpg",
  mud: "mud.jpg",
  nocturnal: "nocturnal.jpg",
};

const CARDS = `${process.env.PUBLIC_URL ?? ""}/evolution/cards`;

export function artUrl(t: TraitKey): string | null {
  const file = TRAIT_ART[t];
  return file ? `${CARDS}/${file}` : null;
}
