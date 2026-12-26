// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NewVersion } from "./NewVersion";
import { useTutorialLock } from "./useTutorialLock";
import { ASK_AGAIN, LOOK_AGAIN, LOOK_EVERY, newerVersion, restartUrl, resumeAt } from "./versionCheck";

const page = (hash: string) => `<!DOCTYPE html><html><head><script type="module" crossorigin src="/mordaunted/assets/play-${hash}.js"></script>
<link rel="stylesheet" crossorigin href="/mordaunted/assets/play-${hash}.css"><link rel="icon" href="/mordaunted/favicon.svg?v=${hash}"></head><body></body></html>`;

let online: () => Response;
let root: HTMLDivElement;
let app: Root;
const restart = vi.fn();
const popup = () => root.querySelector("[role=alertdialog]");
const press = (text: string) => act(async () => [...root.querySelectorAll("button")].find((b) => b.textContent === text)!.click());
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const comeBack = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  restart.mockClear();
  online = () => new Response(page("old"));
  vi.stubGlobal("fetch", vi.fn(async () => online()));
  document.head.innerHTML = new DOMParser().parseFromString(page("old"), "text/html").head.innerHTML.replace("module", "text/plain");
  root = document.body.appendChild(document.createElement("div"));
  app = createRoot(root);
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
  document.head.innerHTML = "";
  resumeAt(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const open = () => act(async () => app.render(<NewVersion restart={restart} />));

describe("looking for a newer version", () => {
  it("finds one when the site's page names code this page does not have", async () => {
    expect(await newerVersion()).toBeNull();
    online = () => new Response(page("new"));
    expect(await newerVersion()).toContain("play-new.js");
  });

  it("is not misled by files loaded along the way, an error, another page or no connection", async () => {
    document.head.insertAdjacentHTML("beforeend", '<link rel="stylesheet" href="/mordaunted/assets/table-x.css">');
    expect(await newerVersion()).toBeNull();
    online = () => new Response(page("new"), { status: 503 });
    expect(await newerVersion()).toBeNull();
    online = () => new Response("<p>Log in to this wifi</p>");
    expect(await newerVersion()).toBeNull();
    online = () => {
      throw new TypeError("offline");
    };
    expect(await newerVersion()).toBeNull();
  });
});

describe("the popup for a new version", () => {
  it("shows when the player comes back to an app left open, and restarts it", async () => {
    await open();
    expect(popup()).toBeNull();
    online = () => new Response(page("new"));
    await pass(LOOK_AGAIN);
    await comeBack();
    expect(popup()).not.toBeNull();
    await press("Restart now");
    expect(restart).toHaveBeenCalledOnce();
  });

  it("shows by itself while the app stays on screen", async () => {
    await open();
    online = () => new Response(page("new"));
    await pass(LOOK_EVERY);
    expect(popup()).not.toBeNull();
  });

  it("stays away for a while after Later, but not for a yet newer version", async () => {
    online = () => new Response(page("new"));
    await open();
    await press("Later");
    await pass(LOOK_EVERY * 2);
    expect(popup()).toBeNull();
    online = () => new Response(page("newer"));
    await pass(LOOK_EVERY);
    expect(popup()).not.toBeNull();
    await press("Later");
    await pass(ASK_AGAIN + LOOK_EVERY);
    expect(popup()).not.toBeNull();
  });
});

describe("during the tutorial, which only lets taps through on its own parts", () => {
  it("still restarts the app", async () => {
    const Locked = () => (useTutorialLock(true, { current: null }, () => {}), (<NewVersion restart={restart} />));
    online = () => new Response(page("new"));
    await act(async () => app.render(<Locked />));
    await press("Restart now");
    expect(restart).toHaveBeenCalledOnce();
  });
});

describe("the restart", () => {
  it("comes back to the battle on screen", () => {
    expect(new URLSearchParams(restartUrl().split("?")[1]).get("fresh")).toBeTruthy();
    resumeAt({ key: "game", value: "abc" });
    expect(restartUrl()).toContain("game=abc");
    resumeAt({ key: "continue", value: "1" });
    expect(restartUrl()).toContain("continue=1");
  });
});
