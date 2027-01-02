// The screens a computer shows the trial version in (Phones.tsx), and what the page in one of them is told (main.tsx).

/**
 * The screen of a phone in CSS pixels, as a web app on its home screen has it.
 * - An iPhone: `top` is what the camera takes: the status bar above the page when the phone is held upright, and the
 *   edge at both ends of the screen when it lies on its side. The page runs on to the foot of the screen, and keeps
 *   clear of the line that goes home itself (HOME).
 * - An Android phone: the page lies between the status bar (`top`: higher than Android's own, for the camera in it)
 *   and the bar with the line for gestures (BARS), and keeps no edge clear itself. On its side the camera is in a dark
 *   strip at the left end of the screen. These heights differ a little from one phone and one Android to the next:
 *   they are about right, the width and the height of the screen are the phone's own.
 */
export const PHONES = [
  { id: "13-mini", name: "iPhone 13 mini", make: "iphone", width: 375, height: 812, top: 50, camera: "notch" },
  { id: "17", name: "iPhone 17", make: "iphone", width: 402, height: 874, top: 62, camera: "island" },
  { id: "s25", name: "Galaxy S25", make: "android", width: 360, height: 780, top: 30, camera: "hole" },
  { id: "pixel-9", name: "Pixel 9", make: "android", width: 412, height: 923, top: 40, camera: "hole" },
] as const;
export type Phone = (typeof PHONES)[number];

/** The room at the foot of an iPhone's screen for the line that goes home: upright, and on its side. */
export const HOME = { upright: 34, turned: 21 } as const;

/** Android's own bars: the status bar of a phone on its side, where the camera is not in it, and the bar with the line for gestures. */
export const BARS = { status: 24, gestures: 24 } as const;

/** How large the screen of a phone is, upright or on its side, and where the page lies on it. */
export function pageOn(phone: Phone, turned: boolean) {
  const [width, height] = turned ? [phone.height, phone.width] : [phone.width, phone.height];
  if (phone.make === "iphone") {
    const top = turned ? 0 : phone.top;
    return { width, height, page: { left: 0, top, width, height: height - top } };
  }
  const [left, top] = turned ? [phone.top, BARS.status] : [0, phone.top];
  return { width, height, page: { left, top, width: width - left, height: height - top - BARS.gestures } };
}

/** The edges of the screen that the page keeps clear, as the phone tells them (safe-area-inset-*): an iPhone does, an Android phone has none. */
export function edgesOf(phone: Phone, turned: boolean) {
  if (phone.make === "android") return { top: 0, right: 0, bottom: 0, left: 0 };
  return turned ? { top: 0, right: phone.top, bottom: HOME.turned, left: phone.top } : { top: 0, right: 0, bottom: HOME.upright, left: 0 };
}

/**
 * The screens that `asked` names, in the order they stand in; none for the computer's own, null when it names none.
 * `both` is the two iPhones, `androids` the two Android phones, `all` all four; else their ids with commas between.
 */
export function screensOf(asked: string | null): string[] | null {
  if (!asked) return null;
  if (asked === "computer") return [];
  const ids = PHONES.filter((p) => asked === "all" || (asked === "both" && p.make === "iphone") || (asked === "androids" && p.make === "android") || asked.split(",").includes(p.id)).map((p) => p.id);
  return ids.length ? ids : null;
}

/** What the page in a frame tells the page around it: the colours a phone takes from it, for its status bar and its home line. */
export interface Colours {
  trial: "colours";
  bar: string;
  ink: string;
}

// A frame's name says which screen it is and what it opens with. The address cannot: an artifact passes none on, and
// a page does not open inside itself.
export const frameName = (id: string, query: string) => `trial-${id}?${query}`;

/** The screen this page is in and what it opens with, or null for a page of its own. */
export function frameOf(name: string): { id: string; query: string } | null {
  const found = /^trial-([\w-]+)\?(.*)$/.exec(name);
  return found && { id: found[1], query: found[2] };
}
