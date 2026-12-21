"use client";
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { CHARACTER_IDS, CHARACTERS } from "@/characters/characters";
import { FIRST_VIEW, newSession, reduce, restoreView, type View } from "@/lib/session";
import { usePlayer } from "@/lib/usePlayer";
import { Browse } from "./Browse";
import { Header } from "./Header";
import { LikedPage, type LikedPageProps } from "./LikedPage";

/** The whole visit: which screen is showing, and who is liked. */
export function Undertone() {
  const [session, dispatch] = useReducer(reduce, undefined, newSession);
  const [announcement, announce] = useState("");
  const player = usePlayer(useCallback(() => announce("That recording didn't load. Try again."), []));
  const root = useRef<HTMLDivElement>(null);
  const wantsFocus = useRef<string | null>(null);
  /** True after pressing play while browsing, so the next voice starts by itself. */
  const keepPlaying = useRef(false);
  const { view } = session;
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

  const openChat = useCallback(() => announce("Chat isn't here yet."), []);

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

  return (
    <div className="app" ref={root}>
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
            onChat={openChat}
          />
        )}
      </main>
      <p className="sr" role="status">
        {announcement}
      </p>
    </div>
  );
}
