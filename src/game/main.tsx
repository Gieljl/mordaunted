import * as React from "react";
import { createRoot } from "react-dom/client";
import { MordauntedGame } from "./MordauntedGame";

// "Back to the homepage" leaves the game for the site's front page.
const home = () => window.location.assign(import.meta.env.BASE_URL);

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MordauntedGame onExit={home} />
  </React.StrictMode>,
);
