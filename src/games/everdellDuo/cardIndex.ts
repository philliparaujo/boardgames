// Each card's full text from the official Everdell Duo card index (V05, 2025-05-27).
// The short text on the card faces is in data.ts.
export const LOCATION_INDEX: [string, string[]][] = [
  ["Events", [
    "You may only place a worker here if you meet the requirements shown on the corresponding Event tile above the board. Take the Event tile and place it next to your city, and gain the resource shown, or draw a card from the deck, or pick a card from the Meadow and replenish, as indicated.",
  ]],
  ["Farm locations", [
    "Gain 3 wood.",
    "Gain 2 resin or 2 berries. You may not gain one of each.",
    "Draw one card from the deck and gain one of any resource.",
    "Pick a card from the Meadow and replenish, and gain 1 Occupied token.",
  ]],
  ["River locations", [
    "Activate two different green Production cards in your city.",
    "Activate two different green Production cards in the Meadow. This may be used to activate the Storehouse, then any resources on the Storehouse will remain there when the card is played.",
    "Activate any deployed worker for yourself, either yours or an opponent's (including skunks). This may not be used to steal an Event that your opponent has claimed.",
    "Discard 1 card from your hand to activate two different Farm locations on the board.",
    "Draw 1 card from the deck, then you may play any eligible card for 1 fewer resource.",
    "Draw 1 card from the Meadow, then you may play any eligible card for 1 fewer resource. Replenish the Meadow space only after you have played a card.",
    "Play any eligible card for 2 fewer resources.",
    "Trade in one resource of any kind from your supply to gain 3 resources of any kind(s) from the general supply.",
    "For all other river locations, gain the resources shown.",
  ]],
];

