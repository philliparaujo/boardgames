// Card catalogue, menu presets and display data for Sushi Go Party!.
// Counts and card text come from the rulebook and a count of the cards in the box. Where neither
// says (the fruit pairs and card background colours), the values here are assumptions and are
// marked ASSUMED below. Check them against the physical cards.

export const KINDS = [
  "nigiri",
  "maki",
  "temaki",
  "uramaki",
  "tempura",
  "sashimi",
  "dumpling",
  "eel",
  "tofu",
  "onigiri",
  "edamame",
  "miso",
  "chopsticks",
  "soy",
  "tea",
  "menu",
  "spoon",
  "specialOrder",
  "takeout",
  "wasabi",
  "pudding",
  "greenTea",
  "fruit",
] as const;
export type Kind = (typeof KINDS)[number];

export const ROLL_KINDS: Kind[] = ["maki", "temaki", "uramaki"];
export const APPETIZER_KINDS: Kind[] = ["tempura", "sashimi", "dumpling", "eel", "tofu", "onigiri", "edamame", "miso"];
export const SPECIAL_KINDS: Kind[] = ["chopsticks", "soy", "tea", "menu", "spoon", "specialOrder", "takeout", "wasabi"];
export const DESSERT_KINDS: Kind[] = ["pudding", "greenTea", "fruit"];

// Copies of each card in the box (rulebook p.2). Nigiri are always in the game.
export const COPIES: Partial<Record<Kind, number>> = {
  nigiri: 12,
  maki: 12,
  temaki: 12,
  uramaki: 12,
  tempura: 8,
  sashimi: 8,
  dumpling: 8,
  eel: 8,
  tofu: 8,
  onigiri: 8,
  edamame: 8,
  miso: 8,
  chopsticks: 3,
  soy: 3,
  tea: 3,
  menu: 3,
  spoon: 3,
  specialOrder: 3,
  takeout: 3,
  wasabi: 3,
  pudding: 15,
  greenTea: 15,
  fruit: 15,
};

export const NIGIRI_TYPES = ["egg", "salmon", "squid"] as const;
// How many of each type are among the 12 nigiri.
export const NIGIRI_COPIES: Record<(typeof NIGIRI_TYPES)[number], number> = { egg: 4, salmon: 5, squid: 3 };
export const NIGIRI_VALUE: Record<string, number> = { egg: 1, salmon: 2, squid: 3 };

// Each onigiri shape appears twice (8 onigiri).
export const ONIGIRI_SHAPES = ["circle", "triangle", "square", "rectangle"] as const;

export const FRUITS = ["watermelon", "orange", "pineapple"] as const;

// Each fruit card shows two fruit icons, written "a+b". ASSUMED split of the 15 cards:
// two of each double and three of each mixed pair.
export const FRUIT_CARDS: string[] = [
  ...Array(2).fill("watermelon+watermelon"),
  ...Array(2).fill("orange+orange"),
  ...Array(2).fill("pineapple+pineapple"),
  ...Array(3).fill("watermelon+orange"),
  ...Array(3).fill("watermelon+pineapple"),
  ...Array(3).fill("orange+pineapple"),
];

// The fruit icons on a card. Cards from games started before pairs were added hold one fruit.
export const fruitsOf = (v?: string): string[] => (v ? v.split("+") : []);

// The distinct fruit cards, for asking with a spoon.
export const FRUIT_PAIRS: string[] = Array.from(new Set(FRUIT_CARDS));

// Icons on the roll cards. Each is a card's `v`, so a card shows how many it has. Temaki shows none.
export const ROLL_ICONS: Partial<Record<Kind, string[]>> = { maki: ["1", "2", "3"], uramaki: ["3", "4", "5"] };
// How many cards have each number of icons, in the order above (12 of each roll).
export const ROLL_COPIES: Partial<Record<Kind, number[]>> = { maki: [4, 5, 3], uramaki: [4, 4, 4] };
// Cards dealt before there was a mix have no number of their own.
const OLD_ICONS: Partial<Record<Kind, number>> = { maki: 3, uramaki: 5 };
export const iconsOf = (kind: Kind, v?: string): number => (ROLL_ICONS[kind] ? Number(v) || (OLD_ICONS[kind] ?? 0) : 0);

// Background colours, used by Tea and Soy Sauce. ASSUMED: approximated from the card art.
export const COLOR: Record<Kind, string> = {
  nigiri: "yellow",
  wasabi: "yellow",
  menu: "yellow",
  maki: "red",
  temaki: "purple",
  uramaki: "lime",
  tempura: "lavender",
  sashimi: "green",
  dumpling: "blue",
  eel: "navy",
  tofu: "olive",
  onigiri: "pink",
  edamame: "sage",
  miso: "teal",
  chopsticks: "cyan",
  soy: "brown",
  tea: "maroon",
  spoon: "grey",
  specialOrder: "rainbow",
  takeout: "orange",
  pudding: "peach",
  greenTea: "mint",
  fruit: "coral",
};

