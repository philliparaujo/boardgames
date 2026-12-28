import { audio, isMuted, swish, tone } from "../ticketToRide/sounds";
import { DuoState } from "./types";

// Sound effects for Everdell Duo: small Web Audio synth sounds, no audio files.
export type DuoSound = "draw" | "play" | "worker" | "event" | "season" | "yourTurn" | "gameWon" | "gameLost";

export function playDuoSound(name: DuoSound, delay = 0) {
  if (isMuted()) return;
  const c = audio();
  if (!c || c.state !== "running") return;
  const d = delay;
  switch (name) {
    case "draw":
      swish(c, d, 0.11, 0.13);
      break;
    case "play":
      // A card slid into the city, then set down.
      swish(c, d, 0.09, 0.11);
      tone(c, 330, d + 0.09, 0.12, "triangle", 0.16);
      tone(c, 494, d + 0.17, 0.18, "triangle", 0.14);
      break;
    case "worker":
      // A wooden figure on the board.
      tone(c, 420, d, 0.06, "sine", 0.28, 210);
      tone(c, 620, d + 0.09, 0.05, "sine", 0.16, 380);
      break;
    case "event":
      [659, 831, 988].forEach((f, i) => tone(c, f, d + i * 0.09, 0.28, "triangle", 0.16));
      break;
    case "season":
      [392, 494, 587, 784].forEach((f, i) => tone(c, f, d + i * 0.13, 0.4, "sine", 0.15));
      break;
    case "yourTurn":
      tone(c, 880, d, 0.18, "sine", 0.2);
      tone(c, 1175, d + 0.15, 0.35, "sine", 0.2);
      break;
    case "gameWon":
      [523, 659, 784, 1047].forEach((f, i) => tone(c, f, d + i * 0.14, 0.3, "triangle", 0.2));
      break;
    case "gameLost":
      [392, 330, 262].forEach((f, i) => tone(c, f, d + i * 0.2, 0.35, "triangle", 0.16));
      break;
  }
}

// Whose move the game is waiting for.
const mover = (s: DuoState) => (s.results ? null : (s.pending?.player ?? s.current));
const cards = (s: DuoState, where: "hand" | "city") => Object.values(s.players).reduce((n, p) => n + p[where].length, 0);

// Sounds for what changed between two states, in play order: the move, then what it led to.
export function duoSounds(prev: DuoState, next: DuoState, me: string): DuoSound[] {
  const sounds: DuoSound[] = [];
  const claimed = (s: DuoState) => s.events.filter((e) => e.claimedBy).length;
  if (claimed(next) > claimed(prev)) sounds.push("event");
  else if (next.workers.length > prev.workers.length) sounds.push("worker");
  else if (cards(next, "city") > cards(prev, "city")) sounds.push("play");
  else if (cards(next, "hand") > cards(prev, "hand")) sounds.push("draw");

  if (next.results && !prev.results) {
    if (next.players[me]) sounds.push(next.results.winners.includes(me) ? "gameWon" : "gameLost");
    return sounds;
  }
  if (next.season !== prev.season) sounds.push("season");
  if (mover(next) === me && mover(prev) !== me) sounds.push("yourTurn");
  return sounds;
}
