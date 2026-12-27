// The focus of the keyboard in what lies over the rest, a popup or a sheet over the map: it goes in when that opens,
// Tab stays inside, and it goes back to the button that opened it. (The notice of a new version lies over nothing: the
// game goes on beside it.)

import * as React from "react";

interface Layer {
  el: HTMLElement;
  /** Where the focus goes when it closes: the first of these that is still there. */
  back: HTMLElement[];
}
/** What lies over the rest, the newest last. */
const layers: Layer[] = [];

const TAB_STOPS = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

let byKeys = false;
/** Whether an open card or panel lies over all of it. */
function underPanel(el: HTMLElement): boolean {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  // Its middle and just inside its corners.
  return [[(left + right) / 2, (top + bottom) / 2], [left + 4, top + 4], [right - 4, top + 4], [left + 4, bottom - 4], [right - 4, bottom - 4]].every(([x, y]) => {
    const panel = document.elementFromPoint?.(x, y)?.closest(".md-risen, .md-slide");
    return !!panel && !panel.contains(el);
  });
}

/** What had the focus last, and whether that was in the hand (once it is gone, that cannot be asked any more). */
let focused: Element | null = null;
let focusedHome = false;
/** The button pressed last. Safari does not focus a button that is clicked or tapped, so the focus does not tell. */
let pressed: HTMLElement | null = null;

/** The player works the game with the keyboard, or with a screen reader that clicks for them; not with a mouse or a finger. */
export const usesKeys = () => byKeys;
export const lastPressed = () => pressed;

const inSight = (el: HTMLElement) => el.isConnected && !el.closest('[aria-hidden="true"]') && (el.checkVisibility?.({ visibilityProperty: true }) ?? true);
const canFocus = (el: HTMLElement) => inSight(el) && !el.matches(":disabled");
const stops = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>(TAB_STOPS)].filter((e) => e.tabIndex >= 0 && canFocus(e));

/** Whether something lies over the place `el` is in: the focus should not go there. */
export const isCovered = (el: Element) => layers.length > 0 && !layers[layers.length - 1].el.contains(el);

/** Nothing has the focus: what had it is gone. */
export const focusLost = () => !document.activeElement || document.activeElement === document.body;

/**
 * What had the focus is gone, or cannot have it any more. Not on the way from one button to the next: then nothing has
 * it for a moment either, and the game may draw itself just then.
 */
export const focusGone = () => focusLost() && !(focused && canFocus(focused as HTMLElement));

/** The card in the hand that had the focus is gone: played, or its place taken by another. */
export const homeGone = () => focusedHome && focusGone();

/** Focus without moving the page; false when it cannot have it. */
export function focusOn(el: HTMLElement | null | undefined): boolean {
  if (!el || !canFocus(el)) return false;
  el.focus({ preventScroll: true });
  return document.activeElement === el;
}

if (typeof window !== "undefined") {
  window.addEventListener(
    "focusin",
    (e) => {
      focused = e.target as Element;
      focusedHome = !!focused.closest("[data-home]");
    },
    true,
  );
  window.addEventListener("pointerdown", () => (byKeys = false), true);
  window.addEventListener(
    "click",
    (e) => {
      // A click of the keyboard or a screen reader has no count.
      if (e.isTrusted && e.detail === 0) byKeys = true;
      pressed = (e.target as Element | null)?.closest?.<HTMLElement>(TAB_STOPS) ?? null;
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (e) => {
      byKeys = true;
      const top = layers[layers.length - 1];
      if (e.key !== "Tab" || !top || e.ctrlKey || e.metaKey || e.altKey) return;
      const all = stops(top.el);
      const at = document.activeElement as HTMLElement;
      const i = all.indexOf(at);
      // From the last one on to the first, and back; from anywhere else (behind it, or nowhere) to one in it.
      const to = !top.el.contains(at) ? all[e.shiftKey ? all.length - 1 : 0] : e.shiftKey ? (i <= 0 ? all[all.length - 1] : undefined) : i === all.length - 1 ? all[0] : undefined;
      if (!to && all.length) return;
      e.preventDefault();
      (to ?? top.el).focus();
    },
    true,
  );
  // On a phone an open card lies over the piles and the zoom: Tab passes over what is wholly under it.
  let way = 0;
  window.addEventListener("keydown", (e) => (way = e.key === "Tab" && !layers.length ? (e.shiftKey ? -1 : 1) : 0), true);
  window.addEventListener("focusin", (e) => {
    const all = way ? stops(document.body) : [];
    let i = all.indexOf(e.target as HTMLElement);
    if (i < 0 || !underPanel(all[i])) return;
    do i = (i + way + all.length) % all.length;
    while (all[i] !== e.target && underPanel(all[i]));
    all[i].focus();
  });
}

/** The button that opens a popup now; for one in another popup also what opened that, as it may close with it. */
function openers(): HTMLElement[] {
  const at = focusLost() ? pressed : (document.activeElement as HTMLElement);
  if (!at) return [];
  const inside = [...layers].reverse().find((l) => l.el.contains(at));
  return [at, ...(inside?.back ?? [])];
}

/** From what closes to the button that opened it, or else to the hand. */
function goBack({ el, back }: Layer) {
  // Not when the player has gone on elsewhere, with a tap on the map beside a sheet.
  if (!focusLost() && !el.contains(document.activeElement)) return;
  const to = back.find((b) => !el.contains(b) && canFocus(b)) ?? document.querySelector<HTMLElement>("[data-home]");
  if (to && !isCovered(to)) focusOn(to);
}

/**
 * Focus for what lies over the rest while it is `open`. `box` is its outer element, with tabIndex -1: the focus goes to
 * that and not to its first button, so that a screen reader begins with its name and no button looks chosen.
 */
export function useDialogFocus(box: React.RefObject<HTMLElement | null>, open = true) {
  // Asked before it is drawn: in the same step a popup it takes the place of is still there.
  const back = React.useRef<HTMLElement[]>([]);
  const was = React.useRef(false);
  const closed = React.useRef<Layer | null>(null);
  if (open && !was.current) back.current = openers();
  was.current = open;
  React.useLayoutEffect(() => {
    const el = box.current;
    // An example on the style sheet (inert) takes no focus.
    if (!open || !el || el.closest("[inert]")) return;
    const layer: Layer = { el, back: back.current };
    layers.push(layer);
    // Unless a field in it has asked for the focus (autoFocus).
    if (!el.contains(document.activeElement)) {
      // Forces comes back when the details of a card in it close: on to that card again.
      const again = layer.back.find((b) => el.contains(b) && canFocus(b));
      if (!again || !focusOn(again)) el.focus({ preventScroll: true });
    }
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      goBack(layer);
      closed.current = layer;
    };
  }, [open, box]);
  React.useLayoutEffect(() => {
    // A sheet slides out while it is still there: then React has just given the focus back to what had it in the sheet.
    if (!open && closed.current) goBack(closed.current);
    closed.current = null;
  }, [open]);
}
