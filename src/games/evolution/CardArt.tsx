import { useState } from "react";
import { artUrl } from "./art";
import { Creature } from "./Creature";
import { TraitKey } from "./types";

// A painted-style scene for each trait: sky, ground and a few props, with a creature that
// shows the trait. Used when a trait has no picture file, or the file is missing.
type Scene = { sky: [string, string]; ground: string; props?: "sun" | "moon" | "snow" | "mud" | "trail" | "water" | "trees" };

const SCENES: Partial<Record<TraitKey, Scene>> = {
  frills: { sky: ["#ffd27a", "#f6a25a"], ground: "#d9944f", props: "sun" },
  fur: { sky: ["#c9dff0", "#eef5fb"], ground: "#ffffff", props: "snow" },
  hibernation: { sky: ["#9fb8d6", "#dce8f3"], ground: "#f4f8fc", props: "snow" },
  migratory: { sky: ["#bfe0f2", "#f6e2b3"], ground: "#c9b06a", props: "trail" },
  mud: { sky: ["#ffcf8a", "#f3b071"], ground: "#a8743f", props: "mud" },
  nocturnal: { sky: ["#18214a", "#3d4f86"], ground: "#26385e", props: "moon" },
  longneck: { sky: ["#bfe3f5", "#e9f3d2"], ground: "#8fbf5a", props: "trees" },
  burrowing: { sky: ["#f2d7a0", "#e8c07a"], ground: "#a8743f" },
  climbing: { sky: ["#bfe3f5", "#d9efc8"], ground: "#6ea544", props: "trees" },
};
const DEFAULT_SCENE: Scene = { sky: ["#bfe3f5", "#f3e3b5"], ground: "#b9a05a" };

// A creature colour per trait, so cards don't all look alike.
const HUES = ["#4d8fc7", "#d0703c", "#7a9b3a", "#9a5fb5", "#c2a03a", "#3e9b8f", "#c4566b", "#6b7fd0"];

// Traits the creature should show besides the card's own (a hunter shows its teeth).
const EXTRA: Partial<Record<TraitKey, TraitKey[]>> = { ambush: ["carnivore"], pack: ["carnivore"] };

export function CardScene({ t, index }: { t: TraitKey; index: number }) {
  const sc = SCENES[t] ?? DEFAULT_SCENE;
  const id = `aop-sky-${t}`;
  return (
    <span className="aop-card-scene" aria-hidden>
      <svg viewBox="0 0 124 74" preserveAspectRatio="xMidYMid slice" className="aop-scene-bg">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={sc.sky[0]} />
            <stop offset="1" stopColor={sc.sky[1]} />
          </linearGradient>
        </defs>
        <rect width="124" height="74" fill={`url(#${id})`} />
        {sc.props === "sun" && <circle cx="100" cy="16" r="10" fill="#fff4b8" opacity="0.9" />}
        {sc.props === "moon" && (
          <>
            <circle cx="98" cy="16" r="9" fill="#f6efc6" />
            <circle cx="102" cy="13" r="8" fill={sc.sky[0]} />
            {[[14, 10], [30, 22], [52, 8], [70, 18], [112, 34], [84, 6]].map(([x, y]) => (
              <circle key={`${x}`} cx={x} cy={y} r="0.9" fill="#fff" />
            ))}
          </>
        )}
        {sc.props === "snow" &&
          [[10, 12], [26, 30], [44, 10], [64, 24], [86, 8], [104, 26], [116, 12], [54, 40]].map(([x, y]) => (
            <circle key={`${x}`} cx={x} cy={y} r="1.3" fill="#fff" />
          ))}
        {sc.props === "trees" && (
          <>
            <rect x="12" y="22" width="3" height="34" fill="#6b4a26" />
            <ellipse cx="13.5" cy="22" rx="11" ry="8" fill="#5b9a3a" />
            <rect x="108" y="28" width="3" height="28" fill="#6b4a26" />
            <ellipse cx="109.5" cy="28" rx="10" ry="7" fill="#6aa844" />
          </>
        )}
        <path d="M0 54 Q30 48 62 53 T124 51 V74 H0 Z" fill={sc.ground} />
        {sc.props === "mud" && <ellipse cx="62" cy="64" rx="46" ry="6" fill="#6b4a26" opacity="0.8" />}
        {sc.props === "trail" && (
          <path d="M0 70 Q40 58 70 62 T124 56" stroke="#e8d8a0" strokeWidth="3" strokeDasharray="4 4" fill="none" />
        )}
        {sc.props === "water" && <ellipse cx="62" cy="64" rx="40" ry="5" fill="#4a9bd0" />}
      </svg>
      <span className="aop-scene-creature">
        <Creature body={4} traits={[t, ...(EXTRA[t] ?? [])]} color={HUES[index % HUES.length]} name="" />
      </span>
    </span>
  );
}

// The card's picture: its art file if it has one and the file loads, otherwise a scene.
export function CardArt({ t, index }: { t: TraitKey; index: number }) {
  const url = artUrl(t);
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return (
      <img
        className="aop-card-img"
        src={url}
        alt=""
        loading="lazy"
        draggable={false}
        // The art files are git-ignored: fall back to the drawn scene if this copy lacks one.
        onError={() => setFailed(true)}
      />
    );
  }
  return <CardScene t={t} index={index} />;
}
