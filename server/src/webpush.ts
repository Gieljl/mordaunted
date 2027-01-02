// Web Push with nothing but WebCrypto, so it runs in a Cloudflare Worker:
// VAPID (RFC 8292) to identify the server and aes128gcm message encryption
// (RFC 8188 / RFC 8291) so only the subscribed browser can read the message.

import type { PushSub } from "./match";

export interface Vapid {
  /** Uncompressed P-256 public key (65 bytes), base64url. Also given to browsers as applicationServerKey. */
  publicKey: string;
  /** P-256 private key `d` (32 bytes), base64url. */
  privateKey: string;
  /** Contact for push services: a mailto: or https: URL. */
  subject: string;
}

const enc = new TextEncoder();

export function b64u(bytes: Uint8Array | ArrayBuffer): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function unb64u(s: string): Uint8Array {
  const t = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const raw = atob(t);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data as BufferSource));
}

/** The signed JWT that tells the push service who sends the message. */
export async function vapidJwt(vapid: Vapid, endpoint: string, now = Date.now()): Promise<string> {
  const pub = unb64u(vapid.publicKey);
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", d: vapid.privateKey, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const header = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(
    enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: vapid.subject })),
  );
  const unsigned = `${header}.${claims}`;
  // WebCrypto signs ECDSA as r || s, which is exactly the JWS ES256 format.
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned));
  return `${unsigned}.${b64u(sig)}`;
}

/** Encrypt a payload for one subscription (aes128gcm, a single record). */
export async function encryptPayload(sub: PushSub, payload: Uint8Array, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array> {
  const uaPublic = unb64u(sub.keys.p256dh);
  const authSecret = unb64u(sub.keys.auth);
  const local = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPublic = new Uint8Array((await crypto.subtle.exportKey("raw", local.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey("raw", uaPublic as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey } as never, local.privateKey, 256));

  // RFC 8291 §3.4: mix the auth secret and both public keys into the key material.
  const prkKey = await hmac(authSecret, ecdh);
  const ikm = await hmac(prkKey, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic, new Uint8Array([1])));
  // RFC 8188 §2.2: content encryption key and nonce.
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);

  const key = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]);
  // 0x02 marks the last (and only) record.
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, key, concat(payload, new Uint8Array([2])) as BufferSource));

  const header = new Uint8Array(16 + 4 + 1);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return concat(header, asPublic, cipher);
}

export interface PushMessage {
  title: string;
  body: string;
  /** Page to open when the notification is tapped. */
  url: string;
  /** Notifications with the same tag replace each other. */
  tag: string;
  /** The battle it is about: the app icon's badge counts the battles waiting for the player. */
  game?: string;
  /** After this news it is the player's move in that battle (or not). */
  turn?: boolean;
  /** A chat line from the opponent. */
  chat?: boolean;
}

/** How many test notifications one sender may ask for in an hour. */
export const TESTS_PER_HOUR = 12;

/** How long a test notification waits for a device that is out of reach (seconds): it is about now. */
export const TEST_TTL = 60;

/**
 * The notification a player asks for in Settings, to see that they arrive on this device. It is about no battle, so
 * the number on the app icon stays as it is.
 */
export const testMessage = (playUrl: string): PushMessage => ({
  title: "Mordaunted",
  body: "This is a test: notifications reach this device.",
  url: playUrl,
  tag: "mordaunted-test",
});

/**
 * Send one notification. Returns "gone" when the subscription no longer
 * exists (the browser unsubscribed), so the caller can forget it.
 */
export async function sendPush(vapid: Vapid, sub: PushSub, msg: PushMessage, ttl = 24 * 3600): Promise<"ok" | "gone" | "failed"> {
  const body = await encryptPayload(sub, enc.encode(JSON.stringify(msg)));
  const jwt = await vapidJwt(vapid, sub.endpoint);
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(ttl),
      Urgency: "high",
      // A newer message about the same battle replaces one not yet delivered.
      Topic: msg.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32),
    },
    body: body as BodyInit,
  });
  if (res.status === 404 || res.status === 410) return "gone";
  return res.ok ? "ok" : "failed";
}

/** The push service no longer knows the device: only a new subscription helps. */
export const TEST_GONE = { error: "Notifications have lapsed on this device: turn them off and on again.", status: 410 };
/** The push service did not take it, or could not be reached. */
export const TEST_FAILED = { error: "The notification could not be sent: try again later, or turn notifications off and on again.", status: 502 };

/**
 * Send one notification to one device, now. Null when its push service took it; otherwise what the app tells the
 * player, with the status of the answer.
 */
export async function sendNow(vapid: Vapid, sub: PushSub, msg: PushMessage): Promise<{ error: string; status: number } | null> {
  let sent: Awaited<ReturnType<typeof sendPush>>;
  try {
    sent = await sendPush(vapid, sub, msg, TEST_TTL);
  } catch (e) {
    // Keys that are no keys, or a push service that does not answer: no error of the server's own.
    console.error("test push failed", e);
    sent = "failed";
  }
  return sent === "gone" ? TEST_GONE : sent === "failed" ? TEST_FAILED : null;
}

/** Send the test notification to one device: null, or what stood in the way. */
export const sendTest = (vapid: Vapid, sub: PushSub, playUrl: string) => sendNow(vapid, sub, testMessage(playUrl));
