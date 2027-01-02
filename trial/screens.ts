// The screens a computer shows the trial version in (Phones.tsx), and what the page in one of them is told (main.tsx).

/**
 * The screen of an iPhone in points, as a web app on the Home Screen has it. `top` is what the camera takes: the status
 * bar above the page when the phone is held upright, and the edge at both ends of the screen when it lies on its side.
 */
export const PHONES = [
  { id: "13-mini", name: "iPhone 13 mini", width: 375, height: 812, top: 50, camera: "notch" },
  { id: "17", name: "iPhone 17", width: 402, height: 874, top: 62, camera: "island" },
] as const;
export type Phone = (typeof PHONES)[number];

/** The room at the foot of the screen for the line that goes home: upright, and on its side. */
export const HOME = { upright: 34, turned: 21 } as const;

/** The edges of the screen that the page keeps clear, as an iPhone tells them (safe-area-inset-*). */
export function edgesOf(phone: Phone, turned: boolean) {
  return turned ? { top: 0, right: phone.top, bottom: HOME.turned, left: phone.top } : { top: 0, right: 0, bottom: HOME.upright, left: 0 };
}

/** What the page in a frame tells the page around it: the colours an iPhone takes from it, for its status bar and its home line. */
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
