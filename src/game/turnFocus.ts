// The focus of the keyboard during a turn. Every order makes the button that was just pressed disappear: the card
// opens, its actions make way for the hexes, and once the order is given the card is gone. For a player with a
// keyboard the focus goes along: into the open card, on to its next choice, and back to the hand.

import * as React from "react";
import { focusGone, focusLost, focusOn, homeGone, isCovered, lastPressed, usesKeys } from "./dialogFocus";

/** Parked: the focus is nowhere, or still on the hand. Only then does it move by itself. */
const parked = () => focusLost() || !!document.activeElement!.closest("[data-home]");

/** To the hand: the card with this id if it is still there, else the first card that can be chosen. */
function goHome(id: number | null) {
  const hand = document.querySelector<HTMLElement>("[data-home]");
  if (!hand || isCovered(hand)) return;
  const card = hand.querySelector<HTMLElement>(`[data-id="${id}"][aria-pressed]`) ?? hand.querySelector<HTMLElement>("[data-id][aria-pressed]");
  if (!focusOn(card)) focusOn(hand);
}

/** The first thing to choose in an open card or panel. `option`: the action chosen before, to go back to. */
const firstChoice = (box: HTMLElement, option: string | undefined) =>
  box.querySelector<HTMLElement>('[data-pick][aria-pressed="true"]') ??
  box.querySelector<HTMLElement>("[data-pick]") ??
  box.querySelector<HTMLElement>('[data-tut="confirm"]:not(:disabled)') ??
  box.querySelector<HTMLElement>(`[data-opt="${option}"]`) ??
  box.querySelector<HTMLElement>(".md-opt:not(.md-opt-off)") ??
  box.querySelector<HTMLElement>(".md-opt") ??
  box.querySelector<HTMLElement>("button:not(:disabled)");

/** Moves the focus along with what is in `box`. `open`: the card (or panel) that is open in it now, null for none. */
export function useTurnFocus(box: React.RefObject<HTMLElement | null>, open: number | null) {
  const was = React.useRef<number | null>(null);
  const option = React.useRef<string | undefined>(undefined);
  // After every change: the buttons in the box come and go with each choice.
  React.useLayoutEffect(() => {
    const before = was.current;
    was.current = open;
    const el = box.current;
    if (!el || !usesKeys() || isCovered(el)) return;
    if (open === null) {
      // The order is given a moment after its card closes: only then the card leaves the hand.
      if (before !== null ? focusLost() || el.contains(document.activeElement) : homeGone()) goHome(before);
      return;
    }
    if (open !== before) option.current = undefined;
    option.current = lastPressed()?.dataset.opt ?? option.current;
    if (open !== before ? parked() : focusGone()) focusOn(firstChoice(el, option.current));
  });
}

/** The end of a battle takes the place of the hand, and its focus: a screen reader then reads who won. */
export function useEndFocus(box: React.RefObject<HTMLElement | null>) {
  React.useLayoutEffect(() => {
    if (box.current && parked() && !isCovered(box.current)) focusOn(box.current);
    return () => {
      // Closed with a key: back to the hand.
      if (usesKeys() && focusLost()) goHome(null);
    };
  }, [box]);
}

/**
 * A step of the tutorial has one thing to do, and the focus goes to it: Next, or what the guide points at. `box`: the
 * guide; `target`: what it points at, as a CSS selector. (A hex on the map cannot have it: its button in the open card does.)
 */
export function useGuideFocus(box: React.RefObject<HTMLElement | null>, step: number, target: string | null) {
  const seen = React.useRef("");
  // After every change, until it is there: the guide looks for its place first, and a card slides in.
  React.useLayoutEffect(() => {
    const now = `${step} ${target}`;
    if (seen.current === now || !box.current || isCovered(box.current)) return;
    const next = box.current.querySelector<HTMLElement>(".md-tutor-next.md-primary");
    const there = next ? [next] : target ? [...document.querySelectorAll<HTMLElement>(target)] : [];
    if (!usesKeys() || there.some(focusOn)) seen.current = now;
  });
  // The tutorial is done: on with the battle.
  React.useLayoutEffect(
    () => () => {
      if (usesKeys() && box.current?.contains(document.activeElement)) goHome(null);
    },
    [box],
  );
}
