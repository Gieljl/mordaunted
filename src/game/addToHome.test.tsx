// @vitest-environment jsdom
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { AddToHome } from "./AddToHome";

let root: HTMLDivElement;
let app: Root;
const button = (text: RegExp) => [...root.querySelectorAll("button")].find((b) => text.test(b.textContent ?? ""));
const current = () => root.querySelector("[aria-current=step] .ah-num")?.textContent;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<AddToHome />));
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
  vi.useRealTimers();
});

describe("the Add to Home Screen guide", () => {
  it("plays its steps and stops on the one that is tapped", async () => {
    expect(current()).toBe("1");
    await act(async () => vi.advanceTimersByTime(3300));
    expect(current()).toBe("2");
    await act(async () => button(/^4/)!.click());
    await act(async () => vi.advanceTimersByTime(20000));
    expect(current()).toBe("4");
    expect(button(/^Play$/)).toBeDefined();
  });

  it("has the steps of each phone", async () => {
    expect(root.textContent).toContain("Open as Web App");
    await act(async () => button(/^Android$/)!.click());
    expect(root.textContent).not.toContain("Open as Web App");
    expect(root.textContent).toContain("Install and create shortcut");
  });

  it("offers to install at once where the browser allows it, and asks only once", async () => {
    expect(button(/Install Mordaunted now/)).toBeUndefined();
    const prompt = vi.fn(async () => undefined);
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt });
    await act(async () => void window.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
    await act(async () => button(/Install Mordaunted now/)!.click());
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(button(/Install Mordaunted now/)).toBeUndefined();
  });
});
