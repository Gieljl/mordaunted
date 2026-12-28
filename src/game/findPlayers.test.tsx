// @vitest-environment jsdom
// Find players: to whoever waits for an opponent, or a battle of your own on the board.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMatch, invitePreview, joinMatch, viewOf, type Match } from "../../server/src/match";
import { postingOf } from "../../server/src/waitingRoom";
import { findOn } from "./FindPlayers";
import type { OnlineEntry, OpenBattle } from "./online";

const T0 = Date.now();
const open = (id: string, clock: "realtime" | "async", minutes: number): OpenBattle => ({ id, invite: "x", host: id, scenarioId: "crossroads", clock, side: 1, control: "normandy", reinforcements: false, createdAt: T0 - minutes * 60_000 });
const mine = (id: string, clock: "realtime" | "async", more: Partial<OnlineEntry> = {}): OnlineEntry => ({ id, token: "t", side: 0, scenarioId: "crossroads", clock, createdAt: T0, status: "waiting", open: true, ...more });

describe("whom Find players finds", () => {
  // The board has the newest battle first.
  const board = [open("new", "realtime", 1), open("slow", "async", 5), open("old", "realtime", 9)];

  it("the player who has waited longest at this pace", () => {
    expect(findOn(board, [], "realtime")).toEqual({ take: board[2] });
    expect(findOn(board, [], "async")).toEqual({ take: board[1] });
  });

  it("never yourself: then the battle you have on the board, and no second one", () => {
    expect(findOn(board, [mine("old", "realtime")], "realtime")).toEqual({ take: board[0] });
    const own = mine("slow", "async");
    expect(findOn(board, [own], "async")).toEqual({ mine: own });
    // One that is called off, sent to a friend or already going is not on the board.
    for (const more of [{ gone: true }, { open: undefined }, { status: "playing" as const }]) expect(findOn([], [mine("a", "async", more)], "async")).toEqual({ post: "async" });
  });

  it("a battle of your own when nobody waits", () => expect(findOn([], [], "realtime")).toEqual({ post: "realtime" }));
});

describe("Find players in the game", () => {
  let root: HTMLDivElement;
  let app: Root;
  /** The battle in the waiting room, and what the app asked the server. */
  let waiting: Match | null;
  let asked: { url: string; body: Record<string, unknown> }[];
  const settle = (ms = 60) => act(async () => new Promise((r) => setTimeout(r, ms)));
  /** In the popup while it is open: the camp behind it has the same choices. */
  const button = (text: RegExp) => [...(root.querySelector("[role=dialog]") ?? root).querySelectorAll("button")].find((b) => text.test(b.textContent ?? ""));
  const click = async (el: Element | null | undefined) => {
    expect(el).toBeTruthy();
    await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await settle();
  };
  const match = (id: string, hostSide: 0 | 1, hostName: string) => createMatch({ id, scenarioId: "crossroads", clock: "realtime", hostSide, hostToken: "host", hostName, invite: "x", seed: 1, now: T0, open: true });

  beforeAll(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    window.scrollTo = () => {};
    Element.prototype.scrollIntoView ??= () => {};
    vi.stubEnv("VITE_ONLINE_SERVER", "https://server.invalid");
    vi.stubGlobal("WebSocket", class { close() {} send() {} });
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      const url = String(input).replace("https://server.invalid", "");
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      asked.push({ url, body });
      const answer = () => {
        if (url === "/waiting") return { games: waiting ? [postingOf(waiting, "s", T0)] : [] };
        if (url === "/games/theirs/invite/x") return invitePreview(waiting!, "x");
        if (url === "/games/theirs/join") return joinMatch(waiting!, "x", "guest", T0, body.name), { token: "guest", side: 1, view: viewOf(waiting!, 1) };
        if (url === "/games") return { id: "new", token: "host", side: 0, invite: "x", view: viewOf(match("new", 0, body.name), 0) };
        return null;
      };
      const data = answer();
      return new Response(JSON.stringify(data ?? { error: "no" }), { status: data ? 200 : 404 });
    });
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  /** The game as the homepage's button opens it. */
  const arrive = async () => {
    asked = [];
    localStorage.clear();
    localStorage.setItem("mordaunted:tutorial-done", "1");
    localStorage.setItem("mordaunted:name", "Bert");
    history.replaceState(null, "", "?find");
    vi.resetModules();
    const { MordauntedGame } = await import("./MordauntedGame");
    root = document.createElement("div");
    document.body.appendChild(root);
    app = createRoot(root);
    await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
    await settle();
  };
  afterEach(async () => {
    await act(async () => app.unmount());
    root.remove();
  });

  it("shows whose battle it found, and starts it once the player accepts", async () => {
    waiting = match("theirs", 0, "Anna");
    await arrive();
    expect(root.querySelector('[role=dialog][aria-label="Find players"]')?.textContent).toMatch(/Anna waits for an opponent on /);
    // The link has done its work: a reload is the game as it is.
    expect(location.search).toBe("");
    await click(button(/^See their battle$/));
    expect(root.textContent).toMatch(/Anna invites you to fight/);
    expect(asked.some(({ url }) => url === "/games/theirs/join")).toBe(false);
    await click(button(/^Accept and play$/));
    expect(waiting.names[1]).toBe("Bert");
    expect(root.querySelector(".md-game")).not.toBeNull();
  });

  it("puts a battle on the board when nobody waits", async () => {
    waiting = null;
    await arrive();
    await click(button(/^Async$/));
    await click(button(/^Wait for an opponent$/));
    expect(asked.find(({ url }) => url === "/games")?.body).toMatchObject({ clock: "async", open: true, name: "Bert" });
    expect(root.textContent).toMatch(/Your battle is on the board/);
  });
});
