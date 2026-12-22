import { Notation, SYMBOLS } from "./CardView";
import { LOCATION_INDEX } from "./cardIndex";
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
          One player is the Hare 🐇 and the other the Tortoise 🐢, at random. Each has 3 workers. The Hare starts
          with 3 cards and the Tortoise with 4 (one of them taken from the Meadow). The Hare moves first.
        </li>
        <li>
          The Meadow holds 12 face-up cards in two rows. Between the rows is a path with the Sun ☀️ and Moon 🌙,
          which both start at the left.
        </li>
      </ul>

      <h4>On your turn</h4>
      <p>Do one of these. Each one moves the Sun or the Moon one space to the right:</p>
      <ul>
        <li>
          <strong>Place a worker</strong>, moving the ☀️ Sun. Use a Farm, a River location, an Event or a red
          Destination card in either city. Each location holds one worker. Visiting a red card in your
          opponent's city gives them 1 point token.
        </li>
        <li>
          <strong>Play a card</strong>, moving the 🌙 Moon. Play it from your hand, or from the Meadow if it's{" "}
          <strong>by the Sun or by the Moon</strong>. The tokens sit on the corners between Meadow columns, so each
          one touches the column on its left and the one on its right, top and bottom row: 4 cards. A card in
          those columns is "by" that token, and is marked ☀️ or 🌙 on the board. At the start of a season both
          tokens are on the first space, so only the 2 cards in the first column are reachable. Cards like the
          Inn ("play a card by the 🌙") only reach the cards by that one token. Pay the card's cost, shown top
          left. Green and tan cards take effect as soon as they're played. Every effect is
          optional.
        </li>
        <li>
          <strong>Pick a card</strong> and move <em>either</em> the Sun or the Moon (if one can't move, move the
          other). Draw from the deck, or take any card from the Meadow, even one away from the tokens. There's no
          hand limit.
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
          <strong>River</strong>: 2 tiles, replaced with 2 new ones at the start of each season. Most just give
          resources. The others:
          <ul>
            {LOCATION_INDEX.filter(([title]) => title === "River locations")[0][1].slice(0, -1).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </li>
        <li>
          <strong>Red Destination cards</strong> in either city, as above.
        </li>
      </ul>

      <h4>Events</h4>
      <ul>
        <li>
          The six tiles along the top are locations too. To achieve one, use your turn to <strong>place a
          worker</strong> on it, which moves the Sun. You can do this in any season, as long as you meet its
          requirement at that moment, have a worker left and the Sun can still move.
        </li>
        <li>
          You keep the tile, worth its points at the end of the game, and immediately gain the reward printed
          below it on the board. Only one player can achieve each Event, and it stays achieved.
        </li>
        <li>
          Requirements count cards in your city, unless they say "in hand" or show resources. "3 of one color
          (not green)" means 3 cards of any single color other than green.
        </li>
        <li>
          <strong>"More X + Y (N)"</strong>: your total of the two must be more than your opponent's (a tie isn't
          enough) and at least N, with at least 1 of each.
        </li>
        <li>
          The Juggler achieves an Event without a worker, even an occupied one, but without the board reward. The
          Bridge, the Pirate Ship and the River tile that copies a worker can't be used on Events.
        </li>
        <li>
          The <strong>Journey</strong> isn't visited: at the end, it goes to whoever has more cards in hand and
          city combined, or nobody on a tie.
        </li>
        <li>Events marked * are placeholders, not the real tiles.</li>
      </ul>

      <h4>Seasons</h4>
      <p>
        Once the Sun reaches the end, no more workers can be placed. Once the Moon does, no more cards can be
        played. When both are at the end, the season ends: workers come back, both tokens go back to the start,
        and 2 new River tiles come out.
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
          Construction in your city of the same color. You can have only 1 token on each color: once a green
          Construction holds one, no more tokens can go on green cards, so they can't pay for more green Critters.
          You start with none, and gain them from the Farm that gives them, the Shepherd and the Road. The Fool
          returns one to your supply, freeing its color again.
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
