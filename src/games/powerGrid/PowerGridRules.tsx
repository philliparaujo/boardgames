// In-app rules summary, following the Power Grid rulebook (Recharged edition).
export function PowerGridRules() {
  return (
    <details>
      <summary>
        <strong>Rules</strong>
      </summary>

      <h4>Goal</h4>
      <p>
        Build a network of cities and power it. Each round you earn coins for
        the cities you power. The game ends when a player reaches the city count
        for the number of players. Then whoever can power the most cities wins,
        and money breaks ties.
      </p>

      <h4>Each round has five phases</h4>
      <ol>
        <li>
          <strong>Player order.</strong> Most cities first. Ties go to the
          player with the highest-numbered plant.
        </li>
        <li>
          <strong>Auction.</strong> In order, click a blue plant card to auction
          it, or pass. The minimum bid is the plant's number. Others bid higher
          or pass, and passing is final for this phase. The last bidder pays
          their last bid. Each player buys at most one plant per round. The
          plant card with a green <em>1 E</em> tag is discounted: its minimum
          bid is 1 this phase.
        </li>
        <li>
          <strong>Buy resources.</strong> In reverse order, buy tokens for your
          plants (see below).
        </li>
        <li>
          <strong>Build.</strong> In reverse order, add houses. Your first city
          can be anywhere. Later cities must connect to your network, and you
          pay the cheapest connection cost plus the house price.
        </li>
        <li>
          <strong>Bureaucracy.</strong> In order, pick the plants to run. Each
          uses its tokens and powers its cities. You earn the payout for the
          cities you power. Zero cities still pays 10. Then the resource market
          is restocked and the plant market is updated.
        </li>
      </ol>

      <h4>Resources and prices</h4>
      <ul>
        <li>
          Each resource is a track of price spaces. The number on a space is the
          price of one token there, in coins.
        </li>
        <li>
          The small pieces on a space are the tokens on it. Dotted outlines are
          empty slots. A space holds up to 3 tokens (1 for uranium).
        </li>
        <li>
          You don't buy in batches. Choose how many tokens you want (up to what
          your plant can hold), and you pay the price of each one. The cheapest
          tokens go first. Buying empties the cheap spaces, which makes the next
          token dearer.
        </li>
        <li>
          Each plant holds up to twice the tokens it needs to run. Hybrids take
          coal or oil, in any mix.
        </li>
        <li>
          Used tokens go to the supply, not back onto the market. Each round the
          market is restocked from the supply, filling the most expensive empty
          spaces first.
        </li>
      </ul>

      <h4>Map</h4>
      <ul>
        <li>
          The map of Germany has six regions of seven cities. Only some are in
          play: three regions with two or three players, four with four players,
          five with five or six. The regions are touching and are picked at
          random when the game starts. Cities in other regions are faded and
          can't be built in or linked through.
        </li>
        <li>
          Connection costs run from 0 to 21 and are paid on top of the house
          price.
        </li>
      </ul>

      <h4>Plants</h4>
      <ul>
        <li>
          Each plant's number is its minimum bid. Its card shows the fuel it
          burns, the tokens it needs, and the cities it powers.
        </li>
        <li>
          You may own at most four plants (three with five or six players).
          Buying one more means scrapping one of your others.
        </li>
        <li>Eco plants (green) need no fuel.</li>
      </ul>

      <h4>Steps</h4>
      <ul>
        <li>
          <strong>Step 1</strong> to start: one house per city, with a first
          house costing 10.
        </li>
        <li>
          <strong>Step 2</strong> starts at the beginning of Bureaucracy, once a
          player has connected 7 cities (6 with six players). Two houses per
          city, the second costing 15.
        </li>
        <li>
          <strong>Step 3</strong> starts when the Step 3 card is drawn from the
          plant stack. Three houses per city, the third costing 20. Only six
          plants are in the market, and all six can be auctioned.
        </li>
      </ul>

      <h4>End of game</h4>
      <p>
        The game ends after the build phase in which a player reaches the city
        count: 18 with two players, 17 with three or four, 15 with five, 14 with
        six. The final Bureaucracy is for scoring only, with no income.
      </p>
    </details>
  );
}
