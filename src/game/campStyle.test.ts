// @vitest-environment jsdom
import { campStyle, setCampStyle } from "./campStyle";

describe("camp mark style", () => {
  it("is light unless the player picked another, and keeps the choice", () => {
    expect(campStyle()).toBe("light");
    setCampStyle("letter");
    expect(campStyle()).toBe("letter");
    expect(localStorage.getItem("mordaunted:camps")).toBe("letter");
    setCampStyle("light");
  });
});
