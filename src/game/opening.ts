// What the game opens with: the start screen, the battle in progress or the tutorial, by the link it was opened with.

import { linkFromUrl, onlineAvailable, sharedToApp } from "./online";
import { Saved, loadSaved } from "./saved";
import { TUTORIAL, TUTORIAL_VERSION, newTutorialGame } from "./tutorial";

/** Set once the player has gone through the whole tutorial on this device. */
export const TUTORIAL_DONE_KEY = "mordaunted:tutorial-done";
export const loadTutorialDone = () => {
  try {
    return localStorage.getItem(TUTORIAL_DONE_KEY) === "1";
  } catch {
    return false;
  }
};

/** Opened as …/play/?tutorial, the homepage's tutorial link: go straight into the tutorial. */
export const OPENED_FOR_TUTORIAL = typeof location !== "undefined" && new URLSearchParams(location.search).has("tutorial");
/** Opened as …/play/?continue, the homepage's "Continue your battle": straight into the battle in progress. */
export const OPENED_TO_CONTINUE = typeof location !== "undefined" && new URLSearchParams(location.search).has("continue");
/** Opened as …/play/?tab=skirmish or ?tab=online, the homepage's start cards: the camp on that tab. */
export const OPENED_ON_TAB = ((): "skirmish" | "online" | null => {
  const tab = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("tab");
  return tab === "skirmish" || tab === "online" ? tab : null;
})();
/** Opened as …/play/?find, the homepage's Find players: the camp on Online, with that open. */
export const OPENED_TO_FIND = typeof location !== "undefined" && onlineAvailable && new URLSearchParams(location.search).has("find");
/** Text shared to the app (Android's share sheet) that holds no invite: say so on the online tab. */
export const SHARED_NO_LINK = typeof location !== "undefined" && onlineAvailable && sharedToApp() && !linkFromUrl();

/** A fresh tutorial battle. */
export function newTutorialSave(): Saved {
  const start = newTutorialGame();
  return { mode: "ai", start, actions: [], game: start, tutorial: { step: 0, mark: 0, v: TUTORIAL_VERSION }, startedAt: Date.now(), times: [], ai: "classic" };
}

/** A tutorial with steps still to go. */
export const inTutorial = (s: Saved | null) => !!s?.tutorial && s.tutorial.step < TUTORIAL.length && s.game.phase !== "over";

/**
 * What the game opens with. From the tutorial link: an unfinished tutorial
 * goes on, a battle in progress is not thrown away without asking, and
 * otherwise a new tutorial starts at once. Without it: the start screen.
 */
export function opening(): { saved: Saved | null; inSetup: boolean; askTutorial: boolean } {
  const saved = loadSaved();
  if (OPENED_TO_CONTINUE && saved && saved.game.phase !== "over") return { saved, inSetup: false, askTutorial: false };
  if (!OPENED_FOR_TUTORIAL) return { saved, inSetup: true, askTutorial: false };
  if (inTutorial(saved)) return { saved, inSetup: false, askTutorial: false };
  if (saved && saved.game.phase !== "over") return { saved, inSetup: true, askTutorial: true };
  return { saved: newTutorialSave(), inSetup: false, askTutorial: false };
}
