// @vitest-environment node
import { CHAT_BURST, CHAT_KEEP, CHAT_MAX, CHAT_WINDOW, MatchError, chatNotice, cleanChat, createMatch, joinMatch, say, setMuted, summaryOf, viewOf } from "./match";

const T0 = 1_700_000_000_000;
const started = () => {
  const m = createMatch({ id: "abcdef", scenarioId: "crossroads", clock: "async", hostSide: 0, hostToken: "host", hostName: "Ann", invite: "inv", seed: 1, now: T0 });
  joinMatch(m, "inv", "guest", T0, "Bob");
  return m;
};

describe("online chat", () => {
  it("needs an opponent and a message", () => {
    const m = createMatch({ id: "abcdef", scenarioId: "crossroads", clock: "async", hostSide: 0, hostToken: "host", invite: "inv", seed: 1, now: T0 });
    expect(() => say(m, 0, "hello?", T0)).toThrow(MatchError);
    joinMatch(m, "inv", "guest", T0);
    expect(() => say(m, 0, "   \n ", T0)).toThrow(/Write a message/);
    expect(() => say(m, 0, 42, T0)).toThrow(/Write a message/);
  });

  it("numbers the lines and shows them to both players", () => {
    const m = started();
    say(m, 0, "Good luck!", T0 + 1);
    say(m, 1, "  You too\n:) ", T0 + 2);
    expect(viewOf(m, 1).chat.map((c) => [c.id, c.side, c.text])).toEqual([
      [1, 0, "Good luck!"],
      [2, 1, "You too :)"],
    ]);
    // Unread: the latest line from the opponent.
    expect(summaryOf(m, 0).foeChat).toBe(2);
    expect(summaryOf(m, 1).foeChat).toBe(1);
  });

  it("cleans and shortens lines, and keeps the last ones", () => {
    expect(cleanChat("a\u0000b\u0007   c")).toBe("a b c");
    expect(cleanChat("x".repeat(CHAT_MAX + 50))).toHaveLength(CHAT_MAX);
    const m = started();
    for (let i = 0; i < CHAT_KEEP + 10; i++) say(m, (i % 2) as 0 | 1, `line ${i}`, T0 + i * CHAT_WINDOW);
    const chat = viewOf(m, 0).chat;
    expect(chat).toHaveLength(CHAT_KEEP);
    expect(chat[chat.length - 1].id).toBe(CHAT_KEEP + 10);
  });

  it("slows down floods per player", () => {
    const m = started();
    for (let i = 0; i < CHAT_BURST; i++) say(m, 0, `spam ${i}`, T0 + i);
    expect(() => say(m, 0, "more", T0 + CHAT_BURST)).toThrow(/Slow down/);
    expect(() => say(m, 1, "my turn to talk", T0 + CHAT_BURST)).not.toThrow();
    expect(() => say(m, 0, "later", T0 + CHAT_WINDOW + CHAT_BURST)).not.toThrow();
  });

  it("notifies with the sender's name, unless muted", () => {
    const m = started();
    const msg = say(m, 1, "Your move!", T0);
    expect(chatNotice(m, msg)).toEqual({ title: "Bob", body: "Your move!" });
    setMuted(m, 0, true);
    expect(viewOf(m, 0).muted).toBe(true);
    expect(viewOf(m, 1).muted).toBe(false);
    expect(chatNotice(m, say(m, 1, "hello?", T0 + 1))).toBeNull();
    // Muting is one way: the other side still gets notified.
    expect(chatNotice(m, say(m, 0, "hi", T0 + 2))).toEqual({ title: "Ann", body: "hi" });
  });

  it("works for matches stored before the chat existed", () => {
    const m = started();
    delete m.chat;
    delete m.muted;
    expect(viewOf(m, 0).chat).toEqual([]);
    expect(summaryOf(m, 0).foeChat).toBe(0);
    expect(say(m, 0, "first", T0).id).toBe(1);
  });
});