export const CARD_INDEX: Record<string, string> = {
  barn:
    "When played and when activated, gain 1 berry.",
  carnival:
    "When played and when activated, you may activate 1 green production card in the Meadow.",
  fairgrounds:
    "When played and when activated, draw 1 card from the deck and gain 1 berry.",
  ferry:
    "When played and when activated, draw 1 card from the Meadow and gain 1 pebble.",
  generalstore:
    "When played and when activated, gain 1 of any resource.",
  harbor:
    "When played and when activated, gain 2 different resources from these options: twig, resin, pebble, or berry.",
  mine:
    "When played and when activated, gain 1 pebble.",
  resinrefinery:
    "When played and when activated, gain 1 resin.",
  scurrblestadium:
    "When played and when activated, draw 2 cards from the deck.",
  storehouse:
    "When played and when activated, either place 2 of any combination of resources on this card from the general supply, or gain all resources on this card. Resources on this card do not count as being in your supply and cannot be spent while on the card, and do not count for Architect.",
  teahouse:
    "When played and when activated, gain 2 point tokens.",
  twigbarge:
    "When played and when activated, gain 2 twigs.",
  cemetery:
    "When you place a worker here, you may look at the top 4 cards of the discard pile, then you may play 1 of those for 4 fewer resources. Return the rest of the cards to the discard pile.",
  chapel:
    "When you place a worker here, draw 1 card from the deck, draw 1 card from the Meadow, gain 1 of any resource, and gain 1 point token.",
  inn:
    "When you place a worker here, you may play a card by the Moon token for 3 fewer resources.",
  locomotive:
    "When you place a worker here, you may play a card by the Sun token for 3 fewer resources.",
  lookout:
    "When you place a worker here, you may activate 1 Farm location on the board (whether occupied or not) and gain 1 point token.",
  market:
    "When you place a worker here, gain 1 twig, 1 resin, 1 pebble, and 1 berry.",
  postoffice:
    "When you place a worker here, you may discard 1 card from your hand to gain a total of 3 of any resources and gain 1 point token.",
  bank:
    "At game end, worth 1 bonus point for every 3 point tokens that you have.",
  castle:
    "At game end, worth 1 bonus point for each Construction in your city, including this Castle.",
  evertree:
    "At game end, worth 2 bonus points for each purple Prosperity card in your city, including this Ever Tree.",
  hallofrecords:
    "At game end, worth 1 bonus point for each blue Governance card in your city.",
  hiddenspring:
    "At game end, worth 2 bonus points for each tan Traveler card in your city.",
  palace:
    "At game end, worth 2 bonus points for every card color that you have at least 3 of in your city.",
  theater:
    "At game end, worth 2 bonus points for each occupied token that you have. Tokens in play on constructs in your city and tokens you have not used both still count.",
  bridge:
    "When played, place 3 point tokens from the general supply on this card. While taking the \"Place a Worker\" action, you may spend 1 from here to place that worker on an occupied location. This cannot be used on Events in competitive mode (and does not apply in Challenge mode), but it can be used for Events in the Campaign. Remaining point tokens are scored at the end of the game.",
  clocktower:
    "When played, place 2 point tokens from the general supply on this card. When you are placing a worker on one of the Farm locations on the board, you may spend up to 1 of these point tokens to activate that space twice. Remaining point tokens are scored at the end of the game.",
  courthouse:
    "When played, place 3 point tokens from the general supply on this card. When playing a card, you may spend up to 1 point token from here to decrease the cost by 1 of any resource. This card ability may be combined with card-playing abilities that have a star on them. Remaining point tokens are scored at the end of the game.",
  crane:
    "You must discard a card from your hand to play the Crane. On a future turn, you may discard the Crane from your city to play a Construction for 3 fewer resources of any type.",
  dungeon:
    "You may place 1 Critter card from your hand beneath this Dungeon to play a different card (from your hand or the Meadow) for 3 fewer resources. You may do this up to 2 times in the game. Cards under this Dungeon do not count for anything in your city.",
  gazette:
    "After you play a card from your hand, gain 1 point token.",
  skybridge:
    "After the other player plays a Construction, gain 1 point token. If playing solo, you gain the point token when you play a Construction.",
  airballoon:
    "When played, you may activate any red Destination card in the Meadow or either city without placing a worker. If in an opponent's city, they do not gain a point token from the supply.",
  greenhouse:
    "When played, you may activate up to 2 different green Production cards in your city. You may not activate the same card twice.",
  hotel:
    "When played, for each Critter card in your hand, gain 1 of any resource or 1 point token, for a maximum of 5 Critters. You must show those cards to your opponent.",
  monastery:
    "When played, you may pay 1 of any resource and discard 1 card from your hand to gain 3 point tokens. You may do this up to 2 times when played.",
  pirateship:
    "You must discard a card from your hand to play this Pirate Ship. When played, activate any location occupied by the other player (including the skunks), except for Events.",
  road:
    "When played, draw 2 cards from the deck and gain 1 occupied token.",
  wall:
    "When played, gain 1 point token for each Construction in your city, including this Wall, to a maximum of 5.",
  baker:
    "When played and when activated, you may pay up to 2 berries to gain 1 of any resource and a point token for each berry paid. The resources may be different.",
  bargetoad:
    "When played and when activated, gain 1 twig or 1 resin.",
  chipsweep:
    "When played and when activated, you may activate 1 other green Production card in your city.",
  doctor:
    "When played and when activated, you may pay up to 2 berries to gain 2 point tokens for each berry paid.",
  farmer:
    "When played and when activated, gain 1 of any resource.",
  miller:
    "When played and when activated, gain 1 berry.",
  minermole:
    "When played and when activated, you may activate 1 green Production card in your hand. You must reveal the card to your opponent.",
  monk:
    "When played and when activated, you may pay up to 3 different resources to the supply. Each resource must be unique. Gain 2 point tokens for each resource paid.",
  peddler:
    "When played and when activated, you may pay 1 resource to gain 2 of any kind(s). They may be the same or different.",
  spelunker:
    "When played and when activated, you may discard 1 card from your hand to then draw a card from the deck and gain 1 point token.",
  towncrier:
    "When played and when activated, draw 1 card from the deck.",
  woodcarver:
    "When played and when activated, you may pay up to 2 twigs to gain 1 of any resource and 1 point token for each twig paid.",
  chipsmith:
    "When you place a worker here, you may activate up to 2 different green Production cards in your city.",
  conductor:
    "When you place a worker here, you may activate 1 of the River locations on the board and also gain 1 point token, whether occupied or not.",
  inventor:
    "When you place a worker here, you may pay up to 4 resources. Gain 1 of any resource and 1 point token for each that you pay.",
  mapmaker:
    "When you place a worker here, you may activate any red Destination card in your city or the meadow, whether it is occupied or not.",
  shepherd:
    "When you place a worker here, draw 1 card from the Meadow, gain 1 occupied token, and gain 1 point token.",
  storyteller:
    "When you place a worker here, you may play a card from your hand for 3 less resources.",
  teacher:
    "When you place a worker here, draw 2 cards from the Meadow, then you may play 1 of those for 2 fewer resources.",
  architect:
    "At game end, worth 2 bonus points for each different type of resource you have left over.",
  bard:
    "At game end, worth 2 bonus points for each red Destination card in your city.",
  chancellor:
    "At game end, worth 1 point for each pair of Construction and Critter cards in your city. For example, if you have 3 Constructions and 12 Critters, it is worth 3 bonus points.",
  harvester:
    "At game end, worth 1 bonus point for each green Production card in your city.",
  historian:
    "At game end, worth 1 bonus point for each card you have in your hand.",
  king:
    "At game end, worth 2 bonus points for each Event that you achieved.",
  queen:
    "At game end, worth 1 bonus point for each Critter in your city, including this Queen.",
  diplomat:
    "After the other player plays a Critter, you gain 1 point token. If playing solo, you gain the point token.",
  innkeeper:
    "You must discard a card from your hand to play the Innkeeper, unless you use an Occupied token instead. On a future turn, you may discard the Innkeeper from your city to play a Critter for 3 fewer berries.",
  judge:
    "When playing a card, you may replace 1 of any resource from the listed cost with 1 of any other resource you have. This ability may be combined with Star abilities.",
  masterbuilder:
    "After you play and fully resolve any Construction, then gain either 1 twig, 1 resin, or 1 pebble.",
  shopkeeper:
    "After you play a Critter card and fully resolve it, gain 1 berry. Do not apply this effect to the Shopkeeper.",
  stargazer:
    "After you play a card from the Meadow, gain 1 point token.",
  trailguide:
    "You may place 1 Construction card from your hand beneath this Trail Guide to play a different card (from your hand or the Meadow) for 3 fewer resources. You may do this up to 2 times in the game. Cards under this Trail Guide do not count for anything in your city.",
  fool:
    "You must discard a card from your hand to play this Fool, unless you use an Occupied token instead. Place this Fool into your own city, then you may return an Occupied token from a card in your city to your personal supply.",
  hiredhoof:
    "When played, choose to gain 3 different options from this list: 1 twig, 1 resin, 1 pebble, 1 berry, draw 1 card from the deck, draw 1 card from the Meadow, or gain 1 point token.",
  juggler:
    "When played, you may immediately achieve any unclaimed Event that you are eligible for, even if the location is blocked. Do not gain the reward on the board.",
  messenger:
    "When played, gain 1 point token per Critter in your city, including this Messenger, up to a maximum of 5.",
  postalpigeon:
    "When played, draw 2 cards from the deck. You may then play 1 of those cards for 2 fewer resources. Discard the other card.",
  ranger:
    "When played, you may immediately move one of your deployed workers to a new location and activate it, even if the location is already occupied. You may not take an Event that your opponent has already achieved.",
  wanderer:
    "When played, for each Construction card in your hand, gain 1 of any resource or 1 point token, for a maximum of 5 Constructions. You must show those cards to your opponent.",
};
