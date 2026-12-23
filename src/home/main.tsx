import * as React from "react";
import { createRoot } from "react-dom/client";
import { NewVersion } from "../game/NewVersion";
import { Home } from "./Home";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Home />
    <NewVersion />
  </React.StrictMode>,
);
