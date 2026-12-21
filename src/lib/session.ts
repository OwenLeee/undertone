import { CHARACTER_IDS, CHARACTERS, type CharacterId } from "@/characters/characters";
import { MAX_VISITOR_MESSAGES, type ChatMessage, type ChatRequest, type ChatResponse } from "./chat-api";

/** Everything a visitor does lives here, in memory. Closing or reloading the tab clears it. */
export type View =
  | { screen: "browse" | "like"; index: number }
  | { screen: "liked"; index: number; done: boolean }
  | { screen: "chat"; index: number; id: CharacterId };

export type Line = { from: "them" | "me"; text: string };

export type Chat = {
  /** Tells a late reply which chat it belongs to. */
  key: string;
  /** The first line is always the character's greeting. */
  lines: Line[];
  sent: number;
  token: string | null;
  waiting: boolean;
  mode: "live" | "scripted";
  why?: "budget" | "day_used" | "offline";
  /** Live replies that failed in a row. */
  failures: number;
  expired: boolean;
  draft: string;
  notice: string;
};

export type Session = {
  view: View;
  liked: CharacterId[];
  passed: CharacterId[];
  chats: Partial<Record<CharacterId, Chat>>;
  removed: { id: CharacterId; chat?: Chat } | null;
};

export type Action =
  | { type: "show"; view: View }
  | { type: "like"; id: CharacterId }
  | { type: "pass"; id: CharacterId }
  | { type: "remove"; id: CharacterId }
  | { type: "undo" }
  | { type: "restart" }
  | { type: "open_chat"; id: CharacterId; key: string; live: boolean }
  | { type: "draft"; id: CharacterId; text: string }
  | { type: "send"; id: CharacterId; text: string; typed: boolean }
  | { type: "reply"; id: CharacterId; key: string; response: ChatResponse }
  /** `text` is what was typed, to give back. It is empty for one of the written questions. */
  | { type: "not_sent"; id: CharacterId; key: string; notice: string; text: string; liveFailed?: boolean }
  | { type: "expired"; id: CharacterId; key: string; text: string };

export const FIRST_VIEW: View = { screen: "browse", index: 0 };

export const newSession = (): Session => ({ view: FIRST_VIEW, liked: [], passed: [], chats: {}, removed: null });

export function newChat(id: CharacterId, key: string, live: boolean): Chat {
  return {
    key,
    lines: [{ from: "them", text: CHARACTERS[id].greeting }],
    sent: 0,
    token: null,
    waiting: false,
    mode: live ? "live" : "scripted",
    why: live ? undefined : "offline",
    failures: 0,
    expired: false,
    draft: "",
    notice: "",
  };
}

export const isFinished = (chat: Chat) => chat.sent >= MAX_VISITOR_MESSAGES && !chat.waiting;
export const canSend = (chat: Chat) => !chat.waiting && !chat.expired && chat.sent < MAX_VISITOR_MESSAGES;

export function requestFor(id: CharacterId, chat: Chat, text: string): ChatRequest {
  const earlier = chat.lines.slice(1).map<ChatMessage>((line) => ({
    role: line.from === "me" ? "user" : "assistant",
    content: line.text,
  }));
  const messages = [...earlier, { role: "user" as const, content: text }];
  return chat.token ? { character: id, messages, token: chat.token } : { character: id, messages };
}

const without = (ids: CharacterId[], id: CharacterId) => ids.filter((other) => other !== id);

/** One failure keeps the message box. After a second in a row, live chat is down and the written questions take over. */
function afterFailure(chat: Chat): Pick<Chat, "failures" | "mode" | "why"> {
  const failures = chat.failures + 1;
  return failures < 2 && chat.mode === "live"
    ? { failures, mode: "live", why: undefined }
    : { failures, mode: "scripted", why: "offline" };
}

function afterReply(chat: Chat, { mode, why }: ChatResponse): Pick<Chat, "failures" | "mode" | "why" | "notice"> {
  if (why !== "failed") return { failures: 0, mode, why, notice: "" };
  const next = afterFailure(chat);
  const notice = next.mode === "live" ? "Live chat didn't respond, so that answer was written in advance." : "";
  return { ...next, notice };
}

