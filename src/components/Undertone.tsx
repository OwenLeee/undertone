"use client";
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { CHARACTER_IDS, CHARACTERS, type CharacterId } from "@/characters/characters";
import type { ChatErrorResponse, ChatResponse } from "@/lib/chat-api";
import { canSend, FIRST_VIEW, newSession, reduce, requestFor, restoreView, type View } from "@/lib/session";
import { usePlayer } from "@/lib/usePlayer";
import { Browse } from "./Browse";
import { ChatRoom } from "./ChatRoom";
import { Header } from "./Header";
import { LikedPage, type LikedPageProps } from "./LikedPage";

const NOT_SENT = "That didn't send. Check your connection and try again.";

/** The whole visit: which screen is showing, who is liked, and every chat. */
export function Undertone({ liveChat }: { liveChat: boolean }) {
  const [session, dispatch] = useReducer(reduce, undefined, newSession);
  const [announcement, announce] = useState("");
  const player = usePlayer(useCallback(() => announce("That recording didn't load. Try again."), []));
  const root = useRef<HTMLDivElement>(null);
  const wantsFocus = useRef<string | null>(null);
  /** True after pressing play while browsing, so the next voice starts by itself. */
  const keepPlaying = useRef(false);
  const { view, chats } = session;
  const id = CHARACTER_IDS[view.index]!;

  const latest = useRef(session);
  useLayoutEffect(() => {
    latest.current = session;
  }, [session]);

  useLayoutEffect(() => {
    if (!wantsFocus.current) return;
    const target = root.current?.querySelector<HTMLElement>(`[data-focus="${wantsFocus.current}"]`);
    wantsFocus.current = null;
    target?.focus({ preventScroll: true });
  });

  /** Shows a screen and records it, so the browser's own back and forward buttons work. */
  const show = useCallback((next: View, focus: string | null, how: "push" | "replace" = "push") => {
    const depth = (window.history.state?.depth as number | undefined) ?? 0;
    if (how === "push") window.history.pushState({ view: next, depth: depth + 1 }, "");
    else window.history.replaceState({ ...window.history.state, view: next, depth }, "");
    wantsFocus.current = focus;
    dispatch({ type: "show", view: next });
  }, []);

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const from = latest.current.view;
      const next = restoreView(event.state?.view ?? FIRST_VIEW, latest.current);
      player.pause();
      const leftChat = from.screen === "chat" && latest.current.liked.includes(from.id) ? from.id : null;
      wantsFocus.current = { browse: "play", like: "chat", chat: "message", liked: leftChat ? `chat-${leftChat}` : "heading" }[
        next.screen
      ];
      dispatch({ type: "show", view: next });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [player]);

  const openChat = useCallback(
    (who: CharacterId) => {
      player.pause();
      if (!latest.current.chats[who]) dispatch({ type: "open_chat", id: who, key: crypto.randomUUID(), live: liveChat });
      show({ screen: "chat", index: latest.current.view.index, id: who }, "message");
    },
    [liveChat, player, show],
  );

  const togglePlay = useCallback(() => {
    keepPlaying.current = player.playing !== id;
    player.toggle(id);
  }, [id, player]);

  const pass = useCallback(() => dispatch({ type: "pass", id }), [id]);

  const like = useCallback(() => {
    dispatch({ type: "like", id });
    show({ screen: "like", index: view.index }, "chat", "replace");
    announce(`You liked ${CHARACTERS[id].name}. An AI character, so the answer is always yes.`);
  }, [id, show, view.index]);

  const next = useCallback(() => {
    const index = view.index + 1;
    const following = CHARACTER_IDS[index];
    if (!following) {
      show({ screen: "liked", index: view.index, done: true }, "heading");
      announce("That's all six.");
      return;
    }
    const focused = document.activeElement as HTMLElement | null;
    const hadFocus = root.current?.contains(focused) ? (focused?.dataset.focus === "pass" ? "pass" : "play") : null;
    show({ screen: "browse", index }, hadFocus, "replace");
    const { name, job, age } = CHARACTERS[following];
    announce(`${name}, ${job}, ${age}.`);
    if (keepPlaying.current) player.play(following);
  }, [player, show, view.index]);

  const leaveChat = useCallback(() => {
    player.pause();
    if (window.history.state?.depth > 0) window.history.back();
    else show({ screen: "liked", index: view.index, done: false }, "heading");
  }, [player, show, view.index]);

  const send = useCallback(async (who: CharacterId, text: string, typed: boolean) => {
    const chat = latest.current.chats[who];
    if (!chat || !canSend(chat)) return;
    const { key } = chat;
    dispatch({ type: "send", id: who, text, typed });
    const giveBack = typed ? text : "";
    const failed = (notice: string, liveFailed = false) =>
      dispatch({ type: "not_sent", id: who, key, notice, text: giveBack, liveFailed });
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestFor(who, chat, text)),
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok) {
        dispatch({ type: "reply", id: who, key, response: (await response.json()) as ChatResponse });
        return;
      }
      const { error, retryAfterSeconds = 60 } = (await response.json()) as ChatErrorResponse;
      if (error === "chat_expired") dispatch({ type: "expired", id: who, key, text: giveBack });
      else if (error === "slow_down") {
        const minutes = Math.ceil(retryAfterSeconds / 60);
        failed(`That's a lot of messages at once. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`);
      } else if (error === "no_reply") failed(`${CHARACTERS[who].name} couldn't reply just then. Your message is saved here to try again.`, true);
      else failed("Something went wrong. Try again in a moment.");
    } catch {
      failed(NOT_SENT);
    }
  }, []);

  const liked: LikedPageProps = {
    session,
    player,
    done: view.screen === "liked" ? view.done : true,
    onKeepListening: () => {
      player.pause();
      show({ screen: "browse", index: view.index }, "play");
    },
    onHearAgain: () => {
      player.pause();
      keepPlaying.current = false;
      dispatch({ type: "restart" });
      show(FIRST_VIEW, "play");
    },
    onChat: openChat,
    onRemove: (who) => {
      if (player.playing === who) player.pause();
      wantsFocus.current = "undo";
      dispatch({ type: "remove", id: who });
    },
    onUndo: () => {
      wantsFocus.current = `chat-${session.removed?.id}`;
      dispatch({ type: "undo" });
    },
  };

  const chat = view.screen === "chat" ? chats[view.id] : undefined;
  return (
    <div className="app" ref={root}>
      {view.screen === "chat" && chat ? (
        <main className="fill">
          <h1 className="sr">Undertone</h1>
          <ChatRoom
            key={chat.key}
            id={view.id}
            chat={chat}
            player={player}
            onBack={leaveChat}
            onDraft={(text) => dispatch({ type: "draft", id: view.id, text })}
            onSend={(text, typed) => void send(view.id, text, typed)}
            onNewChat={() => {
              wantsFocus.current = "message";
              dispatch({ type: "open_chat", id: view.id, key: crypto.randomUUID(), live: liveChat });
            }}
          />
        </main>
      ) : (
        <>
          <Header
            session={session}
            onJump={(index) => {
              player.pause();
              show({ screen: "browse", index }, "play");
            }}
            onOpenLiked={() => {
              if (view.screen === "liked") return;
              player.pause();
              show({ screen: "liked", index: view.index, done: false }, "heading");
            }}
          />
          <main className="fill">
            {view.screen === "liked" ? (
              <LikedPage {...liked} />
            ) : (
              <Browse
                index={view.index}
                matched={view.screen === "like"}
                player={player}
                last={liked}
                onTogglePlay={togglePlay}
                onPass={pass}
                onLike={like}
                onNext={next}
                onChat={() => openChat(id)}
              />
            )}
          </main>
        </>
      )}
      <p className="sr" role="status">
        {announcement}
      </p>
    </div>
  );
}