export const NAME: Record<Kind, string> = {
  nigiri: "Nigiri",
  maki: "Maki roll",
  temaki: "Temaki",
  uramaki: "Uramaki",
  tempura: "Tempura",
  sashimi: "Sashimi",
  dumpling: "Dumpling",
  eel: "Eel",
  tofu: "Tofu",
  onigiri: "Onigiri",
  edamame: "Edamame",
  miso: "Miso soup",
  chopsticks: "Chopsticks",
  soy: "Soy sauce",
  tea: "Tea",
  menu: "Menu",
  spoon: "Spoon",
  specialOrder: "Special order",
  takeout: "Takeout box",
  wasabi: "Wasabi",
  pudding: "Pudding",
  greenTea: "Green tea ice cream",
  fruit: "Fruit",
};

// Short card text for the UI (the rulebook's card guide, condensed).
export const TEXT: Record<Kind, string> = {
  nigiri: "Egg 1, salmon 2, squid 3. Triple value on wasabi.",
  maki: "1 to 3 icons a card. Most icons 6, second 3 (6–8 players: 6/4/2).",
  temaki: "Most 4; fewest −4 (no penalty with 2 players).",
  uramaki: "3 to 5 icons a card. First to 10 icons scores 8, then 5, then 2.",
  tempura: "Each pair scores 5.",
  sashimi: "Each set of three scores 10.",
  dumpling: "1 → 1, 2 → 3, 3 → 6, 4 → 10, 5+ → 15.",
  eel: "One eel −3; two or more score 7.",
  tofu: "One → 2, two → 6, three or more → 0.",
  onigiri: "Unique shapes: 1 → 1, 2 → 4, 3 → 9, 4 → 16. Multiple sets count.",
  edamame: "1 per opponent with edamame, max 4 per card (0 if only you have edamame).",
  miso: "Scores 3 if it's the only miso played this turn; otherwise discarded.",
  chopsticks: "Later: play a second card from hand this turn.",
  soy: "If you have the most colours at round end: 4 per soy sauce.",
  tea: "1 point per card in your largest colour set.",
  menu: "Draw 4, play 1 of them now.",
  spoon: "Later: take a named card from the next player who has it.",
  specialOrder: "Copies a card you played earlier this round.",
  takeout: "Flip any earlier cards in front of you; they're worth 2 each.",
  wasabi: "The next nigiri you play goes on it and is worth triple.",
  pudding: "Game end: most +6, fewest −6 (no penalty with 2 players).",
  greenTea: "Game end: each set of four scores 12.",
  fruit: "Game end: per fruit type: 0 → −2, 1 → 0, 2 → 1, 3 → 3, 4 → 6, 5+ → 10.",
};

// The scoring banner printed along the bottom of each card.
export const TAG: Record<Kind, string> = {
  nigiri: "",
  maki: "Most 6 / 3",
  temaki: "Most 4 · least −4",
  uramaki: "First to 10: 8/5/2",
  tempura: "×2 = 5",
  sashimi: "×3 = 10",
  dumpling: "1 3 6 10 15",
  eel: "×1 = −3 · ×2+ = 7",
  tofu: "×1 = 2 · ×2 = 6 · ×3+ = 0",
  onigiri: "Unique: 1 4 9 16",
  edamame: "1 per opponent with edamame",
  miso: "Discard if others played",
  chopsticks: "Swap for 2",
  soy: "Most colours: 4",
  tea: "1 per card in biggest set",
  menu: "Draw 4, play 1",
  spoon: "Ask for any card",
  specialOrder: "Copies a card you played",
  takeout: "Flip played cards: 2 each",
  wasabi: "Next nigiri ×3",
  pudding: "Most 6 · least −6",
  greenTea: "×4 = 12",
  fruit: "Per type: −2 0 1 3 6 10",
};

export type Category = "nigiri" | "rolls" | "appetizer" | "special" | "dessert";

export const CATEGORY: Record<Kind, Category> = {
  nigiri: "nigiri",
  maki: "rolls",
  temaki: "rolls",
  uramaki: "rolls",
  tempura: "appetizer",
  sashimi: "appetizer",
  dumpling: "appetizer",
  eel: "appetizer",
  tofu: "appetizer",
  onigiri: "appetizer",
  edamame: "appetizer",
  miso: "appetizer",
  chopsticks: "special",
  soy: "special",
  tea: "special",
  menu: "special",
  spoon: "special",
  specialOrder: "special",
  takeout: "special",
  wasabi: "special",
  pudding: "dessert",
  greenTea: "dessert",
  fruit: "dessert",
};

export interface MenuPreset {
  id: string;
  name: string;
  summary: string;
  // Everything except nigiri: one roll, three appetizers, two specials and one dessert.
  cards: Kind[];
}

