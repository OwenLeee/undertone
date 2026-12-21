"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CHARACTERS, type CharacterId } from "@/characters/characters";
import { hasText, MAX_MESSAGE_LENGTH, MAX_VISITOR_MESSAGES } from "@/lib/chat-api";
import { markPath, scoreOf } from "@/lib/score";
import { canSend, isFinished, type Chat } from "@/lib/session";
import type { Player } from "@/lib/usePlayer";
import { BackIcon, Glyph, PauseIcon, PlayIcon, RightIcon, SendIcon } from "./icons";

type Props = {
  id: CharacterId;
  chat: Chat;
  player: Player;
  onBack: () => void;
  onDraft: (text: string) => void;
  onSend: (text: string, typed: boolean) => void;
  onNewChat: () => void;
};

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function SideScore({ id, player }: { id: CharacterId; player: Player }) {
  const svg = useRef<SVGSVGElement>(null);
  const marks = useMemo(() => scoreOf(id, 264, 120, 15), [id]);
  useEffect(() => {
    const paint = () => {
      const time = player.timeOf(id);
      svg.current?.childNodes.forEach((node, i) => {
        (node as SVGPathElement).setAttribute("opacity", !time || marks[i]!.time <= time ? "0.95" : "0.35");
      });
    };
    paint();
    return player.onFrame(paint);
  }, [id, marks, player]);
  return (
    <svg ref={svg} className="sidescore" viewBox="0 0 264 120" aria-hidden="true">
      {marks.map((mark) => (
        <path
          key={mark.time}
          transform={`translate(${mark.x.toFixed(1)} ${mark.y.toFixed(1)})`}
          d={markPath(CHARACTERS[id].shape, mark.radius * 0.8, mark.length)}
        />
      ))}
    </svg>
  );
}

/** Shows a new reply word by word. The text is only ever a text node, whatever it contains. */
function Reveal({ text, onStep }: { text: string; onStep: () => void }) {
  const words = useMemo(() => text.split(" "), [text]);
  const [shown, setShown] = useState(() => (reducedMotion() ? words.length : 1));
  const busy = shown < words.length;
  useEffect(() => {
    onStep();
    if (!busy) return;
    const timer = setTimeout(() => setShown((n) => n + 1), 38);
    return () => clearTimeout(timer);
  }, [busy, shown, onStep]);
  return <p aria-busy={busy}>{words.slice(0, shown).join(" ")}</p>;
}

function Questions({ id, busy, onAsk }: { id: CharacterId; busy: boolean; onAsk: (question: string) => void }) {
  return (
    <div className="questions">
      {CHARACTERS[id].questions.map((question) => (
        <button key={question} type="button" aria-disabled={busy} onClick={() => onAsk(question)}>
          <span>{question}</span>
          <RightIcon />
        </button>
      ))}
    </div>
  );
}

const tooLong = (draft: string) => draft.trim().length - MAX_MESSAGE_LENGTH;

function noteFor(chat: Chat): string {
  const over = tooLong(chat.draft);
  const shorten = over > 0 ? `That's ${over} ${over === 1 ? "character" : "characters"} too long to send in one message.` : "";
  if (chat.notice || shorten) return [chat.notice, shorten].filter(Boolean).join(" ");
  const left = MAX_VISITOR_MESSAGES - chat.sent;
  const letters = MAX_MESSAGE_LENGTH - chat.draft.length;
  const parts: string[] = [];
  if (left <= 5) parts.push(left === 1 ? "Last message in this chat." : `${left} messages left in this chat.`);
  if (letters <= 60) {
    parts.push(letters > 0 ? `${letters} characters left.` : "That is the longest a message can be.");
  }
  if (parts.length) return parts.join(" ");
  return chat.sent
    ? ""
    : "Claude, an AI by Anthropic, writes the replies. This chat disappears when you close the tab. Please don't share anything private.";
}

const OFF_THE_CLOCK: Record<NonNullable<Chat["why"]>, string> = {
  budget: "Live chat has used up its budget for now.",
  day_used: "Live chat has reached today's limit for this network.",
  offline: "Live chat isn't running right now.",
};

/** The message box is hidden, so say that what's in it is safe. */
const cardNote = ({ notice, draft }: Chat) =>
  [notice, hasText(draft) && "Your message is saved for when live chat is back."].filter(Boolean).join(" ");

