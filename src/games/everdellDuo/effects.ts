import { cardData } from "./data";
import {
  activateGreens,
  activateLoc,
  activateRed,
  allLocs,
  cardOptions,
  cityOf,
  claimEvent,
  copyWorker,
  Ctx,
  discardChoice,
  discardFromHand,
  draw,
  drawMeadow,
  eventProblem,
  FARM_LOCS,
  from,
  gain,
  gainAny,
  itemCount,
  locIndex,
  locName,
  locOptions,
  log,
  meadowNear,
  meadowOf,
  noResources,
  offerPlay,
  payUnits,
  refill,
  resourceOptions,
  resourceText,
  visit,
} from "./rules";
import { Resource, RESOURCES } from "./types";

// What a card does: green cards when played or activated, tan cards when played, and red
// cards when visited. Blue cards are handled where they apply in rules.ts, and purple ones
// in scoring.ts.
export function effect(ctx: Ctx, p: string, id: string): void {
  const { s } = ctx;
  const me = s.players[p];
  switch (id) {
    // Green constructions
    case "barn":
    case "miller":
      return gain(s, p, "berry", 1);
    case "carnival":
      return activateGreens(ctx, p, 1, () => meadowOf(s, "green"), "in the Meadow");
    case "fairgrounds":
      draw(ctx, p, 1);
      return gain(s, p, "berry", 1);
    case "ferry":
      drawMeadow(ctx, p);
      return gain(s, p, "pebble", 1);
    case "generalstore":
    case "farmer":
      return gainAny(ctx, p, 1);
    case "harbor":
      for (const r of ctx.ask(p, "Gain 2 different resources", resourceOptions(RESOURCES), 2, 2)) {
        gain(s, p, r as Resource, 1);
      }
      return;
    case "mine":
      return gain(s, p, "pebble", 1);
    case "resinrefinery":
      return gain(s, p, "resin", 1);
    case "scurrblestadium":
      draw(ctx, p, 2);
      return;
    case "storehouse":
      return storehouse(ctx, p);
    case "teahouse":
      me.points += 2;
      return;
    case "twigbarge":
      return gain(s, p, "twig", 2);

    // Green critters
    case "baker":
      return swapForPoints(ctx, p, payUnits(ctx, p, "Baker: pay up to 2 berries", 2, ["berry"]).length);
    case "woodcarver":
      return swapForPoints(ctx, p, payUnits(ctx, p, "Woodcarver: pay up to 2 twigs", 2, ["twig"]).length);
    case "bargetoad":
      return gain(s, p, ctx.pick(p, "Gain 1 twig or 1 resin", resourceOptions(["twig", "resin"])) as Resource, 1);
    case "chipsweep":
      return activateGreens(ctx, p, 1, () => cityOf(s, p, "green"), "in your city");
    case "doctor":
      me.points += 2 * payUnits(ctx, p, "Doctor: pay up to 2 berries for 2 points each", 2, ["berry"]).length;
      return;
    case "minermole":
      return activateGreens(ctx, p, 1, () => me.hand.filter((h) => cardData(h).color === "green"), "in your hand");
    case "monk": {
      const have = RESOURCES.filter((r) => me.resources[r] > 0);
      const paid = ctx.ask(p, "Monk: pay up to 3 different resources for 2 points each", resourceOptions(have), 0, 3);
      for (const r of paid) me.resources[r as Resource]--;
      me.points += 2 * paid.length;
      return;
    }
    case "peddler":
      if (payUnits(ctx, p, "Peddler: pay 1 resource to gain 2 of any?", 1).length > 0) gainAny(ctx, p, 2);
      return;
    case "spelunker":
      if (discardChoice(ctx, p, "Spelunker: discard 1 card to draw 1 card and gain 1 point?", true)) {
        draw(ctx, p, 1);
        me.points++;
      }
      return;
    case "towncrier":
      draw(ctx, p, 1);
      return;

    // Red constructions
    case "cemetery": {
      const top = s.discard.slice(-4);
      if (top.length > 0) ctx.revealed = true;
      return offerPlay(ctx, p, from("discard", top), { discount: 4, star: true });
    }
    case "chapel":
      draw(ctx, p, 1);
      drawMeadow(ctx, p);
      gainAny(ctx, p, 1);
      me.points++;
      return;
    case "inn":
      return offerPlay(ctx, p, from("meadow", meadowNear(s, s.moon)), { discount: 3, star: true });
    case "locomotive":
      return offerPlay(ctx, p, from("meadow", meadowNear(s, s.sun)), { discount: 3, star: true });
    case "lookout": {
      const locs = FARM_LOCS.filter((l) => !ctx.busy(l));
      const loc = ctx.pick(p, "Activate which Farm location?", locOptions(s, locs), true);
      if (loc) activateLoc(ctx, p, loc);
      me.points++;
      return;
    }
    case "market":
      for (const r of RESOURCES) gain(s, p, r, 1);
      return;
    case "postoffice":
      if (discardChoice(ctx, p, "Post Office: discard 1 card to gain 3 resources and 1 point?", true)) {
        gainAny(ctx, p, 3);
        me.points++;
      }
      return;

    // Red critters
    case "chipsmith":
      return activateGreens(ctx, p, 2, () => cityOf(s, p, "green"), "in your city");
    case "conductor": {
      const locs = s.river.map((_, i) => `river:${i}`).filter((l) => !ctx.busy(l));
      const loc = ctx.pick(p, "Activate which River location?", locOptions(s, locs), true);
      if (loc) activateLoc(ctx, p, loc);
      me.points++;
      return;
    }
    case "inventor":
      return swapForPoints(ctx, p, payUnits(ctx, p, "Inventor: pay up to 4 resources", 4).length);
    case "mapmaker":
      return activateRed(ctx, p, [...cityOf(s, p, "red"), ...meadowOf(s, "red")]);
    case "shepherd":
      drawMeadow(ctx, p);
      me.occupied++;
      me.points++;
      return;
    case "storyteller":
      return offerPlay(ctx, p, from("hand", me.hand), { discount: 3, star: true });
    case "teacher": {
      ctx.holdMeadow++;
      const got = [drawMeadow(ctx, p), drawMeadow(ctx, p)].filter((c): c is string => c !== null);
      ctx.holdMeadow--;
      refill(ctx);
      return offerPlay(ctx, p, from("hand", got), { discount: 2, star: true });
    }

    // Tan constructions
    case "airballoon":
      return activateRed(ctx, p, [...cityOf(s, s.hare, "red"), ...cityOf(s, s.tortoise, "red"), ...meadowOf(s, "red")]);
    case "greenhouse":
      return activateGreens(ctx, p, 2, () => cityOf(s, p, "green"), "in your city");
    case "hotel":
      return gainPerCard(ctx, p, "critter");
    case "monastery":
      for (let i = 1; i <= 2 && me.hand.length > 0; i++) {
        const prompt = `Monastery: pay 1 resource and discard 1 card for 3 points? (${i} of 2)`;
        if (payUnits(ctx, p, prompt, 1).length === 0) return;
        discardChoice(ctx, p, "Discard which card?", false);
        me.points += 3;
      }
      return;
    case "pirateship":
      return copyWorker(ctx, p, s.workers.filter((w) => w.player !== p).map((w) => w.loc));
    case "road":
      draw(ctx, p, 2);
      me.occupied++;
      return;
    case "wall":
      me.points += Math.min(5, itemCount(s, p, "construction"));
      return;

    // Tan critters
    case "fool": {
      const homes = me.city.filter((c) => s.housed.indexOf(c) !== -1);
      const home = ctx.pick(p, "Return an Occupied token to your supply?", cardOptions(homes), true);
      if (home) {
        s.housed = s.housed.filter((h) => h !== home);
        me.occupied++;
      }
      return;
    }
    case "hiredhoof": {
      const options = [
        ...resourceOptions(RESOURCES),
        { id: "deck", label: "Draw 1 card" },
        { id: "meadow", label: "Draw 1 Meadow card" },
        { id: "point", label: "1 point" },
      ];
      for (const got of ctx.ask(p, "Choose 3 different rewards", options, 3, 3)) {
        if (got === "deck") draw(ctx, p, 1);
        else if (got === "meadow") drawMeadow(ctx, p);
        else if (got === "point") me.points++;
        else gain(s, p, got as Resource, 1);
      }
      return;
    }
    case "juggler": {
      const open = s.events.map((_, i) => `event:${i}`).filter((_, i) => !eventProblem(s, p, i));
      const loc = ctx.pick(p, "Achieve which Event?", locOptions(s, open), true);
      if (loc) claimEvent(s, p, locIndex(loc));
      return;
    }
    case "messenger":
      me.points += Math.min(5, itemCount(s, p, "critter"));
      return;
    case "postalpigeon": {
      const got = draw(ctx, p, 2);
      offerPlay(ctx, p, from("hand", got), { discount: 2, star: true });
      return discardFromHand(s, p, got.filter((c) => me.hand.indexOf(c) !== -1));
    }
    case "ranger": {
      const mine = s.workers.filter((w) => w.player === p).map((w) => w.loc);
      const options = locOptions(s, mine.filter((l, i) => mine.indexOf(l) === i));
      const start = ctx.pick(p, "Move which worker?", options, true);
      if (!start) return;
      const open = allLocs(s).filter(
        (l) => l !== start && (l.indexOf("event:") !== 0 || !eventProblem(s, p, locIndex(l))),
      );
      const to = ctx.pick(p, "Move it to which location?", locOptions(s, open))!;
      s.workers.filter((w) => w.player === p && w.loc === start)[0].loc = to;
      log(s, p, `moved a worker: ${locName(s, to)}`);
      return visit(ctx, p, to);
    }
    case "wanderer":
      return gainPerCard(ctx, p, "construction");
    default:
      throw new Error(`${cardData(id).name} has no effect to activate`);
  }
}

