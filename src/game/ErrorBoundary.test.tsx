// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { ASIDE_KEY, ErrorBoundary } from "./ErrorBoundary";

function Broken(): React.ReactElement {
  throw new Error("No unit riflesC in this battle");
}

describe("the safety net under the game", () => {
  let host: HTMLDivElement;
  // jsdom reports an error React caught as an uncaught one too: keep the test output quiet.
  const quiet = (e: ErrorEvent) => e.preventDefault();
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement("div");
    document.body.appendChild(host);
    localStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
    window.addEventListener("error", quiet);
  });
  afterEach(() => {
    host.remove();
    window.removeEventListener("error", quiet);
    vi.restoreAllMocks();
  });

  it("shows what went wrong and a way back, not an empty screen", () => {
    const root = createRoot(host);
    act(() => root.render(<ErrorBoundary onMenu={() => {}}><Broken /></ErrorBoundary>));
    expect(host.textContent).toContain("Something went wrong");
    expect(host.textContent).toContain("No unit riflesC in this battle");
    expect([...host.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Back to your battles", "Put the battle aside"]);
    act(() => root.unmount());
  });

  it("draws the game as it is when nothing goes wrong", () => {
    const root = createRoot(host);
    act(() => root.render(<ErrorBoundary><p>The battle</p></ErrorBoundary>));
    expect(host.textContent).toBe("The battle");
    act(() => root.unmount());
  });

  it("puts the battle aside, kept, not thrown away", () => {
    localStorage.setItem("mordaunted:v1", '{"mode":"ai"}');
    let menu = 0;
    const root = createRoot(host);
    act(() => root.render(<ErrorBoundary onMenu={() => menu++}><Broken /></ErrorBoundary>));
    const aside = [...host.querySelectorAll("button")].find((b) => b.textContent === "Put the battle aside")!;
    act(() => aside.click());
    expect(localStorage.getItem("mordaunted:v1")).toBeNull();
    expect(localStorage.getItem(ASIDE_KEY)).toBe('{"mode":"ai"}');
    expect(menu).toBe(1);
    act(() => root.unmount());
  });
});
