import { bestHand, cardLabel, compareScores, newDeck } from "./cards";

const hand = (cards: string) => bestHand(cards.split(" "));
const beats = (a: string, b: string) => compareScores(hand(a).score, hand(b).score);

describe("cards", () => {
  it("builds a full deck of distinct cards", () => {
    const deck = newDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck).size).toBe(52);
  });

  it("labels cards with suit symbols", () => {
    expect(cardLabel("As")).toBe("A♠");
    expect(cardLabel("Th")).toBe("10♥");
  });

  it.each([
    ["As Ks Qs Js Ts 2c 3d", "Royal flush"],
    ["9h 8h 7h 6h 5h Ac Ad", "Straight flush, nine high"],
    ["Ah 2h 3h 4h 5h Kc Kd", "Straight flush, five high"],
    ["7c 7d 7h 7s Kd 2c 3c", "Four of a kind, sevens"],
    ["Kc Kd Kh 7s 7d 2c 2d", "Full house, kings full of sevens"],
    ["Ah 9h 7h 4h 2h Ks Qd", "Flush, ace high"],
    ["9c 8d 7h 6s 5c Kd 2c", "Straight, nine high"],
    ["Ac 2d 3h 4s 5c Kd 9c", "Straight, five high"],
    ["Qc Qd Qh 9s 5c 3d 2c", "Three of a kind, queens"],
    ["Kc Kd 7h 7s 5c 5d 2c", "Two pair, kings and sevens"],
    ["Jc Jd 9h 7s 5c 3d 2c", "Pair of jacks"],
    ["Ac Jd 9h 7s 5c 3d 2h", "High card, ace"],
  ])("names %s as %s", (cards, name) => {
    expect(hand(cards).name).toBe(name);
  });

  it("names hands from fewer than five cards", () => {
    expect(hand("Ac Ad").name).toBe("Pair of aces");
    expect(hand("Kc 7d").name).toBe("High card, king");
  });

  it("ranks categories in order", () => {
    expect(beats("Ac 2d 3h 4s 5c Kd 9c", "Qc Qd Qh 9s 5c 3d 2c")).toBeGreaterThan(0); // straight > trips
    expect(beats("Ah 9h 7h 4h 2h Ks Qd", "Kc Kd Kh 7s 7d 2c 2d")).toBeLessThan(0); // flush < full house
  });

  it("breaks ties with kickers", () => {
    expect(beats("Ac Ad Kh 7s 5c 3d 2h", "As Ah Qh 7d 5d 3c 2c")).toBeGreaterThan(0);
    // The wheel is the lowest straight.
    expect(beats("Ac 2d 3h 4s 5c Kd Kc", "2c 3d 4h 5s 6c Qd Qc")).toBeLessThan(0);
    // Only five cards count: the sixth-best card doesn't break a tie.
    expect(beats("Ac Kd Qh Js 9c 4d 3h", "As Kh Qd Jc 9d 2c 3c")).toBe(0);
  });

  it("uses the board when it beats both hands", () => {
    // Board straight; neither player's hole cards improve it.
    expect(beats("9c 8d 7h 6s 5c 2d 2h", "9d 8c 7s 6h 5d 3c 3d")).toBe(0);
  });
});
