import { CardData, CardType, Color, EventData, Resource, Resources, RiverData, Source } from "./types";

// All Everdell Duo component data. To correct a value against the real game, edit it here
// and change its source to "card", "tile" or "rulebook". Entries marked "placeholder" are guesses.

type Cost = Partial<Resources> | "discard";
const t = (twig: number, resin = 0, pebble = 0): Partial<Resources> => ({ twig, resin, pebble });
const b = (berry: number): Partial<Resources> => ({ berry });

function card(type: CardType, color: Color, source: Source, name: string, cost: Cost, points: number, text: string, art = false): CardData {
  return {
    id: name.toLowerCase().replace(/ /g, ""),
    name,
    type,
    color,
    cost: cost === "discard" ? {} : cost,
    ...(cost === "discard" ? { discardCost: true } : {}),
    points,
    source,
    text,
    art,
  };
}
const C = (color: Color, source: Source, name: string, cost: Cost, points: number, text: string, art = false) =>
  card("construction", color, source, name, cost, points, text, art);
const K = (color: Color, source: Source, name: string, cost: Cost, points: number, text: string, art = false) =>
  card("critter", color, source, name, cost, points, text, art);

export const CARDS: CardData[] = [
  // Constructions: green Production
  C("green", "card", "Barn", t(2), 1, "{berry}"),
  C("green", "card", "Carnival", t(3, 0, 1), 0, "{activate}{green} in the Meadow", true),
  C("green", "card", "Fairgrounds", t(2, 1, 1), 2, "{draw}{berry}", true),
  C("green", "card", "Ferry", t(3, 1), 1, "{take}{pebble}"),
  C("green", "card", "General Store", t(1, 1, 1), 1, "{any}", true),
  C("green", "card", "Harbor", t(2, 2, 1), 2, "Two different: {twig}{resin}{pebble}{berry}"),
  C("green", "card", "Mine", t(1, 1), 1, "{pebble}", true),
  C("green", "card", "Resin Refinery", t(0, 0, 1), 1, "{resin}", true),
  C("green", "card", "Scurrble Stadium", t(2, 2), 1, "{draw}{draw}", true),
  C("green", "card", "Storehouse", t(1, 1, 1), 0, "Place 2{any} here, or take all from here", true),
  C("green", "card", "Tea House", t(1, 2, 1), 1, "{coin}{coin}"),
  C("green", "card", "Twig Barge", t(0, 2), 1, "{twig}{twig}", true),
  // Constructions: red Destination
  C("red", "card", "Cemetery", t(0, 0, 2), 2, "{worker} {star} Look at the top 4 discards. Play 1 for -4{any}", true),
  C("red", "card", "Chapel", t(2, 1, 1), 3, "{worker} {draw}{take}{any}{coin}", true),
  C("red", "card", "Inn", t(1, 2), 2, "{worker} {star} Play a {card} by {moon} for -3{any}", true),
  C("red", "card", "Locomotive", t(1, 0, 1), 2, "{worker} {star} Play a {card} by {sun} for -3{any}"),
  C("red", "card", "Lookout", t(1, 1, 1), 2, "{worker} {activate} a Farm, gain {coin}", true),
  C("red", "card", "Market", t(2, 1, 1), 3, "{worker} {twig}{resin}{pebble}{berry}"),
  C("red", "card", "Post Office", t(1, 1, 1), 2, "{worker} {discard} {>} {any}{any}{any}{coin}", true),
  // Constructions: purple Prosperity
  C("purple", "card", "Bank", t(1, 2, 2), 2, "{pts:1} for every 3{coin} you have"),
  C("purple", "card", "Castle", t(2, 3, 3), 3, "{pts:1} for each {construction} in your city", true),
  C("purple", "card", "Ever Tree", t(4, 3, 3), 6, "{pts:2} for each {purple} in your city", true),
  C("purple", "card", "Hall of Records", t(1, 2, 1), 3, "{pts:1} for each {blue} in your city"),
  C("purple", "card", "Hidden Spring", t(0, 0, 3), 2, "{pts:2} for each {tan} in your city"),
  C("purple", "card", "Palace", t(2, 2, 3), 4, "{pts:2} for every color you have at least 3 of in your city", true),
  C("purple", "card", "Theater", t(3, 2), 1, "{pts:2} for each {occupied} you have", true),
  // Constructions: blue Governance
  C("blue", "card", "Bridge", t(0, 0, 2), 0, "Place 3{coin} here. When placing a worker, may spend 1{coin} from here to visit an occupied space"),
  C("blue", "card", "Clocktower", t(2, 0, 1), 1, "Place 2{coin} here. When placing a worker on a Farm, may spend 1{coin} from here to activate it a 2nd time", true),
  C("blue", "card", "Courthouse", t(1, 1, 2), 1, "Place 3{coin} here. When playing a {card}, may spend 1{coin} from here for -1{any}", true),
  C("blue", "card", "Crane", "discard", 1, "{star} Discard from your city to play a {construction} for -3{any}", true),
  C("blue", "card", "Dungeon", t(0, 1, 1), 2, "{star} 2 times per game: place a {critter} from your hand beneath to play a {card} for -3{any}", true),
  C("blue", "card", "Gazette", t(2, 1), 2, "After you play a {card} from your hand, gain 1{coin}", true),
  C("blue", "card", "Sky Bridge", t(3, 1), 1, "After the other player plays a {construction}, gain 1{coin}"),
  // Constructions: tan Traveler
  C("tan", "card", "Air Balloon", t(1, 2), 2, "{activate}{red} in the Meadow or either city"),
  C("tan", "card", "Greenhouse", t(1, 1), 1, "{activate}{green}{neq}{activate}{green} in your city"),
  C("tan", "card", "Hotel", t(0, 0, 1), 1, "Gain {any}/{coin} for each {critter} in your hand. Max 5"),
  C("tan", "card", "Monastery", t(1, 1, 1), 1, "Up to 2 times: {any}{discard} {>} 3{coin}", true),
  C("tan", "card", "Pirate Ship", "discard", -1, "{activate} a location the other player occupies (not Events)"),
  C("tan", "card", "Road", t(1, 0, 1), 1, "{draw}{draw}{occupied}"),
  C("tan", "card", "Wall", t(1, 1, 1), 1, "Gain {coin} per {construction} in your city. Max 5"),
  // Critters: green Production
  K("green", "card", "Baker", b(3), 2, "Up to 2 times: {berry} {>} {any}{coin}"),
  K("green", "card", "Barge Toad", b(1), 1, "{twig}/{resin}", true),
  K("green", "card", "Chip Sweep", b(2), 1, "{activate} another {green} in your city", true),
  K("green", "card", "Doctor", b(2), 2, "Up to 2 times: {berry} {>} {coin}{coin}", true),
  K("green", "card", "Farmer", b(3), 1, "{any}"),
  K("green", "card", "Miller", b(1), 1, "{berry}"),
  K("green", "card", "Miner Mole", b(2), 1, "{activate}{green} in your hand", true),
  K("green", "card", "Monk", b(2), 0, "Up to 3 different {any} {>} 2{coin} each", true),
  K("green", "card", "Peddler", b(2), 1, "{any} {>} {any}{any}", true),
  K("green", "card", "Spelunker", b(1), 1, "{discard} {>} {draw}{coin}"),
  K("green", "card", "Town Crier", b(1), 1, "{draw}", true),
  K("green", "card", "Woodcarver", b(2), 1, "Up to 2 times: {twig} {>} {any}{coin}", true),
  // Critters: red Destination
  K("red", "card", "Chipsmith", b(3), 2, "{worker} {activate}{green}{neq}{activate}{green} in your city"),
  K("red", "card", "Conductor", b(4), 3, "{worker} {activate} a River location, gain {coin}"),
  K("red", "card", "Inventor", b(2), 0, "{worker} Up to 4 times: {any} {>} {any}{coin}"),
  K("red", "card", "Map Maker", b(2), 1, "{worker} {activate}{red} in your city or the Meadow"),
  K("red", "card", "Shepherd", b(3), 1, "{worker} {take}{occupied}{coin}", true),
  K("red", "card", "Storyteller", b(3), 2, "{worker} {star} Play a {card} from your hand for -3{any}"),
  K("red", "card", "Teacher", b(3), 1, "{worker} {star} {take}{take}, may play 1 of them for -2{any}", true),
  // Critters: purple Prosperity
  K("purple", "card", "Architect", b(4), 2, "{pts:2} for each different {any} left over", true),
  K("purple", "card", "Bard", b(4), 2, "{pts:2} for each {red} in your city", true),
  K("purple", "card", "Chancellor", b(5), 2, "{pts:1} for each pair of {construction}+{critter} in your city"),
  K("purple", "card", "Harvester", b(3), 2, "{pts:1} for each {green} in your city"),
  K("purple", "card", "Historian", b(4), 2, "{pts:1} for each {card} in your hand", true),
  K("purple", "card", "King", b(7), 2, "{pts:2} for each Event you achieved", true),
  K("purple", "card", "Queen", b(6), 2, "{pts:1} for each {critter} in your city", true),
  // Critters: blue Governance
  K("blue", "card", "Diplomat", b(3), 1, "After the other player plays a {critter}, gain 1{coin}"),
  K("blue", "card", "Innkeeper", "discard", 1, "{star} Discard from your city to play a {critter} for -3{berry}", true),
  K("blue", "card", "Judge", b(3), 1, "When playing a {card}, may trade 1{any} for 1{any} in the cost", true),
  K("blue", "card", "Master Builder", b(4), 2, "After you play a {construction}, gain 1{twig}/{resin}/{pebble}"),
  K("blue", "card", "Shopkeeper", b(3), 1, "After you play a {critter}, gain 1{berry}", true),
  K("blue", "card", "Stargazer", b(3), 2, "After you play a {card} from the Meadow, gain 1{coin}"),
  K("blue", "card", "Trail Guide", b(3), 2, "{star} 2 times per game: place a {construction} from your hand beneath to play a {card} for -3{any}"),
  // Critters: tan Traveler
  // Printed with the Construction icon, but the index lists it as a Critter and lets an
  // Occupied token pay for it, which only works for Critters.
  K("tan", "card", "Fool", "discard", -1, "Remove a {occupied} from a {card} in your city. Place it in your supply", true),
  K("tan", "card", "Hired Hoof", b(3), 2, "Choose 3 different: {twig}{resin}{pebble}{berry}{draw}{take}{coin}"),
  K("tan", "card", "Juggler", b(2), 1, "Achieve any unclaimed Event you are eligible for", true),
  K("tan", "card", "Messenger", b(3), 1, "Gain {coin} per {critter} in your city. Max 5"),
  K("tan", "card", "Postal Pigeon", b(3), 1, "{star} {draw}{draw}, may play 1 for -2{any}, discard the other", true),
  K("tan", "card", "Ranger", b(2), 1, "Move a deployed worker and activate it, even if occupied", true),
  K("tan", "card", "Wanderer", b(1), 0, "Gain {any}/{coin} for each {construction} in your hand. Max 5", true),
];