export const PRESETS: MenuPreset[] = [
  {
    id: "myFirstMeal",
    name: "My First Meal",
    summary: "A mellow menu that goes down easy for first-time players.",
    cards: ["maki", "tempura", "sashimi", "miso", "wasabi", "tea", "greenTea"],
  },
  {
    id: "sushiGo",
    name: "Sushi Go!",
    summary: "The classic menu from the original game.",
    cards: ["maki", "tempura", "sashimi", "dumpling", "chopsticks", "wasabi", "pudding"],
  },
  {
    id: "partySampler",
    name: "Party Sampler",
    summary: "Taste what's new in Sushi Go Party!",
    cards: ["temaki", "tempura", "dumpling", "tofu", "wasabi", "menu", "greenTea"],
  },
  {
    id: "masterMenu",
    name: "Master Menu",
    summary: "For seasoned Sushi Go! players who want to think.",
    cards: ["temaki", "onigiri", "tofu", "sashimi", "spoon", "takeout", "fruit"],
  },
  {
    id: "cutthroatCombo",
    name: "Cutthroat Combo",
    summary: "Interactive and in your face!",
    cards: ["temaki", "eel", "tofu", "miso", "spoon", "soy", "pudding"],
  },
  {
    id: "bigBanquet",
    name: "Big Banquet",
    summary: "Works well with 6–8 players.",
    cards: ["maki", "tempura", "dumpling", "eel", "spoon", "chopsticks", "greenTea"],
  },
  {
    id: "dinnerForTwo",
    name: "Dinner for Two",
    summary: "Works well with 2 players.",
    cards: ["uramaki", "onigiri", "tofu", "miso", "menu", "specialOrder", "fruit"],
  },
  {
    id: "pointsPlatter",
    name: "Points Platter",
    summary: "Score big points!",
    cards: ["uramaki", "onigiri", "dumpling", "edamame", "specialOrder", "tea", "greenTea"],
  },
];

// What every menu is made of, besides nigiri (rulebook p.3): how many of each category.
export const MENU_SHAPE: { category: Category; count: number; kinds: Kind[] }[] = [
  { category: "rolls", count: 1, kinds: ROLL_KINDS },
  { category: "appetizer", count: 3, kinds: APPETIZER_KINDS },
  { category: "special", count: 2, kinds: SPECIAL_KINDS },
  { category: "dessert", count: 1, kinds: DESSERT_KINDS },
];
export const CUSTOM_MENU = "custom";

// A menu the host put together. Throws unless it has exactly the cards a menu needs, so it
// plays by the same rules as the printed menus.
export function customMenu(cards: unknown): MenuPreset {
  if (!Array.isArray(cards)) throw new Error("Choose the cards for your menu");
  const chosen = MENU_SHAPE.flatMap(({ category, count, kinds }) => {
    const found = kinds.filter((k) => cards.includes(k));
    if (found.length !== count) throw new Error(`Your menu needs ${count} ${category.replace(/s$/, "")} card${count > 1 ? "s" : ""}`);
    return found;
  });
  if (cards.length !== chosen.length) throw new Error("Your menu has a card that doesn't belong in it");
  return { id: CUSTOM_MENU, name: "Custom menu", summary: "", cards: chosen };
}

// Returns why a menu can't be played with this many players, or null if it can.
export function menuProblem(preset: MenuPreset, players: number): string | null {
  if (players >= 7 && preset.cards.some((k) => k === "menu" || k === "specialOrder")) {
    return "Menu and special order can't be used with 7–8 players.";
  }
  if (players === 2 && preset.cards.some((k) => k === "spoon" || k === "edamame")) {
    return "Spoon and edamame can't be used with 2 players.";
  }
  return null;
}

// Cards in each round's dessert shuffle (rulebook p.4). Index 0 is round 1.
export function dessertDraw(players: number, round: number): number {
  const table = players <= 5 ? [5, 3, 2] : [7, 5, 3];
  return table[round - 1];
}

export function handSize(players: number): number {
  if (players <= 3) return 10;
  if (players <= 5) return 9;
  if (players <= 7) return 8;
  return 7;
}

const capitalise = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

// Variant names, e.g. "Salmon nigiri". Kinds without a variant use their plain name.
const VARIANT_LABEL: Partial<Record<Kind, (v: string) => string>> = {
  nigiri: (v) => `${capitalise(v)} nigiri`,
  maki: (v) => `${NAME.maki} \u00d7${v}`,
  uramaki: (v) => `${NAME.uramaki} \u00d7${v}`,
  onigiri: (v) => `${capitalise(v)} onigiri`,
  fruit: (v) => {
    const [a, b] = fruitsOf(v);
    if (!b) return capitalise(a);
    return a === b ? `Double ${a}` : `${capitalise(a)} & ${b}`;
  },
};

export function label(kind: Kind, v?: string): string {
  const variant = VARIANT_LABEL[kind];
  if (v === undefined || variant === undefined) return NAME[kind];
  return variant(v);
}
