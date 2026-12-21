"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, type PointerEvent } from "react";
import { CHARACTER_IDS, CHARACTERS, type CharacterId } from "@/characters/characters";
import { clamp, mix } from "@/lib/score";
import type { Player } from "@/lib/usePlayer";
import { LeftIcon, LikeIcon, PassIcon, PauseIcon, PlayIcon, RightIcon } from "./icons";
import { LikedPage, type LikedPageProps } from "./LikedPage";
import { VoiceSheet, type SheetHandle } from "./VoiceSheet";

type Props = {
  index: number;
  /** True once this person has been liked and their ring is showing. */
  matched: boolean;
  player: Player;
  /** What waits under the last person. */
  last: LikedPageProps;
  onTogglePlay: () => void;
  onPass: () => void;
  onLike: () => void;
  onNext: () => void;
  onChat: () => void;
};

type Drag = { x: number; y: number; pointer: number; moving: boolean; dx: number; trail: [time: number, dx: number][] };

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOut = (k: number) => 1 - (1 - k) ** 3.4;

/** One person at a time. Drag or press left to pass, right to like. */
export function Browse({ index, matched, player, last, onTogglePlay, onPass, onLike, onNext, onChat }: Props) {
  const id = CHARACTER_IDS[index]!;
  const nextId: CharacterId | undefined = CHARACTER_IDS[index + 1];
  const { name } = CHARACTERS[id];
  const alreadyLiked = last.session.liked.includes(id);
  const chatStarted = Boolean(last.session.chats[id]?.sent);

  const stage = useRef<HTMLDivElement>(null);
  const sheet = useRef<SheetHandle>(null);
  const strip = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const pose = useRef({ dx: 0, curl: 0, hush: 0 });
  const tween = useRef<{ finish: () => void; cancel: () => void } | null>(null);
  const drag = useRef<Drag | null>(null);

  const place = useCallback((next: Partial<{ dx: number; curl: number; hush: number }>) => {
    Object.assign(pose.current, next);
    const { dx, curl, hush } = pose.current;
    if (sheet.current) {
      sheet.current.node.style.transform = dx ? `translateX(${dx}px)` : "";
      sheet.current.paint({ curl, hush });
    }
    if (strip.current) strip.current.style.width = `${Math.max(0, dx)}px`;
  }, []);

  const hint = useCallback((side: "" | "pass" | "like") => {
    if (controls.current) controls.current.dataset.hint = side;
  }, []);

  const animate = useCallback((ms: number, step: (k: number) => void, done?: () => void) => {
    tween.current?.finish();
    let frame = 0;
    const stop = () => {
      cancelAnimationFrame(frame);
      tween.current = null;
    };
    const finish = () => {
      stop();
      step(1);
      done?.();
    };
    if (reducedMotion()) return finish();
    const start = performance.now();
    const tick = (now: number) => {
      const k = clamp((now - start) / ms);
      if (k >= 1) return finish();
      step(easeOut(k));
      frame = requestAnimationFrame(tick);
    };
    tween.current = { finish, cancel: stop };
    frame = requestAnimationFrame(tick);
  }, []);

  // Whatever brought us to this person or back to them, start from a still picture.
  useLayoutEffect(() => {
    if (matched && tween.current) return; // the like animation is already on its way there
    tween.current?.cancel();
    drag.current = null;
    if (controls.current) controls.current.dataset.leaving = "";
    hint("");
    place({ dx: 0, curl: matched ? 1 : 0, hush: 0 });
  }, [index, matched, place, hint]);
  useEffect(() => () => tween.current?.cancel(), []);

  const leave = useCallback(() => {
    const from = { ...pose.current };
    const width = stage.current?.clientWidth ?? 0;
    player.pause();
    hint("");
    if (controls.current) controls.current.dataset.leaving = "true";
    animate(
      440,
      (k) => place({ dx: mix(from.dx, -width - 2, k), hush: from.curl ? 0 : mix(from.hush, 1, Math.min(1, k * 1.6)) }),
      onNext,
    );
  }, [animate, hint, onNext, place, player]);

  const busy = () => controls.current?.dataset.leaving === "true";

  const pass = useCallback(() => {
    if (matched || busy()) return;
    onPass();
    leave();
  }, [leave, matched, onPass]);

  const like = useCallback(() => {
    if (matched || busy()) return;
    const from = { ...pose.current };
    player.pause();
    hint("");
    animate(950, (k) => place({ dx: mix(from.dx, 0, Math.min(1, k * 1.2)), curl: mix(from.curl, 1, k), hush: 0 }));
    onLike();
  }, [animate, hint, matched, onLike, place, player]);

  useEffect(() => {
    if (matched) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
      const target = event.target as Element;
      if (target.closest("input, textarea, select")) return;
      if (event.key === "ArrowLeft") pass();
      else if (event.key === "ArrowRight") like();
      else if (event.key === " " && !target.closest("button, a")) onTogglePlay();
      else return;
      event.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [like, matched, onTogglePlay, pass]);

  const threshold = () => Math.min(150, (stage.current?.clientWidth ?? 0) * 0.26);

  const onPointerDown = (event: PointerEvent) => {
    if (matched || busy() || event.button || (event.target as Element).closest("button, input")) return;
    tween.current?.finish();
    drag.current = { x: event.clientX, y: event.clientY, pointer: event.pointerId, moving: false, dx: 0, trail: [] };
  };

  const onPointerMove = (event: PointerEvent) => {
    const now = drag.current;
    if (!now || event.pointerId !== now.pointer || !stage.current) return;
    const dx = event.clientX - now.x;
    if (!now.moving) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(event.clientY - now.y) > Math.abs(dx)) {
        drag.current = null; // a vertical move is a scroll
        return;
      }
      now.moving = true;
      stage.current.setPointerCapture(event.pointerId);
      stage.current.dataset.dragging = "true";
    }
    now.dx = dx;
    now.trail = [...now.trail.slice(-5), [event.timeStamp, dx]];
    const width = stage.current.clientWidth;
    if (dx < 0) place({ dx, curl: 0, hush: clamp(-dx / (width * 0.45)) });
    else place({ dx: dx * 0.3, curl: clamp(dx / (width * 0.62), 0, 0.86), hush: 0 });
    hint(dx < -threshold() ? "pass" : dx > threshold() ? "like" : "");
  };

  const onPointerEnd = (event: PointerEvent) => {
    const end = drag.current;
    if (!end || event.pointerId !== end.pointer) return;
    drag.current = null;
    if (stage.current) delete stage.current.dataset.dragging;
    if (!end.moving) return;
    const [first, final] = [end.trail[0]!, end.trail[end.trail.length - 1]!];
    // A flick is still moving when it's let go. Stopping first means they've changed their mind.
    const stopped = event.timeStamp - final[0] > 80;
    const speed = !stopped && final[0] > first[0] ? (final[1] - first[1]) / (final[0] - first[0]) : 0;
    const cancelled = event.type === "pointercancel";
    if (!cancelled && (end.dx < -threshold() || (speed < -0.6 && end.dx < -30))) return pass();
    if (!cancelled && (end.dx > threshold() || (speed > 0.6 && end.dx > 30))) return like();
    const from = { ...pose.current };
    hint("");
    animate(320, (k) => place({ dx: mix(from.dx, 0, k), curl: mix(from.curl, 0, k), hush: mix(from.hush, 0, k) }));
  };

  const playing = player.playing === id;
  return (
    <div
      ref={stage}
      className="stage"
      data-matched={matched || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {nextId ? <VoiceSheet key={nextId} id={nextId} under player={player} /> : <LikedPage {...last} under />}
      <div ref={strip} className="strip" data-p={id}>
        <LikeIcon />
      </div>
      <VoiceSheet key={id} ref={sheet} id={id} player={player} />
      <div ref={controls} className="controls" data-p={id}>
        {matched ? (
          <div className="row">
            <button type="button" className="btn solid" data-focus="chat" onClick={onChat}>
              {chatStarted ? "Continue chat" : `Chat with ${name}`}
            </button>
            <button type="button" className="btn line" onClick={() => !busy() && leave()}>
              {nextId ? "Next voice" : "Go to Liked"}
            </button>
          </div>
        ) : (
          <div className="row">
            <button type="button" className="btn line pass" data-focus="pass" onClick={pass}>
              <PassIcon />
              <span>{alreadyLiked ? "Next" : "Pass"}</span>
              <kbd aria-hidden="true">
                <LeftIcon />
              </kbd>
            </button>
            <button
              type="button"
              className="btn solid play"
              data-focus="play"
              aria-label={`${playing ? "Pause" : "Play"} ${name}`}
              onClick={onTogglePlay}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
              <span>{playing ? "Pause" : "Play"}</span>
            </button>
            <button type="button" className="btn line like" onClick={like}>
              <LikeIcon />
              <span>Like</span>
              <kbd aria-hidden="true">
                <RightIcon />
              </kbd>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
