import { useCallback, useEffect, useRef, useState } from "react";
import {
  audio,
  isMuted,
  setMuted,
  swish,
  tone,
  unlockAudio,
} from "../ticketToRide/sounds";
import { sameData } from "../../utils/canonical";
import { playing } from "./rules";
import { AopState } from "./types";

// Sound effects for Evolution: small Web Audio synth sounds, sharing Ticket to Ride's
// synth and its mute setting.

export type AopSound =
  | "card"
  | "eat"
  | "attack"
  | "extinct"
  | "warmer"
  | "colder"
  | "event"
  | "yourTurn"
  | "gameWon"
  | "gameLost";

export function playAopSound(name: AopSound, delay = 0) {
  if (isMuted()) return;
  const c = audio();
  if (!c || c.state !== "running") return;
  const d = delay;
  switch (name) {
    case "card":
      swish(c, d, 0.1, 0.12);
      break;
    case "eat":
      tone(c, 520, d, 0.08, "triangle", 0.15);
      tone(c, 660, d + 0.07, 0.1, "triangle", 0.15);
      break;
    case "attack":
      tone(c, 160, d, 0.18, "sawtooth", 0.12, 70);
      tone(c, 90, d + 0.12, 0.22, "square", 0.08, 50);
      break;
    case "extinct":
      [392, 311, 247].forEach((f, i) =>
        tone(c, f, d + i * 0.16, 0.3, "triangle", 0.14),
      );
      break;
    case "warmer":
      swish(c, d, 0.5, 0.07);
      tone(c, 330, d, 0.6, "sine", 0.12, 660);
      break;
    case "colder":
      swish(c, d, 0.5, 0.07);
      tone(c, 880, d, 0.6, "sine", 0.1, 440);
      break;
    case "event":
      tone(c, 110, d, 0.9, "triangle", 0.18);
      tone(c, 165, d + 0.05, 0.8, "sine", 0.1);
      break;
    case "yourTurn":
      tone(c, 880, d, 0.18, "sine", 0.2);
      tone(c, 1175, d + 0.15, 0.35, "sine", 0.2);
      break;
    case "gameWon":
      [523, 659, 784, 1047].forEach((f, i) =>
        tone(c, f, d + i * 0.14, 0.3, "triangle", 0.2),
      );
      break;
    case "gameLost":
      [392, 330, 262].forEach((f, i) =>
        tone(c, f, d + i * 0.2, 0.35, "triangle", 0.16),
      );
      break;
  }
}

// True when the game is waiting on `me`.
export function needsMe(s: AopState, me: string): boolean {
  const pl = s.players[me];
  if (!pl) return false;
  if (s.phase === "food") return !pl.foodCard && pl.hand.length > 0;
  if (s.phase === "play") return playing(s, me);
  // The climate and results pauses don't chime: they are for reading, not a turn.
  return s.phase === "feed" && s.order[s.turn] === me;
}

// Sounds for what changed between two snapshots of the game. The first snapshot is silent.
export function aopSounds(
  prev: AopState | null,
  next: AopState,
  me: string,
): AopSound[] {
  if (!prev || sameData(prev, next)) return [];
  const sounds: AopSound[] = [];
  // New log lines (the log is capped, so compare from the end of the previous one).
  const last = prev.log[prev.log.length - 1];
  let from = 0;
  if (last)
    for (let i = next.log.length - 1; i >= 0; i--)
      if (next.log[i].text === last.text) {
        from = i + 1;
        break;
      }
  const lines = next.log
    .slice(from > 0 ? from : Math.max(0, next.log.length - 10))
    .map((l) => l.text);
  if (lines.some((t) => t.includes(" attacks "))) sounds.push("attack");
  else if (lines.some((t) => / takes \d+ (plant|meat)/.test(t)))
    sounds.push("eat");
  else if (
    lines.some(
      (t) => t.includes("face-down trait") || t.includes("places a food card"),
    )
  )
    sounds.push("card");
  if (lines.some((t) => t.includes("goes extinct"))) sounds.push("extinct");
  if (next.climate !== prev.climate)
    sounds.push(next.climate > prev.climate ? "warmer" : "colder");
  if (next.phase === "climate" && prev.phase !== "climate" && next.env?.event)
    sounds.push("event");
  if (next.phase === "over" && prev.phase !== "over") {
    if (next.players[me])
      sounds.push(
        next.result?.find((r) => r.id === me)?.rank === 1
          ? "gameWon"
          : "gameLost",
      );
    return sounds;
  }
  if (needsMe(next, me) && !needsMe(prev, me)) sounds.push("yourTurn");
  return sounds;
}

const DEBOUNCE_MS = 150;

// Plays sounds for changes between consecutive game states. A predicted state and the
// matching confirmed one only sound once; changes close together play as one.
export function useAopSounds(
  state: AopState | undefined,
  me: string,
): { muted: boolean; toggleMute: () => void } {
  const [muted, setMutedState] = useState(isMuted);
  const prev = useRef<AopState | null>(null);
  const base = useRef<AopState | null>(null);
  const latest = useRef<AopState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const meRef = useRef(me);
  meRef.current = me;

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
      for (const name of aopSounds(
        base.current,
        latest.current!,
        meRef.current,
      )) {
        playAopSound(name, at);
        at += 0.35;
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
