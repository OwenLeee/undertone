"use client";
import { useEffect, useMemo, useRef } from "react";
import { CHARACTER_IDS, CHARACTERS, type CharacterId } from "@/characters/characters";
import { markPath, scoreOf } from "@/lib/score";
import { isFinished, type Chat, type Session } from "@/lib/session";
import type { Player } from "@/lib/usePlayer";
import { Glyph, PauseIcon, PlayIcon, RemoveIcon } from "./icons";

export type LikedPageProps = {
  session: Session;
  player: Player;
  /** True after hearing all six voices. */
  done: boolean;
  /** Shown beneath the last person, ready to be revealed. */
  under?: boolean;
  onKeepListening: () => void;
  onHearAgain: () => void;
  onChat: (id: CharacterId) => void;
  onRemove: (id: CharacterId) => void;
  onUndo: () => void;
};

const WIDTH = 300;
const HEIGHT = 64;

function headingFor(count: number, done: boolean): [heading: string, text: string] {
  if (count === 0) {
    return done
      ? ["Nobody this time", "Voices can grow on you, so have another listen."]
      : ["Nobody here yet", "When a voice makes you curious, like it. They will wait for you here."];
  }
  if (!done) return ["Liked", count === 6 ? "Good luck choosing." : ""];
  if (count === 6) return ["You liked all six", "Good luck choosing."];
  return ["That's all six", `You liked ${count === 1 ? "one person" : `${count} people`}. They're all here.`];
}

function chatLabel(chat: Chat | undefined) {
  if (!chat?.sent) return "Chat";
  return isFinished(chat) ? "Read chat" : "Continue chat";
}

function LastLine({ id, chat }: { id: CharacterId; chat: Chat | undefined }) {
  const line = chat?.lines[chat.lines.length - 1];
  if (!chat?.sent || !line) return <span>You haven&apos;t chatted yet</span>;
  return (
    <>
      <span className="last">{`${line.from === "me" ? "You" : CHARACTERS[id].name}: ${line.text}`}</span>
      <span className="count">
        {isFinished(chat) ? "Chat finished" : `${chat.sent} ${chat.sent === 1 ? "message" : "messages"} sent`}
      </span>
    </>
  );
}

function Row({ id, session, player, onChat, onRemove }: { id: CharacterId } & LikedPageProps) {
  const { name, job, age, shape } = CHARACTERS[id];
  const chat = session.chats[id];
  const label = chatLabel(chat);
  const playing = player.playing === id;
  const score = useRef<SVGSVGElement>(null);
  const marks = useMemo(() => scoreOf(id, WIDTH, HEIGHT, 9), [id]);

  useEffect(() => {
    const paint = () => {
      const time = player.timeOf(id);
      score.current?.childNodes.forEach((node, i) => {
        (node as SVGPathElement).setAttribute("opacity", !time || marks[i]!.time <= time ? "1" : "0.4");
      });
    };
    paint();
    return player.onFrame(paint);
  }, [id, marks, player]);

  return (
    <li className="person" data-p={id}>
      <button
        type="button"
        className="roundplay"
        aria-label={`${playing ? "Pause" : "Play"} ${name}`}
        onClick={() => player.toggle(id)}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <div className="who">
        <h3>{name}</h3>
        <p>
          {job}, {age}
        </p>
      </div>
      <svg ref={score} className="miniscore" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
        {marks.map((mark) => (
          <path
            key={mark.time}
            transform={`translate(${mark.x.toFixed(1)} ${mark.y.toFixed(1)})`}
            d={markPath(shape, mark.radius * 0.9, mark.length)}
          />
        ))}
      </svg>
      <p className="lastline">
        <LastLine id={id} chat={chat} />
      </p>
      <button
        type="button"
        className="btn line openchat"
        data-focus={`chat-${id}`}
        aria-label={label === "Chat" ? `Chat with ${name}` : `${label}, ${name}`}
        onClick={() => onChat(id)}
      >
        {label}
      </button>
      <button type="button" className="remove" aria-label={`Remove ${name} from Liked`} onClick={() => onRemove(id)}>
        <RemoveIcon />
      </button>
    </li>
  );
}

export function LikedPage(props: LikedPageProps) {
  const { session, done, under = false, onKeepListening, onHearAgain, onUndo } = props;
  const { liked, removed } = session;
  const [heading, text] = headingFor(liked.length, done);
  return (
    <section className={under ? "likedpage under" : "likedpage"} inert={under} aria-label="Liked">
      <div className="likedhead">
        <div>
          <h2 tabIndex={-1} data-focus="heading">
            {heading}
          </h2>
          {text && <p>{text}</p>}
          <p className="tabonly">Likes and chats stay in this tab only. They&apos;re gone when you close or reload it.</p>
        </div>
        <button type="button" className="btn cream" onClick={done ? onHearAgain : onKeepListening}>
          {done ? "Hear all six again" : "Keep listening"}
        </button>
      </div>
      <p className="undo" role="status">
        {removed && !under && (
          <>
            Removed {CHARACTERS[removed.id].name}.{" "}
            <button type="button" data-focus="undo" onClick={onUndo}>
              Undo
            </button>
          </>
        )}
      </p>
      {liked.length ? (
        <ul className="people" data-count={liked.length}>
          {liked.map((id) => (
            <Row key={id} id={id} {...props} />
          ))}
        </ul>
      ) : (
        <div className="outlines" aria-hidden="true">
          {CHARACTER_IDS.map((id) => (
            <i key={id} data-p={id}>
              <Glyph id={id} size={8} />
            </i>
          ))}
        </div>
      )}
    </section>
  );
}
