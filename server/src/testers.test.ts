// @vitest-environment node
import { MatchError } from "./match";
import { TESTERS_MAX, isNews, newsOf, sameCommit, tellAll, versionOf, versionUrl, welcome, withTester, withoutTester } from "./testers";
import { b64u, sendNow, sendPush } from "./webpush";

const device = (n: number) => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: "key", auth: "secret" } });
const TEST = "https://site.example/test/";

describe("who hears of a new test version", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads which test version the site has", () => {
    // As scripts/test-version.mjs writes it.
    expect(versionOf({ commit: "829911b", changes: 2, newest: "The reserves lie beside the board", built: "2027-01-02T13:17:30.000Z" })).toEqual({ commit: "829911b", changes: 2, newest: "The reserves lie beside the board" });
    // One written before it named its newest change, and the game as it is.
    expect(versionOf({ commit: "829911b", changes: 1 })).toEqual({ commit: "829911b", changes: 1, newest: null });
    expect(versionOf({ commit: "5ac1617", changes: 0, newest: " " })).toEqual({ commit: "5ac1617", changes: 0, newest: null });
    // No test version: another page under that address, or nothing that names a commit.
    for (const none of [null, "<html>", [], {}, { commit: 12 }, { commit: "not a commit", changes: 1 }, { changes: 3 }]) expect(versionOf(none)).toBeNull();
    expect(versionOf({ commit: "829911b", changes: "many" })?.changes).toBe(0);
    expect(versionUrl("https://site.example/test", 17)).toBe("https://site.example/test/version.json?look=17");
    expect(versionUrl(TEST, 17)).toBe("https://site.example/test/version.json?look=17");
  });

  it("tells of another test version, not of the same one again or of the game as it is", () => {
    const site = { commit: "829911b", changes: 1, newest: "A change" };
    // The first look, and a push to `test`.
    expect(isNews(site, null)).toBe(true);
    expect(isNews(site, "5ac1617")).toBe(true);
    // A deploy of the game: `test` is as it was.
    expect(isNews(site, "829911b")).toBe(false);
    // The same commit under a name one letter longer.
    expect(isNews(site, "829911b4")).toBe(false);
    expect(sameCommit("829911b4", "829911b")).toBe(true);
    // `test` has nothing that main has not: the test version is the game itself.
    expect(isNews({ commit: "5ac1617", changes: 0, newest: null }, "829911b")).toBe(false);
  });

  it("says what is newest in it, and opens the test version", () => {
    expect(newsOf({ commit: "829911b", changes: 3, newest: "The reserves lie beside the board" }, TEST)).toEqual({
      title: "New test version",
      body: "The reserves lie beside the board",
      url: TEST,
      tag: "mordaunted-test-version",
    });
    expect(newsOf({ commit: "829911b", changes: 1, newest: null }, TEST).body).toBe("Open it to see what is new.");
    const long = newsOf({ commit: "829911b", changes: 1, newest: "A first line that goes on and on ".repeat(12) }, TEST).body;
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long.endsWith("…")).toBe(true);
    // Nothing in either is about a battle: the number on the icon of the game is not theirs to change.
    for (const msg of [newsOf({ commit: "829911b", changes: 1, newest: "A change" }, TEST), welcome(TEST)]) {
      expect(msg).not.toHaveProperty("game");
      expect(msg.url).toBe(TEST);
    }
  });

  it("keeps a device once, the newest last, and no more than it has room for", () => {
    let devices = withTester([], device(1));
    expect(devices).toEqual({ devices: [device(1)], added: true });
    devices = withTester(devices.devices, { ...device(2), expirationTime: null });
    expect(devices).toEqual({ devices: [device(1), device(2)], added: true });
    // The same device again, as it says each time its page opens: nothing new.
    devices = withTester(devices.devices, device(1));
    expect(devices).toEqual({ devices: [device(2), device(1)], added: false });
    expect(withoutTester(devices.devices, device(2).endpoint)).toEqual([device(1)]);
    expect(withoutTester(devices.devices, "https://push.example/unknown")).toEqual(devices.devices);
    // What is no subscription is refused, as for a battle.
    expect(() => withTester([], { endpoint: "http://push.example/1", keys: device(1).keys })).toThrow(MatchError);
    expect(() => withTester([], { endpoint: device(1).endpoint })).toThrow(MatchError);
    expect(() => withoutTester([], 12)).toThrow(MatchError);
    // One more than there is room for: the one that asked longest ago goes.
    let many = [] as ReturnType<typeof device>[];
    for (let n = 0; n <= TESTERS_MAX; n++) many = withTester(many, device(n)).devices;
    expect(many).toHaveLength(TESTERS_MAX);
    expect(many[0]).toEqual(device(1));
    expect(many.at(-1)).toEqual(device(TESTERS_MAX));
  });

  it("tells every device, and says which of them their push service no longer knows", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const answers: Record<string, () => Promise<"ok" | "gone" | "failed">> = {
      [device(1).endpoint]: async () => "ok",
      [device(2).endpoint]: async () => "gone",
      [device(3).endpoint]: async () => "failed",
      // Keys that are no keys: the others are told all the same.
      [device(4).endpoint]: async () => Promise.reject(new Error("no keys")),
      [device(5).endpoint]: async () => "ok",
    };
    expect(await tellAll([1, 2, 3, 4, 5].map(device), (sub) => answers[sub.endpoint]())).toEqual({ told: 2, gone: [device(2).endpoint] });
    expect(await tellAll([], async () => "ok")).toEqual({ told: 0, gone: [] });
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });

  it("goes by the road of every notification", async () => {
    // A subscription as a browser gives it, and the server's keys as `yarn vapid-keys` makes them.
    const ua = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const sub = { endpoint: "https://push.example/x", keys: { p256dh: b64u(new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey))), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) } };
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const keys = { publicKey: b64u(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))), privateKey: (await crypto.subtle.exportKey("jwk", pair.privateKey)).d!, subject: "https://example.org/" };
    const posted: { url: string; headers: Record<string, string> }[] = [];
    let status = 201;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      posted.push({ url, headers: init.headers as Record<string, string> });
      return new Response(null, { status });
    });
    const site = { commit: "829911b", changes: 1, newest: "A change" };
    expect(await tellAll([sub], (to) => sendPush(keys, to, newsOf(site, TEST)))).toEqual({ told: 1, gone: [] });
    // A newer one takes the place of one that a device has not had yet.
    expect(posted[0]).toMatchObject({ url: sub.endpoint, headers: { Topic: "mordaunted-test-version", Urgency: "high" } });
    // The one a device gets as it asks: what stood in the way is for that device to read.
    expect(await sendNow(keys, sub, welcome(TEST))).toBeNull();
    status = 410;
    expect(await sendNow(keys, sub, welcome(TEST))).toMatchObject({ status: 410, error: expect.stringContaining("off and on again") });
    expect(await tellAll([sub], (to) => sendPush(keys, to, newsOf(site, TEST)))).toEqual({ told: 0, gone: [sub.endpoint] });
  });
});
