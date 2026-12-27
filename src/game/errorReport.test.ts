// @vitest-environment jsdom
import { reportedError } from "../../server/src/errors";
import { newGame } from "./engine/engine";

vi.mock("./online", async (original) => ({ ...(await original<object>()), SERVER: "https://server.test" }));

describe("a report of an error", () => {
  const post = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }));
  const sent = () => post.mock.calls.map(([url, init]) => ({ url, ...JSON.parse(init.body as string) }));
  let app: typeof import("./errorReport");
  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal("fetch", post);
    post.mockClear();
    app = await import("./errorReport");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("names the battle on screen, and the server takes it", () => {
    app.drawing(newGame("osgiliath", 1), "ai");
    app.reportError(new TypeError("x is undefined"), "screen");
    expect(sent()).toMatchObject([{ url: "https://server.test/stats/error", place: "screen", message: "x is undefined" }]);
    expect(reportedError(sent()[0], null, 0)).toMatchObject({ message: "x is undefined", battle: "ai, osgiliath, round 1, bid" });
  });

  it("is sent once for each error, and not without end", () => {
    for (let i = 0; i < 3; i++) app.reportError(new Error("The same"), "page");
    expect(sent()).toHaveLength(1);
    for (let i = 0; i < 20; i++) app.reportError(new Error(`Number ${i}`), "page");
    expect(sent()).toHaveLength(5);
  });

  it("is not sent for what is no error of the game", async () => {
    const { OnlineError } = await import("./online");
    const extension = Object.assign(new Error("Boom"), { stack: "a@safari-web-extension://1234/b.js:1:2" });
    for (const e of [new TypeError("Load failed"), new TypeError("Failed to fetch"), new DOMException("No", "NotAllowedError"), new DOMException("Stop", "AbortError"), "Script error.", extension, undefined, new OnlineError("Server error", 500)])
      expect(app.errorReport(e, "page"), String(e)).toBeNull();
    // A part of the game that is gone from the site after an update.
    expect(app.errorReport(new TypeError("Failed to fetch dynamically imported module: https://x.nl/a.js"), "page")).not.toBeNull();
  });

  it("comes from taps, timers and requests too", () => {
    const quiet = (e: Event) => e.preventDefault();
    window.addEventListener("error", quiet);
    app.watchErrors();
    window.dispatchEvent(new ErrorEvent("error", { error: new Error("In a tap"), cancelable: true }));
    window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new Error("In a request") }));
    window.removeEventListener("error", quiet);
    expect(sent().map((r) => r.message)).toEqual(["In a tap", "In a request"]);
  });
});