const CARD_BY_ID: Record<string, CardData> = {};
for (const c of CARDS) CARD_BY_ID[c.id] = c;
export function cardData(id: string): CardData {
  const c = CARD_BY_ID[id];
  if (!c) throw new Error(`Unknown card: ${id}`);
  return c;
}

type Need = NonNullable<EventData["need"]>;
type More = NonNullable<EventData["more"]>;
const eventName = (name: string, source: Source) => (source === "placeholder" ? `${name}*` : name);
const need = (set: EventData["set"], source: Source, name: string, points: number, n: Need): EventData => ({
  id: name.toLowerCase().replace(/ /g, ""), name: eventName(name, source), set, points, source, need: n,
});
const more = (set: EventData["set"], source: Source, name: string, points: number, items: More["items"], min: number): EventData => ({
  id: name.toLowerCase().replace(/ /g, ""), name: eventName(name, source), set, points, source, more: { items, min },
});

// Placeholder Events fill the gaps in each set, and are shown with a * after their name.
export const EVENTS: EventData[] = [
  need("Faire", "rulebook", "Faire", 5, { green: 1, red: 1, purple: 1, blue: 1, tan: 1 }),
  need("A", "tile", "Heroic Leadership", 5, { purple: 2 }),
  need("A", "tile", "Scurrble Champions", 5, { red: 3 }),
  need("A", "tile", "Pearlbrook Trade", 5, { blue: 3 }),
  need("A", "tile", "Edge of the Map", 5, { sameColor: 3 }),
  need("A", "tile", "Bountiful Harvest", 5, { green: 4 }),
  need("A", "placeholder", "Open Road", 5, { tan: 3 }),
  need("B", "tile", "Population Growth", 5, { critter: 5 }),
  need("B", "tile", "Housing Innovation", 5, { construction: 5 }),
  need("B", "tile", "Balloon Tour", 5, { city: 8 }),
  need("B", "tile", "Joyful Citizens", 5, { construction: 3, critter: 3 }),
  need("B", "tile", "Farshore Treaty", 5, { hand: 6 }),
  need("B", "placeholder", "Full Storerooms", 5, { resources: 8 }),
  need("C", "tile", "Emerland Treaty", 5, { green: 3, purple: 1 }),
  need("C", "tile", "Flower Festival", 5, { red: 2, purple: 1 }),
  need("C", "tile", "History Recorded", 5, { blue: 2, red: 2 }),
  need("C", "tile", "Wealthy Mining", 5, { blue: 2, tan: 2 }),
  need("C", "tile", "Age of Peace", 7, { green: 2, red: 2, purple: 2, blue: 2, tan: 2 }),
  // A real tile, but its second color couldn't be read: tan is a guess.
  need("C", "placeholder", "Farming Innovation", 5, { green: 3, tan: 2 }),
  more("D", "tile", "Foe Defeated", 6, ["critter", "resources"], 6),
  more("D", "tile", "Prosperous Business", 6, ["construction", "resin"], 5),
  more("D", "tile", "Strong Construction", 6, ["construction", "pebble"], 4),
  more("D", "rulebook", "Tourism", 6, ["critter", "berry"], 4),
  more("D", "placeholder", "Lumber Boom", 6, ["construction", "twig"], 6),
  more("D", "placeholder", "Town Gossip", 6, ["critter", "hand"], 6),
  more("E", "tile", "Honoring the Fallen", 6, ["tan", "blue"], 3),
  more("E", "tile", "Diplomatic Journey", 6, ["tan", "purple"], 3),
  more("E", "placeholder", "Merchant Caravan", 6, ["tan", "green"], 4),
  more("E", "placeholder", "Grand Tour", 6, ["tan", "red"], 3),
  more("E", "placeholder", "Trade Route", 6, ["green", "red"], 4),
  more("E", "placeholder", "Law and Order", 6, ["blue", "purple"], 3),
];
const EVENT_BY_ID: Record<string, EventData> = {};
for (const e of EVENTS) EVENT_BY_ID[e.id] = e;
export const eventData = (id: string): EventData => EVENT_BY_ID[id];
export const JOURNEY_POINTS = 5;

