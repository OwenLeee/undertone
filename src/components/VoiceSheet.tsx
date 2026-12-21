"use client";
import { useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { CHARACTERS, type CharacterId } from "@/characters/characters";
import type { Player } from "@/lib/usePlayer";
import { clamp, durationOf, formatTime, markPath, mix, scoreOf } from "@/lib/score";

/** How far each gesture has gone, from 0 to 1. */
export type Pose = {
  /** The score curls into a ring as you like someone. */
  curl: number;
  /** The score falls quiet as you pass. */
  hush: number;
};

export type SheetHandle = { node: HTMLElement; paint: (pose: Pose) => void };

type Box = { width: number; height: number; x: number; y: number; w: number; h: number };
type Props = { id: CharacterId; under?: boolean; player: Player; ref?: Ref<SheetHandle> };

const LINES = [0.1, 0.3, 0.5, 0.7, 0.9];

/** One person: their name, their words, and their voice drawn as a score you can seek through. */
export function VoiceSheet({ id, under = false, player, ref }: Props) {
  const person = CHARACTERS[id];
  const duration = durationOf(id);
  const sheet = useRef<HTMLElement>(null);
  const space = useRef<HTMLDivElement>(null);
  const art = useRef<SVGSVGElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const pose = useRef<Pose>({ curl: 0, hush: 0 });
  const [box, setBox] = useState<Box | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const outer = sheet.current;
      const inner = space.current;
      if (!outer?.clientWidth || !inner?.clientHeight) return;
      setBox({
        width: outer.clientWidth,
        height: outer.clientHeight,
        x: inner.offsetLeft,
        y: inner.offsetTop,
        w: inner.clientWidth,
        h: inner.clientHeight,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(space.current!);
    observer.observe(sheet.current!);
    return () => observer.disconnect();
  }, []);

  const marks = useMemo(() => (box ? scoreOf(id, box.w, box.h) : []), [id, box]);

  const paint = useCallback(() => {
    const svg = art.current;
    const outer = sheet.current;
    if (!svg || !outer || !box) return;
    const { curl, hush } = pose.current;
    const time = under ? 0 : player.timeOf(id);
    const room = box.height - 104;
    const cx = box.width / 2;
    const cy = room / 2 + 6;
    const ring = Math.min(box.width * 0.47, room * 0.47);

    svg.querySelectorAll<SVGPathElement>(".mk").forEach((node, i) => {
      const mark = marks[i];
      if (!mark) return;
      const curled = clamp(curl * 1.45 - (0.45 * i) / marks.length);
      const angle = (mark.x / box.w) * 2 * Math.PI - Math.PI / 2;
      const r = ring * (0.8 + 0.17 * mark.pitch);
      const x = mix(box.x + mark.x, cx + r * Math.cos(angle), curled);
      const y = mix(box.y + mix(mark.y, box.h - 4, hush), cy + r * Math.sin(angle), curled);
      const turn = ((angle * 180) / Math.PI + 90) * curled;
      const small = Math.min(mark.radius * 0.85, ring * 0.066) / mark.radius;
      const size = mix(mix(1, 0.22, hush), small, curled);
      node.setAttribute(
        "transform",
        `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)}) scale(${size.toFixed(3)})`,
      );
      node.setAttribute("opacity", mix(time > 0 && mark.time <= time ? 1 : 0.45, 1, curled).toFixed(2));
    });

    svg.querySelector(".lines")?.setAttribute("opacity", ((1 - curl) * (1 - hush * 0.6)).toFixed(2));
    outer.style.setProperty("--shown", clamp(1 - curl * 1.6).toFixed(2));

    const head = svg.querySelector(".head");
    const headX = (box.x + (time / duration) * box.w).toFixed(1);
    head?.setAttribute("x1", headX);
    head?.setAttribute("x2", headX);
    head?.setAttribute("visibility", time > 0 && !curl && !hush ? "visible" : "hidden");

    if (slider.current && clock.current) {
      slider.current.value = String(time);
      slider.current.setAttribute("aria-valuetext", `${Math.round(time)} of ${Math.round(duration)} seconds`);
      slider.current.style.setProperty("--done", `${(time / duration) * 100}%`);
      const text = `${formatTime(time)} / ${formatTime(duration)}`;
      if (clock.current.textContent !== text) clock.current.textContent = text;
    }
  }, [box, duration, id, marks, player, under]);

  useLayoutEffect(paint, [paint]);
  useLayoutEffect(() => (under ? undefined : player.onFrame(paint)), [paint, player, under]);
  useImperativeHandle(
    ref,
    () => ({
      node: sheet.current!,
      paint(next) {
        pose.current = next;
        paint();
      },
    }),
    [paint],
  );

  return (
    <section ref={sheet} className={under ? "sheet under" : "sheet"} data-p={id} inert={under} aria-label={person.name}>
      <svg ref={art} className="art" viewBox={box ? `0 0 ${box.width} ${box.height}` : undefined} aria-hidden="true">
        {box && (
          <>
            <g className="lines">
              {LINES.map((part) => {
                const y = box.y + box.h * part;
                return <line key={part} x1={box.x} x2={box.x + box.w} y1={y} y2={y} />;
              })}
            </g>
            {marks.map((mark) => (
              <path key={mark.time} className="mk" d={markPath(person.shape, mark.radius, mark.length)} />
            ))}
            <line className="head" y1={box.y - 6} y2={box.y + box.h + 6} visibility="hidden" />
          </>
        )}
      </svg>
      <div className="identity">
        <h2>{person.name}</h2>
        <p>
          {person.job}, {person.age}
        </p>
        <p className="aivoice">AI voice, not a real person</p>
      </div>
      <p className="words">{person.transcript}</p>
      <div ref={space} className="score-space" />
      <div className="seekrow">
        <input
          ref={slider}
          className="seek"
          type="range"
          min="0"
          max={duration}
          step="0.1"
          defaultValue="0"
          aria-label={`Position in ${person.name}'s recording`}
          onChange={(event) => player.seek(id, Number(event.target.value))}
        />
        <span ref={clock} className="clock">{`0:00 / ${formatTime(duration)}`}</span>
      </div>
      <div className="youliked" aria-hidden="true">
        <p className="big">
          You liked
          <br />
          {person.name}
        </p>
        <p>{person.name} is an AI character, so the answer is always yes.</p>
      </div>
    </section>
  );
}
