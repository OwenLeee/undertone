import type { CharacterId, MarkShape } from "@/characters/characters";
import voices from "@/characters/voices.json";

/*
 * Each recording is drawn as a score: one mark per syllable, measured from the audio.
 * Across is time, height is pitch, size is loudness.
 */
type Voice = { duration: number; medianHz: number; syllables: [start: number, length: number, loudness: number, hz: number][] };

const VOICES = voices as unknown as Record<CharacterId, Voice>;

export type Mark = {
  /** Seconds into the recording. */
  time: number;
  x: number;
  y: number;
  /** 0 for the lowest pitch, 1 for the highest. */
  pitch: number;
  radius: number;
  length: number;
};

export const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;

export function durationOf(id: CharacterId): number {
  return VOICES[id].duration;
}

export function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export function scoreOf(id: CharacterId, width: number, height: number, maxRadius = 26): Mark[] {
  const { duration, medianHz, syllables } = VOICES[id];
  const pitches = syllables.map((s) => s[3] || medianHz).sort((a, b) => a - b);
  const at = (part: number) => Math.log(pitches[Math.floor(pitches.length * part)] ?? medianHz);
  const low = at(0.06);
  const high = at(0.94);
  const biggest = Math.min(height * 0.17, maxRadius, width * 0.05 + 4);

  return syllables.map(([start, length, loudness, hz]) => {
    const pitch = clamp((Math.log(hz || medianHz) - low) / (high - low));
    return {
      time: start,
      x: biggest + ((start + length / 2) / duration) * (width - 2 * biggest),
      y: height - biggest - pitch * (height - 2 * biggest),
      pitch,
      radius: Math.max(2.2, biggest * loudness ** 0.9),
      length: (length / duration) * width,
    };
  });
}

/** SVG path for one mark, centred on 0,0. */
export function markPath(shape: MarkShape, r: number, length: number): string {
  const w = Math.max(r, Math.min(length / 2, r * 1.7));
  const n = (value: number) => value.toFixed(1);
  switch (shape) {
    case "dot":
      return `M${n(-r)} 0A${n(r)} ${n(r)} 0 1 1 ${n(r)} 0A${n(r)} ${n(r)} 0 1 1 ${n(-r)} 0z`;
    case "triangle":
      return `M${n(-w)} ${n(r)}L0 ${n(-r * 1.15)}L${n(w)} ${n(r)}z`;
    case "arc":
      return `M${n(-w)} ${n(r * 0.5)}A${n(w)} ${n(r * 1.3)} 0 0 1 ${n(w)} ${n(r * 0.5)}L${n(w * 0.45)} ${n(r * 0.5)}A${n(w * 0.45)} ${n(r * 0.5)} 0 0 0 ${n(-w * 0.45)} ${n(r * 0.5)}z`;
    case "loaf": {
      const h = r * 0.75;
      return `M${n(-w + h)} ${n(-h)}H${n(w - h)}A${n(h)} ${n(h)} 0 0 1 ${n(w - h)} ${n(h)}H${n(-w + h)}A${n(h)} ${n(h)} 0 0 1 ${n(-w + h)} ${n(-h)}z`;
    }
    case "diamond":
      return `M0 ${n(-r * 1.2)}L${n(w)} 0L0 ${n(r * 1.2)}L${n(-w)} 0z`;
    case "leaf":
      return `M${n(-w * 1.1)} ${n(r * 0.6)}Q${n(-w * 0.6)} ${n(-r * 1.2)} ${n(w * 1.1)} ${n(-r * 0.9)}Q${n(w * 0.7)} ${n(r * 1.1)} ${n(-w * 1.1)} ${n(r * 0.6)}z`;
  }
}
