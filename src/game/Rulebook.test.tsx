// @vitest-environment jsdom
// The rulebook: every chapter in the contents is there, and a battlefield
// draws its map and starting cards once it is opened.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { SCENARIOS } from "./engine/data";
import { Rules } from "./Rulebook";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("has a chapter for every button in its contents", () => {
  act(() => root.render(<Rules />));
  const went: string[] = [];
  Element.prototype.scrollIntoView = function () {
    went.push(this.id);
  };
  const buttons = [...host.querySelectorAll<HTMLButtonElement>(".md-toc button")];
  buttons.forEach((b) => b.click());
  expect(new Set(went).size).toBe(buttons.length);
});

it("opens every battlefield with its map and both sides' cards", () => {
  act(() => root.render(<Rules control="stalingrad" battle={{ sc: SCENARIOS[0], round: 2 }} />));
  const fields = [...host.querySelectorAll<HTMLDetailsElement>(".md-battlefield")];
  expect(fields).toHaveLength(SCENARIOS.length);
  for (const field of fields) {
    expect(field.querySelector(".md-rules-map")).toBeNull();
    act(() => {
      field.open = true;
      field.dispatchEvent(new Event("toggle"));
    });
    expect(field.querySelector(".md-rules-map svg")).not.toBeNull();
    expect(field.querySelectorAll(".md-muster")).toHaveLength(2);
  }
  expect(host.querySelector(".md-control-on")?.textContent).toContain("Stalingrad");
});
