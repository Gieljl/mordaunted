// @vitest-environment jsdom
import { setStatusShown, statusShown, watchStatusShown } from "./onlineStatus";

describe("the online status setting", () => {
  it("is on by default, is kept on the device and tells an open battle", () => {
    expect(statusShown()).toBe(true);
    let told = 0;
    const stop = watchStatusShown(() => told++);
    setStatusShown(false);
    expect(statusShown()).toBe(false);
    expect(localStorage.getItem("mordaunted:online-status")).toBe("off");
    stop();
    setStatusShown(true);
    expect(told).toBe(1);
  });
});
