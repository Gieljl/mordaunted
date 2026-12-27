// `yarn trial` serves the site as `yarn dev` does, with the trial version at
// /mordaunted/trial/; `yarn trial:build` builds only the trial version, with
// relative paths, so that it opens from any folder or as an artifact.
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const repo = path.resolve(import.meta.dirname, "..");

// The game shows online play only with a server's address. trial/server.ts answers this one, inside the page.
process.env.VITE_ONLINE_SERVER = "https://trial.invalid";

export default defineConfig(({ command }) => ({
  root: command === "build" ? import.meta.dirname : repo,
  base: command === "build" ? "./" : "/mordaunted/",
  publicDir: command === "build" ? false : path.join(repo, "public"),
  // Not the one of `yarn dev`: two servers at work in one cache get in each other's way.
  cacheDir: path.join(repo, "node_modules/.vite-trial"),
  plugins: [react()],
  build: { outDir: process.env.TRIAL_OUT ?? path.join(repo, "dist-trial"), emptyOutDir: true },
}));