export function ChatRoom({ id, chat, player, onBack, onDraft, onSend, onNewChat }: Props) {
  const { name, job, age, personality } = CHARACTERS[id];
  const started = chat.lines.length > 1;
  const playing = player.playing === id;
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const greeting = useRef<HTMLDivElement>(null);
  const greetingWas = useRef<DOMRect | null>(null);
  // Lines that were already here when the room opened are shown at once; only new replies are revealed.
  const [oldLines] = useState(chat.lines.length);

  const [toBottom] = useState(() => () => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  });
  useLayoutEffect(toBottom, [toBottom, chat.lines.length, chat.waiting]);

  useLayoutEffect(() => {
    const node = input.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(120, node.scrollHeight)}px`;
    // Words given back after a failure can be longer than the box, so show the end, where the cursor is.
    if (node.selectionEnd === node.value.length) node.scrollTop = node.scrollHeight;
  }, [chat.draft, chat.mode]);

  // The opening line shrinks into the conversation instead of jumping there.
  useLayoutEffect(() => {
    const from = greetingWas.current;
    greetingWas.current = null;
    if (!started || !from || !greeting.current || reducedMotion()) return;
    const to = greeting.current.getBoundingClientRect();
    greeting.current.animate(
      [
        { transformOrigin: "0 0", transform: `translateY(${from.top - to.top}px) scale(1.35)`, opacity: 0.4 },
        { transformOrigin: "0 0", transform: "none", opacity: 1 },
      ],
      { duration: 520, easing: "cubic-bezier(.16,1,.3,1)" },
    );
  }, [started]);

  const send = (text: string, typed: boolean) => {
    const message = text.trim();
    if (!hasText(message) || tooLong(message) > 0 || !canSend(chat)) return;
    if (!started) greetingWas.current = greeting.current?.getBoundingClientRect() ?? null;
    onSend(message, typed);
    if (typed) input.current?.focus();
  };

  const note = noteFor(chat);
  const scripted = chat.mode === "scripted";

  const stopped = chat.expired || isFinished(chat);

  // When what had the keyboard is replaced, move to what took its place.
  const card = useRef<HTMLDivElement>(null);
  const hadCard = useRef(false);
  useLayoutEffect(() => {
    const cameBack = hadCard.current && !card.current;
    hadCard.current = card.current !== null;
    if (document.activeElement !== document.body) return;
    // The first question disappears with the rest once it's asked. The conversation takes over then,
    // because focusing the message box would open the keyboard on a phone and hide the reply.
    const target = card.current ?? (cameBack ? input.current : started ? log.current : null);
    target?.focus({ preventScroll: true });
  }, [stopped, scripted, started]);

  let foot;
  if (stopped) {
    foot = (
      <div ref={card} className="stopcard" tabIndex={-1}>
        <p>
          {chat.expired ? (
            <>
              <b>This chat was quiet for too long, so it has ended.</b> It isn&apos;t saved anywhere.
            </>
          ) : (
            <>
              <b>That&apos;s {MAX_VISITOR_MESSAGES} messages, so this chat ends here.</b> It isn&apos;t saved anywhere.
            </>
          )}
          {hasText(chat.draft) && " What you wrote is ready to send in a new one."}
        </p>
        <div className="choices">
          <button type="button" className="btn ink" onClick={onNewChat}>
            New chat with {name}
          </button>
          <button type="button" className="btn ghost" onClick={onBack}>
            Back
          </button>
        </div>
      </div>
    );
  } else if (scripted) {
    foot = (
      <div ref={card} className="stopcard" data-focus="message" tabIndex={-1}>
        <p>
          <b>{name} is off the clock.</b>{" "}
          {OFF_THE_CLOCK[chat.why ?? "offline"]} These questions still get an answer, written in advance.
        </p>
        <Questions id={id} busy={chat.waiting} onAsk={(question) => send(question, false)} />
        <p className="note" role="status">
          {cardNote(chat)}
        </p>
      </div>
    );
  } else {
    foot = (
      <>
        <form
          className="composer"
          // The browser counts spaces at the ends, which are never sent. Our own check decides what is too long.
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            send(chat.draft, true);
          }}
        >
          <textarea
            ref={input}
            data-focus="message"
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            value={chat.draft}
            placeholder={`Write to ${name}`}
            aria-label={`Message to ${name}`}
            aria-describedby="chat-note"
            onChange={(event) => onDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              send(chat.draft, true);
            }}
          />
          <button className="send" aria-label="Send" disabled={!hasText(chat.draft) || tooLong(chat.draft) > 0 || !canSend(chat)}>
            <SendIcon />
          </button>
        </form>
        <p className="note" id="chat-note" role={chat.notice ? "status" : undefined}>
          {note}
        </p>
      </>
    );
  }

  return (
    <section className="chat" data-p={id} aria-label={`Chat with ${name}`}>
      <div className="side">
        <button type="button" className="back" onClick={onBack} aria-label="Back">
          <BackIcon />
          <span>Back</span>
        </button>
        <div className="who">
          <h2>{name}</h2>
          <p className="aicharacter">AI character. Not a real person.</p>
        </div>
        <p className="bio">
          {job}, {age}. {personality}
        </p>
        <SideScore id={id} player={player} />
        <button
          type="button"
          className="btn solid play"
          aria-label={`${playing ? "Pause" : "Hear"} ${name}`}
          onClick={() => player.toggle(id)}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
          <span>{playing ? "Pause" : `Hear ${name}`}</span>
        </button>
      </div>
      <div className={started ? "paper" : "paper start"}>
        <div ref={log} className="log" role="log" aria-label={`Messages with ${name}`} tabIndex={0}>
          <div className="column">
            {chat.lines.map((line, i) => (
              <div key={i} ref={i === 0 ? greeting : undefined} className={`message ${line.from}`}>
                {line.from === "them" && (
                  <i className="speaker">
                    <Glyph id={id} size={8} />
                  </i>
                )}
                {line.from === "them" && i >= oldLines ? (
                  <Reveal text={line.text} onStep={toBottom} />
                ) : (
                  <p>{line.text}</p>
                )}
              </div>
            ))}
            {!started && !scripted && <Questions id={id} busy={false} onAsk={(question) => send(question, false)} />}
            {chat.waiting && (
              <div className="message them typing">
                <i className="speaker">
                  <Glyph id={id} size={8} />
                </i>
                <p>
                  <span className="sr">{name} is typing</span>
                  {[0, 1, 2, 3].map((n) => (
                    <Glyph key={n} id={id} size={7} />
                  ))}
                </p>
              </div>
            )}
          </div>
        </div>
        <div className="foot">{foot}</div>
      </div>
    </section>
  );
}
