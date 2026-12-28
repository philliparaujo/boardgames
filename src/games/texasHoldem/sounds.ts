import { useCallback, useEffect, useRef, useState } from "react";
import { audio, isMuted, setMuted, swish, tone, unlockAudio } from "../ticketToRide/sounds";
import { sameData } from "../../utils/canonical";
import { HoldemState } from "./types";

// Sound effects for Texas Hold'em: small Web Audio synth sounds (no audio files), sharing
// Ticket to Ride's synth and its mute setting.

export type HoldemSound =
  | "deal" // a new hand is dealt
  | "fold"
  | "check"
  | "chips" // a bet, call or raise
  | "allIn"
  | "flop"
  | "card" // the turn or the river
  | "pot" // someone else wins a pot
  | "win" // you win a pot
  | "yourTurn"
  | "gameWon"
  | "gameLost";

// A chip landing on the felt.
function clink(c: AudioContext, d: number, volume = 0.1) {
  tone(c, 2900 + Math.random() * 500, d, 0.05, "triangle", volume);
  tone(c, 4100 + Math.random() * 400, d + 0.012, 0.04, "sine", volume * 0.6);
}

export function playHoldemSound(name: HoldemSound, delay = 0) {
  if (isMuted()) return;
  const c = audio();
  if (!c || c.state !== "running") return;
  const d = delay;
  switch (name) {
    case "deal":
      for (let i = 0; i < 4; i++) swish(c, d + i * 0.07, 0.07, 0.1);
      break;
    case "fold":
      swish(c, d, 0.2, 0.07);
      break;
    case "check":
      // Two knocks on the table.
      tone(c, 170, d, 0.07, "sine", 0.35, 90);
      tone(c, 170, d + 0.13, 0.07, "sine", 0.35, 90);
      break;
    case "chips":
      for (let i = 0; i < 3; i++) clink(c, d + i * 0.06);
      break;
    case "allIn":
      tone(c, 80, d, 0.3, "sine", 0.3);
      for (let i = 0; i < 9; i++) clink(c, d + 0.04 + i * 0.045, 0.09);
      break;
    case "flop":
      for (let i = 0; i < 3; i++) swish(c, d + i * 0.12, 0.09, 0.12);
      break;
    case "card":
      swish(c, d, 0.1, 0.12);
      break;
    case "pot":
      for (let i = 0; i < 6; i++) clink(c, d + i * 0.05, 0.07);
      break;
    case "win":
      for (let i = 0; i < 8; i++) clink(c, d + i * 0.04, 0.09);
      tone(c, 659, d + 0.35, 0.15, "triangle", 0.18);
      tone(c, 988, d + 0.47, 0.3, "triangle", 0.18);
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

// Sounds for what changed between two snapshots of the game, in play order: what the player
// whose turn it was did, the cards dealt, the pot being paid, then your turn. The first
// snapshot (prev === null) is silent.
export function holdemSounds(prev: HoldemState | null, next: HoldemState, me: string): HoldemSound[] {
  // A predicted state and the confirmed copy of it look the same: nothing happened.
  if (!prev || sameData(prev, next)) return [];
  const sounds: HoldemSound[] = [];

  if (next.hand !== prev.hand) {
    sounds.push("deal");
  } else {
    const actor = prev.current;
    if (actor && next.seats[actor] && prev.seats[actor]) {
      const before = prev.seats[actor];
      const after = next.seats[actor];
      if (after.folded && !before.folded) sounds.push("fold");
      else if (after.committed > before.committed) sounds.push(after.allIn ? "allIn" : "chips");
      else sounds.push("check");
    }
    // Cards dealt, including several streets at once when everyone is all-in.
    if (prev.board.length < 3 && next.board.length >= 3) sounds.push("flop");
    for (let n = Math.max(prev.board.length, 3); n < next.board.length; n++) sounds.push("card");
    if (next.result && !prev.result) sounds.push(next.result.won[me] ? "win" : "pot");
  }

  if (next.winner && !prev.winner) {
    if (next.seats[me]) sounds.push(next.winner === me ? "gameWon" : "gameLost");
    return sounds;
  }
  if (next.current === me && prev.current !== me) sounds.push("yourTurn");
  return sounds;
}

const DEBOUNCE_MS = 150;

// Plays sounds for changes between consecutive game states. Diffing against the last state
// seen means a predicted state and the matching confirmed one only sound once. Changes
// within DEBOUNCE_MS of each other are played as one.
export function useHoldemSounds(
  state: HoldemState | undefined,
  me: string,
): { muted: boolean; toggleMute: () => void } {
  const [muted, setMutedState] = useState(isMuted);
  const prev = useRef<HoldemState | null>(null);
  const base = useRef<HoldemState | null>(null);
  const latest = useRef<HoldemState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const meRef = useRef(me);
  meRef.current = me;

  // Audio can only start after a user gesture.
  useEffect(() => {
    window.addEventListener("pointerdown", unlockAudio);
    window.addEventListener("keydown", unlockAudio);
    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
    };
  }, []);

  useEffect(() => {
    if (!state || state === prev.current) return;
    const before = prev.current;
    prev.current = state;
    if (!before) return;
    if (!timer.current) base.current = before;
    latest.current = state;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      let at = 0;
      for (const name of holdemSounds(base.current, latest.current!, meRef.current)) {
        playHoldemSound(name, at);
        at += name === "flop" || name === "allIn" || name === "win" ? 0.5 : 0.3;
      }
    }, DEBOUNCE_MS);
  }, [state]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const toggleMute = useCallback(() => {
    const next = !isMuted();
    setMuted(next);
    setMutedState(next);
  }, []);

  return { muted, toggleMute };
}
