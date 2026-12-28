import { createContext, CSSProperties, ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GamePlayer } from "../types";
import { Dialog } from "./Dialog";

// What the game page offers to the view inside it. Games have no page header: each puts
// a <GameMenu> somewhere in its own layout, and the menu gets everything from here.
export interface Shell {
  title: string;
  me: GamePlayer;
  inviteUrl: string;
  goToLobby: () => void;
  // Set only while you can leave (you're in the game and it hasn't started).
  leave?: () => void;
}

export const ShellContext = createContext<Shell | null>(null);
export const useShell = () => useContext(ShellContext);

export function CopyButton({ text, label, className = "btn" }: { text: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      window.prompt("Copy this:", text);
    }
  };
  return (
    <button type="button" className={className} onClick={copy}>
      {copied ? "Copied!" : label}
    </button>
  );
}

// A button that opens a small panel next to it. Closes on Escape and on a click elsewhere.
// The panel is drawn on the page itself, so a scrolling bar around the button can't clip it,
// and it opens towards whichever side has room.
export function Popover({
  label,
  button,
  buttonClass,
  className = "",
  children,
}: {
  label: string;
  button: ReactNode;
  buttonClass: string;
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      if (!trigger.current) return;
      const r = trigger.current.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      const x = r.left + r.width / 2 < width / 2 ? { left: Math.max(8, r.left) } : { right: Math.max(8, width - r.right) };
      const below = height - r.bottom - 14;
      const above = r.top - 14;
      setPlace(
        below >= 320 || below >= above
          ? { ...x, top: r.bottom + 6, maxHeight: below }
          : { ...x, bottom: height - r.top + 6, maxHeight: above },
      );
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open]);
  // Keyboard focus moves into the panel, which isn't next to the button in the page.
  useEffect(() => {
    if (open) panel.current?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!trigger.current?.contains(at) && !panel.current?.contains(at)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <span className={`ui-popover ${className}`}>
      <button
        ref={trigger}
        type="button"
        className={buttonClass}
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {button}
      </button>
      {open &&
        createPortal(
          <div ref={panel} tabIndex={-1} className="ui-popover-panel" style={place ?? { visibility: "hidden" }}>
            {children(() => setOpen(false))}
          </div>,
          // Inside the game's page, so the panel keeps that game's colours.
          trigger.current?.closest(".game-page") ?? document.body,
        )}
    </span>
  );
}

const MenuIcon = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
    <path d="M3 5.5h14M3 10h14M3 14.5h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

// The one button that replaces the old page header: lobby, rules, sound, invite link and
// your player ID. `rules` is shown in a dialog.
export function GameMenu({
  rules,
  muted,
  onToggleMute,
}: {
  rules?: ReactNode;
  muted?: boolean;
  onToggleMute?: () => void;
}) {
  const shell = useShell();
  const [showRules, setShowRules] = useState(false);
  return (
    <>
      <Popover label="Game menu" buttonClass="ui-menu-button" button={<MenuIcon />} className="ui-menu">
        {(close) => (
          <>
            {shell && <strong className="ui-menu-title">{shell.title}</strong>}
            {shell && (
              <button type="button" className="ui-menu-item" onClick={shell.goToLobby}>
                ← Back to lobby
              </button>
            )}
            {rules && (
              <button
                type="button"
                className="ui-menu-item"
                onClick={() => {
                  close();
                  setShowRules(true);
                }}
              >
                Rules
              </button>
            )}
            {onToggleMute && (
              <button type="button" className="ui-menu-item" onClick={onToggleMute} aria-pressed={!muted}>
                Sound: {muted ? "off" : "on"}
              </button>
            )}
            {shell && <CopyButton className="ui-menu-item" text={shell.inviteUrl} label="Copy game link" />}
            {shell?.leave && (
              <button type="button" className="ui-menu-item" onClick={shell.leave}>
                Leave game
              </button>
            )}
            {shell && <PlayerIdCard player={shell.me} />}
          </>
        )}
      </Popover>
      {showRules && (
        <Dialog label="Rules" className="ui-rules" onClose={() => setShowRules(false)}>
          <button type="button" className="btn ui-dialog-close" onClick={() => setShowRules(false)}>
            Close
          </button>
          {rules}
        </Dialog>
      )}
    </>
  );
}

// Your name and ID. Used in the game menu and the lobby's profile menu.
export function PlayerIdCard({ player }: { player: GamePlayer }) {
  return (
    <div className="ui-id-card">
      <span>
        Playing as <strong>{player.name}</strong>
      </span>
      <code>{player.id}</code>
      <CopyButton className="btn btn-small" text={player.id} label="Copy player ID" />
    </div>
  );
}
