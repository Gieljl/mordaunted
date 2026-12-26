// @vitest-environment jsdom
import { OnlineEntry, badgeCount, badgeGames, linkFromUrl, parseLink, seatUrl, syncBadge, upgradeIn } from "./online";
import battles from "./fixtures/battles-before-siege-engines.json";
import { GameState, unitOf, viewFor } from "./engine/engine";

const ID = "aB3_x-9KqLmN";
const KEY = "Zx8_yW-7vU6tS5rQ";
const TOKEN = "Tk1_2345678901234567890123456789";
const LINK = `https://mordaunted.yasat.nl/play/?join=${ID}.${KEY}`;

describe("parseLink", () => {
  it("reads an invite link", () => {
    expect(parseLink(LINK)).toEqual({ kind: "join", id: ID, invite: KEY });
  });

  it("finds the link in a shared message", () => {
    const text = `Joris invites you for a battle of Mordaunted on The Ford (Realtime). You lead the Men.\n${LINK}`;
    expect(parseLink(text)).toEqual({ kind: "join", id: ID, invite: KEY });
  });

  it("drops a full stop after the link", () => {
    expect(parseLink(`Play with me: ${LINK}.`)).toEqual({ kind: "join", id: ID, invite: KEY });
  });

  it("reads a link wrapped in another site's redirect", () => {
    const wrapped = `https://l.example.com/l.php?u=${encodeURIComponent(LINK)}&h=AT0`;
    expect(parseLink(wrapped)).toEqual({ kind: "join", id: ID, invite: KEY });
  });

  it("takes the bare code", () => {
    expect(parseLink(`  ${ID}.${KEY}\n`)).toEqual({ kind: "join", id: ID, invite: KEY });
  });

  it("reads a seat link, with or without the invite", () => {
    expect(parseLink(`https://mordaunted.yasat.nl/play/?seat=${ID}.${TOKEN}`)).toEqual({ kind: "seat", id: ID, token: TOKEN });
    expect(parseLink(`https://mordaunted.yasat.nl/play/?seat=${ID}.${TOKEN}.${KEY}`)).toEqual({ kind: "seat", id: ID, token: TOKEN, invite: KEY });
  });

  it("refuses anything else", () => {
    expect(parseLink("")).toBeNull();
    expect(parseLink("hello there")).toBeNull();
    expect(parseLink("https://mordaunted.yasat.nl/play/")).toBeNull();
    expect(parseLink("https://mordaunted.yasat.nl/play/?join=short")).toBeNull();
    // An invite has two parts, never three.
    expect(parseLink(`https://mordaunted.yasat.nl/play/?join=${ID}.${KEY}.${KEY}`)).toBeNull();
    expect(parseLink(`${ID}.${TOKEN}.${KEY}`)).toBeNull();
  });
});

describe("links the page opens with", () => {
  const open = (search: string) => {
    window.history.replaceState(null, "", `/play/${search}`);
    return linkFromUrl();
  };
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("reads ?join and ?seat", () => {
    expect(open(`?join=${ID}.${KEY}`)).toEqual({ kind: "join", id: ID, invite: KEY });
    expect(open(`?seat=${ID}.${TOKEN}`)).toEqual({ kind: "seat", id: ID, token: TOKEN });
  });

  it("reads an invite shared to the app", () => {
    const text = `Join me for a battle of Mordaunted.\n${LINK}`;
    expect(open(`?title=Mordaunted&text=${encodeURIComponent(text)}&url=`)).toEqual({ kind: "join", id: ID, invite: KEY });
    expect(open(`?url=${encodeURIComponent(LINK)}`)).toEqual({ kind: "join", id: ID, invite: KEY });
  });

  it("finds nothing in other shared text", () => {
    expect(open(`?text=${encodeURIComponent("Shall we play tonight?")}`)).toBeNull();
    expect(open("")).toBeNull();
  });

  it("makes seat links that read back", () => {
    window.history.replaceState(null, "", "/play/");
    const entry: OnlineEntry = { id: ID, token: TOKEN, side: 0, scenarioId: "x", clock: "async", invite: KEY, createdAt: 0 };
    expect(parseLink(seatUrl(entry))).toEqual({ kind: "seat", id: ID, token: TOKEN });
    expect(parseLink(seatUrl(entry, true))).toEqual({ kind: "seat", id: ID, token: TOKEN, invite: KEY });
  });
});

describe("the badge on the app icon", () => {
  const entry = (id: string, more: Partial<OnlineEntry>): OnlineEntry => ({ id, token: TOKEN, side: 0, scenarioId: "walledtown", clock: "async", createdAt: 0, ...more });

  it("counts the battles waiting for my move or with an unread chat line, each once", () => {
    const games = badgeGames([
      entry("a", { myMove: true }),
      entry("b", { myMove: false, foeChat: 3, chatSeen: 1 }),
      entry("c", { myMove: true, foeChat: 2, chatSeen: 0 }),
      entry("d", { myMove: false, foeChat: 2, chatSeen: 2 }),
      // Muted chat and battles that are gone do not count.
      entry("e", { myMove: false, foeChat: 5, muted: true }),
      entry("f", { myMove: true, gone: true }),
    ]);
    expect(games).toEqual({ turn: ["a", "c"], chat: ["b", "c"] });
    expect(badgeCount(games)).toBe(3);
    expect(badgeCount(badgeGames([]))).toBe(0);
  });

  it("sets and clears the badge where the device has one", async () => {
    const calls: Array<number | "clear"> = [];
    Object.assign(navigator, {
      setAppBadge: async (n: number) => void calls.push(n),
      clearAppBadge: async () => void calls.push("clear"),
    });
    await syncBadge([entry("a", { myMove: true }), entry("b", { myMove: true })]);
    await syncBadge([entry("a", { myMove: false })]);
    expect(calls).toEqual([2, "clear"]);
  });
});

describe("what the server sends about a battle begun under an older version", () => {
  const old = () => viewFor(JSON.parse(JSON.stringify(battles.walledtown.game)) as GameState, 0);

  it("is brought up to this version: a view, a view in a reply, the steps of a history", () => {
    const view = upgradeIn({ game: old() });
    expect(unitOf(view.game, 0, "mortar").hex).toBe(-1);
    const reply = upgradeIn({ token: "t", view: { game: old() } });
    expect(unitOf(reply.view.game, 1, "mortar").hex).toBe(-1);
    const history = upgradeIn({ version: 3, steps: [old(), old()] });
    for (const s of history.steps) expect(s.aims).toEqual([-1, -1]);
  });

  it("leaves other replies alone", () => {
    expect(upgradeIn({ ok: true })).toEqual({ ok: true });
    expect(upgradeIn(null)).toBeNull();
  });
});
