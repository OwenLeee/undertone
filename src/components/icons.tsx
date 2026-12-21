import type { CharacterId } from "@/characters/characters";
import { CHARACTERS } from "@/characters/characters";
import { markPath } from "@/lib/score";

function Stroke({ d, width = 2 }: { d: string; width?: number }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

function Solid({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path fill="currentColor" d={d} />
    </svg>
  );
}

export const PlayIcon = () => (
  <Solid d="M5 3v14c0 .8.9 1.2 1.5.8l10.5-7a1 1 0 0 0 0-1.6L6.5 2.2C5.9 1.8 5 2.2 5 3z" />
);
export const PauseIcon = () => <Solid d="M4 2.5h4.2v15H4zM11.8 2.5H16v15h-4.2z" />;
export const PassIcon = () => <Stroke width={2.4} d="M3 4v12M7.7 7v6M12.4 9v2M17 10v.01" />;
export const BackIcon = () => <Stroke d="M12 4l-6 6 6 6" />;
export const RightIcon = () => <Stroke width={1.8} d="M4 10h12M11 5l5 5-5 5" />;
export const LeftIcon = () => <Stroke width={1.8} d="M16 10H4M9 5l-5 5 5 5" />;
export const SendIcon = () => <Stroke width={2.2} d="M10 16V4M4.5 9.5L10 4l5.5 5.5" />;
export const RemoveIcon = () => <Stroke d="M5 5l10 10M15 5L5 15" />;

const RING = Array.from({ length: 8 }, (_, i) => ({
  cx: (10 + 7.3 * Math.sin((i * Math.PI) / 4)).toFixed(2),
  cy: (10 - 7.3 * Math.cos((i * Math.PI) / 4)).toFixed(2),
  r: i % 2 ? 1.6 : 2.3,
}));

/** A voice curled into a ring, which is what liking someone does to it. */
export const LikeIcon = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <g fill="currentColor">
      {RING.map((dot) => (
        <circle key={`${dot.cx}-${dot.cy}`} {...dot} />
      ))}
    </g>
  </svg>
);

/** One mark in the shape this voice is drawn with. */
export function Glyph({ id, size = 7 }: { id: CharacterId; size?: number }) {
  return (
    <svg viewBox="-12 -12 24 24" aria-hidden="true">
      <path d={markPath(CHARACTERS[id].shape, size, size * 2.6)} />
    </svg>
  );
}
