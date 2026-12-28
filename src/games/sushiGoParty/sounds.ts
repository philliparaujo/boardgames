import { audio, isMuted, swish, tone } from "../ticketToRide/sounds";
import { winnersOf } from "./rules";
import { SgpState } from "./types";

// Sound effects for Sushi Go Party!: small Web Audio synth sounds, no audio files.
export type SgpSound = "pick" | "reveal" | "bonus" | "round" | "yourTurn" | "gameWon" | "gameLost";

export function playSgpSound(name: SgpSound, delay = 0) {
  if (isMuted()) return;
  const c = audio();
  if (!c || c.state !== "running") return;
  const d = delay;
  switch (name) {
    case "pick":
      // A plate set down on the counter.
      tone(c, 1320, d, 0.05, "triangle", 0.14);
      tone(c, 990, d + 0.04, 0.09, "sine", 0.12);
      break;
    case "reveal":
      // Everyone's cards turn over and the hands slide along.
      for (let i = 0; i < 3; i++) swish(c, d + i * 0.08, 0.08, 0.11);
      tone(c, 784, d + 0.22, 0.12, "triangle", 0.13);
      break;
    case "bonus":
      tone(c, 988, d, 0.1, "triangle", 0.15);
      tone(c, 1319, d + 0.09, 0.22, "triangle", 0.15);
      break;
    case "round":
      [523, 659, 784].forEach((f, i) => tone(c, f, d + i * 0.11, 0.25, "triangle", 0.17));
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

// True when the table is waiting for `me` alone: everyone else has picked, or your menu arrived.
function heldUpBy(s: SgpState, me: string): boolean {
  if (s.done) return false;
  if (s.pending) return s.pending.pid === me;
  return s.order.includes(me) && s.order.every((p) => p === me || !!s.picks[p]) && !s.picks[me];
}

// Sounds for what changed between two states, in play order.
export function sgpSounds(prev: SgpState, next: SgpState, me: string): SgpSound[] {
  if (next.done && !prev.done) return next.order.includes(me) ? [winnersOf(next).includes(me) ? "gameWon" : "gameLost"] : ["round"];
  if (next.round !== prev.round) return ["round"];
  const sounds: SgpSound[] = [];
  if (next.turn !== prev.turn) {
    sounds.push("reveal");
    if (next.uramakiPlaces > prev.uramakiPlaces) sounds.push("bonus");
  } else if (next.picks[me] && !prev.picks[me]) sounds.push("pick");
  if (heldUpBy(next, me) && !heldUpBy(prev, me)) sounds.push("yourTurn");
  return sounds;
}
