// @vitest-environment jsdom
vi.mock("./online", async (original) => ({ ...(await original<object>()), SERVER: "https://server.test" }));

describe("the count of players", () => {
  const day = { now: "2026-12-10" };
  const post = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ day: day.now }));
  const sent = () => post.mock.calls.map(([url, init]) => ({ url, ...JSON.parse(init.body as string) }));
  /** The game opened anew, on this day. */
  const open = async (on: string) => {
    day.now = on;
    vi.setSystemTime(new Date(`${on}T12:00:00Z`));
    vi.resetModules();
    return (await import("./playerCount")).countPlayer;
  };
  const answered = (on: string) => vi.waitFor(() => expect(localStorage.getItem("mordaunted:counted")).toBe(on));
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubGlobal("fetch", post);
    post.mockClear();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reports a device once a day, with only the day it was counted on before", async () => {
    let count = await open("2026-12-10");
    for (let i = 0; i < 3; i++) count();
    await answered("2026-12-10");
    (await open("2026-12-10"))();
    expect(sent()).toEqual([{ url: "https://server.test/stats/player", last: null }]);
    count = await open("2026-12-13");
    count();
    await answered("2026-12-13");
    // Past midnight, with the battle still open.
    vi.setSystemTime(new Date("2026-12-14T00:01:00Z"));
    day.now = "2026-12-14";
    count();
    await answered("2026-12-14");
    expect(sent().slice(1)).toMatchObject([{ last: "2026-12-10" }, { last: "2026-12-13" }]);
  });

  it("is not counted by a server that is out of reach: the next time the game opens it tries again", async () => {
    post.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    (await open("2026-12-10"))();
    await Promise.resolve();
    (await open("2026-12-10"))();
    await answered("2026-12-10");
    expect(sent()).toMatchObject([{ last: null }, { last: null }]);
  });
});
