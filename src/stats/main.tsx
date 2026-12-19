import * as React from "react";
import { createRoot } from "react-dom/client";
import { StatsPage } from "./StatsPage";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <StatsPage />
  </React.StrictMode>,
);