// Reward for each Event space on the board, left to right.
// Written in card notation (see SYMBOLS in CardView.tsx).
export const EVENT_REWARDS = ["{twig}", "{resin}", "{pebble}", "{berry}", "{draw}", "{take}"];
export const FARMS = ["{twig}{twig}{twig}", "{resin}{resin} / {berry}{berry}", "{draw}{any}", "{take}{occupied}"];

// The text shows each resource gained, then any resources of the player's choice.
const gain = (id: string, source: Source, g: Partial<Resources>, any = 0): RiverData => {
  const icons = (Object.keys(g) as Resource[]).map((r) => `{${r}}`.repeat(g[r] ?? 0)).join("");
  return { id, source, text: icons + "{any}".repeat(any), gain: g, any };
};
export const RIVER_TILES: RiverData[] = [
  { id: "greenCity", source: "rulebook", effect: "greenCity", text: "{activate}{green}{neq}{activate}{green} in your city" },
  { id: "greenMeadow", source: "rulebook", effect: "greenMeadow", text: "{activate}{green}{neq}{activate}{green} in the Meadow" },
  { id: "copyWorker", source: "rulebook", effect: "copyWorker", text: "{activate} any deployed worker's location (not Events)" },
  { id: "twoFarms", source: "rulebook", effect: "twoFarms", text: "{discard} {>} {activate} 2 different Farms" },
  { id: "deckPlay", source: "rulebook", effect: "deckPlay", text: "{draw}, then play a {card} for -1{any}" },
  { id: "meadowPlay", source: "rulebook", effect: "meadowPlay", text: "{take}, then play a {card} for -1{any}" },
  { id: "play", source: "rulebook", effect: "play", text: "Play a {card} for -2{any}" },
  { id: "trade", source: "rulebook", effect: "trade", text: "{any} {>} {any}{any}{any}" },
  gain("r1", "rulebook", { twig: 2, resin: 1 }),
  gain("r2", "rulebook", { twig: 1, resin: 1, berry: 1 }),
  gain("r3", "tile", { twig: 2, pebble: 1 }),
  gain("r4", "tile", { twig: 1, resin: 2 }),
  gain("r5", "tile", { resin: 1, berry: 2 }),
  gain("r6", "tile", { berry: 3 }),
  gain("r7", "tile", { resin: 1, pebble: 1 }),
  gain("r8", "tile", {}, 2),
  gain("r9", "tile", { resin: 2, berry: 1 }),
  gain("r10", "tile", { twig: 2, berry: 2 }),
  gain("r11", "tile", { twig: 1 }, 1),
  gain("r12", "tile", { pebble: 2 }),
];
export const riverData = (id: string): RiverData => RIVER_TILES.filter((r) => r.id === id)[0];
