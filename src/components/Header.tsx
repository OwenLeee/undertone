import { CHARACTER_IDS, CHARACTERS, type CharacterId } from "@/characters/characters";
import type { Session } from "@/lib/session";
import { Glyph, LikeIcon } from "./icons";

type Props = { session: Session; onJump: (index: number) => void; onOpenLiked: () => void };

function stateOf(session: Session, id: CharacterId, index: number) {
  if (session.view.screen !== "liked" && session.view.index === index) return "now";
  if (session.liked.includes(id)) return "liked";
  return session.passed.includes(id) ? "passed" : "";
}

export function Header({ session, onJump, onOpenLiked }: Props) {
  const count = session.liked.length;
  return (
    <header className="top">
      <h1 className="logo">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static SVG needs no image service */}
        <img src="/brand/undertone-lockup.svg" alt="Undertone" width="211" height="44" />
      </h1>
      <p className="tag">Hear someone before you meet them.</p>
      <nav className="roster" aria-label="Six voices">
        {CHARACTER_IDS.map((id, index) => {
          const state = stateOf(session, id, index);
          const suffix = state === "now" ? ", showing now" : state ? `, ${state}` : "";
          return (
            <button
              key={id}
              type="button"
              className={state}
              data-p={id}
              aria-label={CHARACTERS[id].name + suffix}
              aria-current={state === "now" ? "true" : undefined}
              onClick={() => onJump(index)}
            >
              <Glyph id={id} size={state === "now" ? 9 : 7} />
            </button>
          );
        })}
      </nav>
      <p className="ai">AI voices. Nobody here is real.</p>
      <button
        type="button"
        className="likedlink"
        aria-current={session.view.screen === "liked" ? "page" : undefined}
        onClick={onOpenLiked}
      >
        <LikeIcon />
        <span>Liked </span>
        {/* The key restarts the small bump when the number changes. */}
        <b key={count} className={count ? "bump" : undefined}>
          {count}
        </b>
        <span className="sr">{count === 1 ? " person" : " people"}</span>
      </button>
    </header>
  );
}