// Gain 1 resource or 1 point for each card of this type in hand, up to 5.
function gainPerCard(ctx: Ctx, p: string, type: "critter" | "construction") {
  const { s } = ctx;
  const shown = s.players[p].hand.filter((h) => cardData(h).type === type).slice(0, 5);
  if (shown.length > 0) log(s, p, `showed ${shown.map((c) => cardData(c).name).join(", ")}`);
  const options = [...resourceOptions(RESOURCES), { id: "point", label: "1 point" }];
  for (let i = 1; i <= shown.length; i++) {
    const got = ctx.pick(p, `Gain 1 resource or 1 point (${i} of ${shown.length})`, options);
    if (got === "point") s.players[p].points++;
    else gain(s, p, got as Resource, 1);
  }
}

function storehouse(ctx: Ctx, p: string) {
  const { s } = ctx;
  const options = [{ id: "place", label: "Place 2 resources on it" }];
  if (RESOURCES.some((r) => s.storehouse[r] > 0)) {
    options.push({ id: "take", label: `Take ${resourceText(s.storehouse)}` });
  }
  if (ctx.pick(p, "Storehouse", options) === "take") {
    for (const r of RESOURCES) gain(s, p, r, s.storehouse[r]);
    s.storehouse = noResources();
    return;
  }
  for (let i = 1; i <= 2; i++) {
    const r = ctx.pick(p, `Place a resource on the Storehouse (${i} of 2)`, resourceOptions(RESOURCES));
    s.storehouse[r as Resource]++;
  }
}

// "Gain 1 of any resource and 1 point for each resource paid".
function swapForPoints(ctx: Ctx, p: string, paid: number) {
  gainAny(ctx, p, paid);
  ctx.s.players[p].points += paid;
}