/** Puts words back in the message box, before anything typed since. Together they may be too long to send, but nothing is cut. */
const giveBack = (text: string, draft: string) => [text, draft].filter(Boolean).join(" ");

/** Changes one chat, including one that was removed and could still be brought back. */
function changeChat(state: Session, id: CharacterId, key: string | null, change: (chat: Chat) => Chat): Session {
  const chat = state.chats[id];
  if (chat && (key === null || chat.key === key)) return { ...state, chats: { ...state.chats, [id]: change(chat) } };
  const removed = state.removed;
  if (removed?.id === id && removed.chat && removed.chat.key === key) {
    return { ...state, removed: { id, chat: change(removed.chat) } };
  }
  return state;
}

export function reduce(state: Session, action: Action): Session {
  switch (action.type) {
    case "show":
      return { ...state, view: action.view, removed: null };
    case "like":
      return {
        ...state,
        liked: CHARACTER_IDS.filter((id) => id === action.id || state.liked.includes(id)),
        passed: without(state.passed, action.id),
      };
    case "pass":
      return state.liked.includes(action.id) || state.passed.includes(action.id)
        ? state
        : { ...state, passed: [...state.passed, action.id] };
    case "remove": {
      const chats = { ...state.chats };
      delete chats[action.id];
      const removed = { id: action.id, chat: state.chats[action.id] };
      return { ...state, liked: without(state.liked, action.id), chats, removed };
    }
    case "undo": {
      if (!state.removed) return state;
      const { id, chat } = state.removed;
      const liked = CHARACTER_IDS.filter((other) => other === id || state.liked.includes(other));
      return { ...state, liked, chats: chat ? { ...state.chats, [id]: chat } : state.chats, removed: null };
    }
    case "restart":
      return { ...state, view: FIRST_VIEW, passed: [], removed: null };
    case "open_chat": {
      const chat = { ...newChat(action.id, action.key, action.live), draft: state.chats[action.id]?.draft ?? "" };
      return { ...state, chats: { ...state.chats, [action.id]: chat } };
    }
    case "draft":
      return changeChat(state, action.id, null, (chat) => ({ ...chat, draft: action.text, notice: "" }));
    case "send":
      return changeChat(state, action.id, null, (chat) => ({
        ...chat,
        lines: [...chat.lines, { from: "me", text: action.text }],
        sent: chat.sent + 1,
        waiting: true,
        draft: action.typed ? "" : chat.draft,
        notice: "",
      }));
    case "reply":
      return changeChat(state, action.id, action.key, (chat) => ({
        ...chat,
        lines: [...chat.lines, { from: "them", text: action.response.reply }],
        token: action.response.token,
        waiting: false,
        ...afterReply(chat, action.response),
      }));
    case "not_sent":
      return changeChat(state, action.id, action.key, (chat) => {
        const next = action.liveFailed ? afterFailure(chat) : null;
        return {
          ...chat,
          ...next,
          lines: chat.lines.slice(0, -1),
          sent: chat.sent - 1,
          waiting: false,
          draft: giveBack(action.text, chat.draft),
          // Once the written questions take over, they say all there is to say.
          notice: next?.mode === "scripted" ? "" : action.notice,
        };
      });
    case "expired":
      return changeChat(state, action.id, action.key, (chat) => ({
        ...chat,
        lines: chat.lines.slice(0, -1),
        sent: chat.sent - 1,
        waiting: false,
        draft: giveBack(action.text, chat.draft),
        expired: true,
      }));
  }
}

/** A saved view may point at something that is gone, for example after a reload. Returns the nearest one that exists. */
export function restoreView(saved: unknown, state: Session): View {
  const view = saved as Partial<{ screen: string; index: number; done: boolean; id: CharacterId }> | null | undefined;
  const index = Number.isInteger(view?.index) ? Math.min(CHARACTER_IDS.length - 1, Math.max(0, view!.index!)) : 0;
  switch (view?.screen) {
    case "chat":
      return view.id && state.chats[view.id]
        ? { screen: "chat", index, id: view.id }
        : { screen: "liked", index, done: false };
    case "liked":
      return { screen: "liked", index, done: view.done === true };
    case "like":
      return { screen: state.liked.includes(CHARACTER_IDS[index]!) ? "like" : "browse", index };
    default:
      return { screen: "browse", index };
  }
}
