import * as React from "react";
import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "./ErrorBoundary";
import { MordauntedGame } from "./MordauntedGame";
import { NewVersion } from "./NewVersion";
import { watchErrors } from "./errorReport";
import { watchKeyboard } from "./keyboard";
import { keepOnDevice } from "./offline";

// "Back to the homepage" leaves the game for the site's front page.
const home = () => window.location.assign(import.meta.env.BASE_URL);

// The game fills the screen in a fixed layer and the page itself never scrolls. Turning an iPhone can still leave
// Safari's page shifted or zoomed: the buttons are then drawn in one place and take taps in another (the menu and the
// rulebook stop answering). After every turn of the screen, put the page back where it belongs.
const settle = () => {
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
};
const afterTurn = () => {
  settle();
  // Safari finishes its turn over several frames: once more when it is done.
  window.setTimeout(settle, 300);
};
window.addEventListener("orientationchange", afterTurn);
window.addEventListener("resize", afterTurn);
window.visualViewport?.addEventListener("resize", afterTurn);
window.addEventListener("scroll", settle, { passive: true });
watchKeyboard();
watchErrors();
keepOnDevice();

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <MordauntedGame onExit={home} />
    </ErrorBoundary>
    {/* Outside the boundary: a new version may be what puts an error right. */}
    <NewVersion />
  </React.StrictMode>,
);
