// @vitest-environment node
import { TEST_TTL, b64u, encryptPayload, sendTest, testMessage, unb64u, vapidJwt } from "./webpush";

const enc = new TextEncoder();

async function hmac(key: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}
const cat = (...p: Uint8Array[]) => {
  const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of p) (o.set(x, i), (i += x.length));
  return o;
};

/** The browser's side: its key pair and auth secret, the subscription it gives the server, and how it reads a message. */
async function browser() {
  const ua = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const sub = { endpoint: "https://push.example/x", keys: { p256dh: b64u(uaPublic), auth: b64u(auth) } };
  const read = async (body: Uint8Array) => {
    const salt = body.slice(0, 16);
    expect(new DataView(body.buffer, body.byteOffset).getUint32(16)).toBe(4096);
    const idlen = body[20];
    const asPublic = body.slice(21, 21 + idlen);
    const cipher = body.slice(21 + idlen);
    const asKey = await crypto.subtle.importKey("raw", asPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
    const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256));
    const prkKey = await hmac(auth, ecdh);
    const ikm = await hmac(prkKey, cat(enc.encode("WebPush: info\0"), uaPublic, asPublic, new Uint8Array([1])));
    const prk = await hmac(salt, ikm);
    const cek = (await hmac(prk, cat(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
    const nonce = (await hmac(prk, cat(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
    const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, cipher));
    expect(plain[plain.length - 1]).toBe(2);
    return new TextDecoder().decode(plain.slice(0, -1));
  };
  return { sub, read };
}

/** The server's keys, as `yarn vapid-keys` makes them. */
async function serverKeys() {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = b64u(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
  const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { publicKey, privateKey: d!, subject: "https://example.org/" };
}

describe("web push", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("encrypts so that the browser (and only it) can decrypt (RFC 8291)", async () => {
    const { sub, read } = await browser();
    const body = await encryptPayload(sub, enc.encode('{"title":"Your turn"}'));
    // Decrypt as a browser would.
    expect(await read(body)).toBe('{"title":"Your turn"}');
  });

  it("sends a test notification by the road of a real one, about no battle and only for now", async () => {
    const { sub, read } = await browser();
    const posted: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      posted.push({ url, init });
      return new Response(null, { status: 201 });
    });
    expect(await sendTest(await serverKeys(), sub, "https://play.example/play/")).toBeNull();
    expect(posted).toHaveLength(1);
    expect(posted[0].url).toBe(sub.endpoint);
    const headers = posted[0].init.headers as Record<string, string>;
    expect(headers.TTL).toBe(String(TEST_TTL));
    expect(headers.Topic).toBe("mordaunted-test");
    expect(headers.Authorization).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
    const msg = JSON.parse(await read(posted[0].init.body as Uint8Array));
    expect(msg).toEqual(testMessage("https://play.example/play/"));
    // The number on the app icon counts battles that wait: a test is none (countOn in public/sw.js).
    expect(msg).not.toHaveProperty("game");
    expect(msg.url).toBe("https://play.example/play/");
  });

  it("says why a test notification did not go out", async () => {
    const { sub } = await browser();
    const keys = await serverKeys();
    const answers = (status: number) => vi.stubGlobal("fetch", async () => new Response(null, { status }));
    answers(410);
    expect(await sendTest(keys, sub, "/")).toMatchObject({ status: 410, error: expect.stringContaining("off and on again") });
    answers(404);
    expect((await sendTest(keys, sub, "/"))?.status).toBe(410);
    answers(403);
    expect(await sendTest(keys, sub, "/")).toMatchObject({ status: 502, error: expect.stringContaining("could not be sent") });
    // A push service that cannot be reached, and keys that are no keys: an answer, not an error of the server.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("no network")));
    expect((await sendTest(keys, sub, "/"))?.status).toBe(502);
    answers(201);
    expect((await sendTest(keys, { endpoint: sub.endpoint, keys: { p256dh: "not-a-key", auth: "x" } }, "/"))?.status).toBe(502);
    expect(log).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });

  it("signs a VAPID token the public key verifies", async () => {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const publicKey = b64u(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
    const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const jwt = await vapidJwt({ publicKey, privateKey: d!, subject: "https://example.org/" }, "https://fcm.googleapis.com/fcm/send/abc", 1_700_000_000_000);
    const [h, c, s] = jwt.split(".");
    expect(JSON.parse(new TextDecoder().decode(unb64u(c)))).toEqual({ aud: "https://fcm.googleapis.com", exp: 1_700_000_000 + 12 * 3600, sub: "https://example.org/" });
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, unb64u(s), enc.encode(`${h}.${c}`));
    expect(ok).toBe(true);
  });
});
