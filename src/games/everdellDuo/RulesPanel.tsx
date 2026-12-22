import { Notation, SYMBOLS } from "./CardView";
import { JOURNEY_POINTS } from "./data";

// In-app rules summary of Everdell Duo's competitive mode, as this game plays it.
export function RulesPanel() {
  return (
    <details className="duo-rules">
      <summary>
        <strong>Rules</strong>
      </summary>

      <h4>Goal and setup</h4>
      <ul>
        <li>Build a city of Constructions 🏠 and Critters 🐭. The most points after four seasons wins.</li>
        <li>
          One player is the Hare 🐇 and the other the Tortoise 🐢, at random. Each has 3 workers. The Hare moves
          first, the Tortoise starts with one extra card taken from the Meadow.
        </li>
        <li>
          The Meadow holds 12 face-up cards in two rows. Between the rows is a path with the Sun ☀️ and Moon 🌙,
          which move from left to right.
        </li>
      </ul>

      <h4>On your turn</h4>
      <p>Do one of these. Each action moves the Sun or Moon one space to the right:</p>
      <ul>
        <li>
          <strong>Place a worker</strong>, moving the ☀️ Sun. Use a Farm, a River location, an Event or a red
          Destination card in either city. Each location holds one worker. Visiting a red card in your
          opponent's city gives them 1 point token.
        </li>
        <li>
          <strong>Play a card</strong>, moving the 🌙 Moon. Play it from your hand, or from the Meadow if it's by
          the Sun or by the Moon. Pay the card's cost, shown top left. Green and tan cards take effect as soon as
          they're played. Every effect is optional.
        </li>
        <li>
          <strong>Pick a card</strong>, moving either the ☀️ Sun or the 🌙 Moon. You can draw from the deck or
          take <em>any</em> card from the Meadow. There's no hand limit.
        </li>
      </ul>
      <p>
        <strong>At any time</strong> on your turn, discard cards from your hand in pairs to gain 1 of any
        resource per pair. This doesn't use up your turn.
      </p>

      <h4>Locations</h4>
      <ul>
        <li>
          <strong>Farms</strong>: the same 4 spaces all game.
        </li>
        <li>
          <strong>River</strong>: 2 tiles, changes at the start of each season.
        </li>
        <li>
          <strong>Red Destination cards</strong> in either city.
        </li>
        <li>
          <strong>Events</strong>. To achieve one, use your turn to place a worker on it, which moves the Sun. You
          can do this in any season, as long as you meet its requirement, have a worker left, and the Sun can
          still move. You keep the tile, worth its points at the end of the game, and immediately gain the
          event's reward. Only one player can achieve each Event in a game. Requirements count cards in your city
          unless otherwise specified. The Journey isn't visited: at the end, it goes to whoever has more cards in
          hand and city combined, or nobody on a tie. Events marked * are placeholders, not real tiles.
          <ul>
            <li>
              <strong>"More X + Y (N)"</strong>: your total of the two must be more than your opponent's (a tie
              isn't enough) and at least N, with at least 1 of each.
            </li>
            <li>
              The Juggler achieves an Event without a worker, even an occupied one, but without the board reward.
              The Bridge, the Pirate Ship and the River tile that copies a worker can't be used on Events.
            </li>
          </ul>
        </li>
      </ul>

      <h4>Seasons</h4>
      <p>
        Once the Sun reaches the end, no more workers can be placed. Once the Moon reaches the end, no more cards
        can be played. When both reach the end, the season ends: workers come back, both tokens go back to the
        start, and 2 new River tiles come out. Additionally:
      </p>
      <ul>
        <li>
          <strong>Spring and Autumn</strong>: Production. The Tortoise, then the Hare, activate every green card
          in their city. Then the Hare draws a card (Spring) or gains 1 of any resource (Autumn), and the
          Tortoise moves first.
        </li>
        <li>
          <strong>Summer</strong>: no Production. Each player takes a Meadow card, the Tortoise also gains 1 of
          any resource, and the Hare moves first.
        </li>
        <li>The game ends after Autumn.</li>
      </ul>

      <h4>Card colors</h4>
      <ul>
        <li>
          <Notation text="{green}" /> <strong>Production</strong>: takes effect when played, and again at each
          Production.
        </li>
        <li>
          <Notation text="{red}" /> <strong>Destination</strong>: a location. Place a worker on it to use it.
        </li>
        <li>
          <Notation text="{purple}" /> <strong>Prosperity</strong>: bonus points at the end of the game.
        </li>
        <li>
          <Notation text="{blue}" /> <strong>Governance</strong>: an ongoing ability.
        </li>
        <li>
          <Notation text="{tan}" /> <strong>Traveler</strong>: takes effect once, when played.
        </li>
      </ul>

      <h4>Special ways to play cards</h4>
      <ul>
        <li>
          <strong>★ Star abilities</strong> let you play a card for less, such as the Inn or the Dungeon. Only
          one star ability can be used per card played. The Courthouse and the Judge aren't star abilities, so
          they can be added to one.
        </li>
        <li>
          <strong>Occupied tokens</strong> 🚪: play a Critter for 0 berries by putting an Occupied token on any
          Construction in your city of the same color. You can have only 1 token on each color. You start with
          none, and can only gain them from one Farm tile, the Shepherd, and the Road. You can return one to your
          supply with the Fool.
        </li>
        <li>
          <strong>Discard costs</strong> <Notation text="{discard}" />: the Crane, Pirate Ship, Innkeeper and
          Fool cost no resources. Instead you discard another card from your hand. The Innkeeper and Fool can
          use an Occupied token instead.
        </li>
      </ul>

      <h4>Scoring</h4>
      <ul>
        <li>Points on your cards (bottom right), plus purple card bonuses.</li>
        <li>Point tokens you have, and those left on your cards.</li>
        <li>Events you achieved.</li>
        <li>
          The Journey: {JOURNEY_POINTS} points for the most cards in hand and city combined, or nobody on a tie.
        </li>
        <li>Ties go to the most Events, then the most resources, cards in city, and cards in hand.</li>
      </ul>

      <h4>Card symbols</h4>
      <ul className="duo-symbols">
        <li>
          <Notation text="{pts:2}" /> points scored at game end (on purple cards)
        </li>
        {Object.keys(SYMBOLS).map((k) => (
          <li key={k}>
            {SYMBOLS[k].render()} {SYMBOLS[k].label}
          </li>
        ))}
      </ul>
      <p>Hover over or focus a card for its full text.</p>
    </details>
  );
}
