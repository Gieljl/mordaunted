import { sightAbove } from "./keyboard";

describe("the strip above the on-screen keyboard", () => {
  it("is what the keyboard leaves of the page", () => {
    expect(sightAbove(628, { height: 293, offsetTop: 0, scale: 1 })).toEqual({ top: 0, height: 293 });
    expect(sightAbove(628, { height: 293, offsetTop: 80, scale: 1 })).toEqual({ top: 80, height: 293 });
  });

  it("is nothing without a keyboard: a full page, a browser bar, or a page zoomed in", () => {
    expect(sightAbove(628, { height: 628, offsetTop: 0, scale: 1 })).toBeNull();
    expect(sightAbove(712, { height: 628, offsetTop: 0, scale: 1 })).toBeNull();
    expect(sightAbove(628, { height: 314, offsetTop: 100, scale: 2 })).toBeNull();
  });
});
