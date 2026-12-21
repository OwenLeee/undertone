import { describe, expect, it } from "vitest";
import { CHARACTER_IDS } from "@/characters/characters";
import { newSession, reduce, requestFor, restoreView, type Action, type Session } from "@/lib/session";
import { durationOf, scoreOf } from "@/lib/score";

const play = (...actions: Action[]) => actions.reduce(reduce, newSession());
const open: Action = { type: "open_chat", id: "tess", key: "k1", live: true };
const send: Action = { type: "send", id: "tess", text: "Hello", typed: true };
const reply: Action = { type: "reply", id: "tess", key: "k1", response: { reply: "Hi.", token: "t", mode: "live" } };

describe("likes", () => {
  it("keeps the order people appear in, not the order they were liked", () => {
    const session = play({ type: "like", id: "rafi" }, { type: "like", id: "tess" });
    expect(session.liked).toEqual(["tess", "rafi"]);
  });

  it("keeps a like when that person is passed later", () => {
    const session = play({ type: "like", id: "tess" }, { type: "pass", id: "tess" });
    expect(session).toMatchObject({ liked: ["tess"], passed: [] });
  });

  it("brings the chat back when a removal is undone", () => {
    const removed = play({ type: "like", id: "tess" }, open, send, reply, { type: "remove", id: "tess" });
    expect(removed).toMatchObject({ liked: [], chats: {} });
    const undone = reduce(removed, { type: "undo" });
    expect(undone.liked).toEqual(["tess"]);
    expect(undone.chats.tess?.lines).toHaveLength(3);
  });
});

describe("chats", () => {
  it("sends the conversation without the opening line, and with its signature", () => {
    const { chats } = play(open, send, reply);
    expect(requestFor("tess", chats.tess!, "More")).toEqual({
      character: "tess",
      token: "t",
      messages: [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Hi." },
        { role: "user", content: "More" },
      ],
    });
  });

  it("puts a reply that arrives after a removal into the chat that undo restores", () => {
    const session = play({ type: "like", id: "tess" }, open, send, { type: "remove", id: "tess" }, reply, { type: "undo" });
    expect(session.chats.tess).toMatchObject({ waiting: false, token: "t" });
  });

  it("ignores a late reply meant for an earlier chat with the same person", () => {
    const session = play(open, send, { ...open, key: "k2" }, reply);
    expect(session.chats.tess).toMatchObject({ key: "k2", sent: 0 });
    expect(session.chats.tess?.lines).toHaveLength(1);
  });

  it("gives the words back when a message could not be sent", () => {
    const session = play(open, send, { type: "not_sent", id: "tess", key: "k1", notice: "No", text: "Hello" });
    expect(session.chats.tess).toMatchObject({ sent: 0, draft: "Hello", notice: "No", waiting: false });
    expect(session.chats.tess?.lines).toHaveLength(1);
  });
});

describe("when live chat fails", () => {
  const failed: Action = { type: "not_sent", id: "tess", key: "k1", notice: "Try again", text: "Hello", liveFailed: true };
  const written: Action = { ...reply, response: { reply: "From the list.", token: "t", mode: "scripted", why: "failed" } };

  it("keeps the message box and the words after one failure", () => {
    expect(play(open, send, failed).chats.tess).toMatchObject({ mode: "live", draft: "Hello", notice: "Try again", sent: 0 });
  });

  it("offers the written questions after two in a row, and still keeps the words", () => {
    const { tess } = play(open, send, failed, send, failed).chats;
    expect(tess).toMatchObject({ mode: "scripted", why: "offline", draft: "Hello" });
  });

  it("starts counting again after a live reply", () => {
    expect(play(open, send, failed, send, reply, send, failed).chats.tess).toMatchObject({ mode: "live" });
  });

  it("shows a written answer to a question without closing the message box, and says what it is", () => {
    const { tess } = play(open, send, written).chats;
    expect(tess).toMatchObject({ mode: "live", notice: expect.stringContaining("written in advance") });
    expect(play(open, send, written, send, written).chats.tess).toMatchObject({ mode: "scripted", why: "offline" });
  });

  it("keeps saved words while a question is asked, and until live chat is back", () => {
    const ask: Action = { type: "send", id: "tess", text: "A question", typed: false };
    expect(play(open, send, failed, send, failed, ask, reply).chats.tess).toMatchObject({ mode: "live", draft: "Hello" });
  });

  it("closes the message box at once when the budget is used up", () => {
    const budget: Action = { ...reply, response: { reply: "No.", token: "t", mode: "scripted", why: "budget" } };
    expect(play(open, send, budget).chats.tess).toMatchObject({ mode: "scripted", why: "budget" });
  });

  it("puts returned words before anything typed since", () => {
    const typing: Action = { type: "draft", id: "tess", text: "and more" };
    expect(play(open, send, typing, failed).chats.tess?.draft).toBe("Hello and more");
  });

  it("never cuts returned words, even when they are too long to send together", () => {
    const typing: Action = { type: "draft", id: "tess", text: "b".repeat(300) };
    const long: Action = { ...send, text: "a".repeat(300) } as Action;
    const { tess } = play(open, long, typing, { ...failed, text: "a".repeat(300) } as Action).chats;
    expect(tess?.draft).toBe(`${"a".repeat(300)} ${"b".repeat(300)}`);
  });

  it("closes the message box when this address has had its live replies for today", () => {
    const today: Action = { ...reply, response: { reply: "No.", token: "t", mode: "scripted", why: "day_used" } };
    expect(play(open, send, today).chats.tess).toMatchObject({ mode: "scripted", why: "day_used" });
  });

  it("carries an unsent message from an expired chat into the new one", () => {
    const expired: Action = { type: "expired", id: "tess", key: "k1", text: "Hello" };
    const session = play(open, send, expired);
    expect(session.chats.tess).toMatchObject({ expired: true, draft: "Hello" });
    expect(reduce(session, { ...open, key: "k2" }).chats.tess).toMatchObject({ key: "k2", expired: false, draft: "Hello" });
  });
});

describe("going back to a saved view", () => {
  const empty: Session = newSession();
  it("falls back when what it showed is gone", () => {
    expect(restoreView({ screen: "chat", index: 2, id: "tess" }, empty)).toEqual({ screen: "liked", index: 2, done: false });
    expect(restoreView({ screen: "like", index: 2 }, empty)).toEqual({ screen: "browse", index: 2 });
    expect(restoreView({ screen: "browse", index: 99 }, empty)).toEqual({ screen: "browse", index: 5 });
    expect(restoreView("rubbish", empty)).toEqual({ screen: "browse", index: 0 });
  });
});

describe("the score", () => {
  it.each(CHARACTER_IDS)("draws %s's voice inside its box and in time with the recording", (id) => {
    const marks = scoreOf(id, 1000, 300);
    expect(marks.length).toBeGreaterThan(30);
    for (const mark of marks) {
      expect(mark.time).toBeLessThan(durationOf(id));
      expect(mark.x).toBeGreaterThan(0);
      expect(mark.x).toBeLessThan(1000);
      expect(mark.y).toBeGreaterThan(0);
      expect(mark.y).toBeLessThan(300);
    }
  });
});
