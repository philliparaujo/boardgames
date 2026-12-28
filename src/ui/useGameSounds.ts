import { useCallback, useEffect, useRef, useState } from "react";
import { isMuted, setMuted, unlockAudio } from "../games/ticketToRide/sounds";
import { sameData } from "../utils/canonical";

const DEBOUNCE_MS = 150;

// Plays a game's sounds as its state changes. `events` lists what to play for the change from
// one state to the next. The first state is silent, a predicted move and its saved copy sound
// once, and changes close together are played as one. The mute setting is shared by all games.
export function useGameSounds<S, N>(
  state: S | undefined,
  me: string,
  events: (prev: S, next: S, me: string) => N[],
  play: (name: N, delay: number) => void,
): { muted: boolean; toggleMute: () => void } {
  const [muted, setMutedState] = useState(isMuted);
  const heard = useRef<S | null>(null); // the last state whose sounds were played
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef({ me, events, play });
  current.current = { me, events, play };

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
    if (!state) return;
    if (!heard.current) {
      heard.current = state;
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      const prev = heard.current!;
      heard.current = state;
      if (sameData(prev, state)) return;
      const now = current.current;
      now.events(prev, state, now.me).forEach((name, i) => now.play(name, i * 0.35));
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
