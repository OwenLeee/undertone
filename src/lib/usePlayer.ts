"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CharacterId } from "@/characters/characters";

export type Player = {
  /** The voice that is playing right now, if any. */
  playing: CharacterId | null;
  play: (id: CharacterId) => void;
  toggle: (id: CharacterId) => void;
  pause: () => void;
  seek: (id: CharacterId, seconds: number) => void;
  /** Seconds into this voice, or 0 when another voice is loaded. */
  timeOf: (id: CharacterId) => number;
  /** Calls back on every frame while a voice plays, and once after any change. Returns the unsubscribe. */
  onFrame: (callback: () => void) => () => void;
};

/**
 * True when the recording itself didn't arrive. A decoding error doesn't count: Firefox reports one when there is
 * no sound device, and then plays on in silence.
 */
const didNotLoad = ({ error }: HTMLAudioElement) => error !== null && error.code !== MediaError.MEDIA_ERR_DECODE;

/** One audio element for the whole page, so two voices can never overlap. */
export function usePlayer(onError: () => void): Player {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loaded = useRef<CharacterId | null>(null);
  const callbacks = useRef(new Set<() => void>());
  const [playing, setPlaying] = useState<CharacterId | null>(null);
  const report = useRef(onError);
  useEffect(() => {
    report.current = onError;
  }, [onError]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";
    audioRef.current = audio;
    let frame = 0;
    const paint = () => callbacks.current.forEach((callback) => callback());
    const loop = () => {
      paint();
      frame = requestAnimationFrame(loop);
    };
    const sync = () => {
      const active = !audio.paused && !audio.ended;
      setPlaying(active ? loaded.current : null);
      cancelAnimationFrame(frame);
      if (active) loop();
      else paint();
    };
    const fail = () => {
      if (didNotLoad(audio)) audio.pause(); // it still counts as playing, and the button would say Pause
      sync();
      report.current();
    };
    const events = ["play", "pause", "ended", "seeked"] as const;
    events.forEach((name) => audio.addEventListener(name, sync));
    audio.addEventListener("error", fail);
    return () => {
      events.forEach((name) => audio.removeEventListener(name, sync));
      audio.removeEventListener("error", fail);
      cancelAnimationFrame(frame);
      audio.pause();
    };
  }, []);

  const load = useCallback((id: CharacterId) => {
    const audio = audioRef.current;
    // After a failure, only setting the address again makes the browser ask for the file again.
    if (audio && (loaded.current !== id || didNotLoad(audio))) {
      audio.src = `/voices/${id}.mp3`;
      loaded.current = id;
    }
    return audio;
  }, []);

  const pause = useCallback(() => audioRef.current?.pause(), []);
  const play = useCallback((id: CharacterId) => void load(id)?.play().catch(() => {}), [load]);
  const toggle = useCallback(
    (id: CharacterId) => {
      const audio = audioRef.current;
      if (audio && loaded.current === id && !audio.paused) audio.pause();
      else play(id);
    },
    [play],
  );
  const seek = useCallback(
    (id: CharacterId, seconds: number) => {
      const switching = loaded.current !== id;
      const audio = load(id);
      if (!audio) return;
      if (switching || audio.readyState === 0) {
        const jump = () => {
          if (loaded.current === id) audio.currentTime = seconds; // by now it could be another voice
        };
        audio.addEventListener("loadedmetadata", jump, { once: true });
        // Pressing play already started the download, and loading again would cancel the play.
        if (audio.paused) audio.load();
      } else audio.currentTime = seconds;
    },
    [load],
  );
  const timeOf = useCallback((id: CharacterId) => (loaded.current === id ? (audioRef.current?.currentTime ?? 0) : 0), []);
  const onFrame = useCallback((callback: () => void) => {
    callbacks.current.add(callback);
    return () => void callbacks.current.delete(callback);
  }, []);

  return useMemo(
    () => ({ playing, play, toggle, pause, seek, timeOf, onFrame }),
    [playing, play, toggle, pause, seek, timeOf, onFrame],
  );
}
