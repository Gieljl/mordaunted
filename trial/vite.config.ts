// `yarn trial` serves the site as `yarn dev` does, with the trial version at
// /mordaunted/trial/; `yarn trial:build` builds only the trial version, with
// relative paths, so that it opens from any folder or as an artifact.
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const repo = path.resolve(import.meta.dirname, "..");

// The game shows online play only with a server's address. trial/server.ts answers this one, inside the page.
process.env.VITE_ONLINE_SERVER = "https://trial.invalid";

// A computer has no edges that a page must keep clear, and an iPhone it shows does (Phones.tsx). So in the trial
// version each edge can be set by hand: the page in a phone does (main.tsx), and elsewhere it stays the screen's own.
const edges = {
  postcssPlugin: "trial-edges",
  Declaration(declaration: { value: string }) {
    // (Not one that has it already: a value that changes is looked at again.)
    const value = declaration.value.replace(/(?<!--trial-inset-\w+, )env\(\s*safe-area-inset-(top|right|bottom|left)\b[^()]*\)/g, (own, edge) => `var(--trial-inset-${edge}, ${own})`);
    if (value !== declaration.value) declaration.value = value;
  },
};

export default defineConfig(({ command }) => ({
  root: command === "build" ? import.meta.dirname : repo,
  base: command === "build" ? "./" : "/mordaunted/",
  publicDir: command === "build" ? false : path.join(repo, "public"),
  // Not the one of `yarn dev`: two servers at work in one cache get in each other's way.
  cacheDir: path.join(repo, "node_modules/.vite-trial"),
  plugins: [react()],
  css: { postcss: { plugins: [edges] } },
  build: {
    outDir: process.env.TRIAL_OUT ?? path.join(repo, "dist-trial"),
    emptyOutDir: true,
    rollupOptions: {
      // The page itself, and the same page for the screens a computer shows it in.
      input: [path.join(import.meta.dirname, "index.html"), path.join(import.meta.dirname, "phone.html")],
      // The styles of the game in one file, in the order the game has them, as on the site. Left to themselves, those
      // of a part that the sheets show too came first, and lost from a style they are to adjust: on its side, the bar
      // under the score kept clear of the notch twice.
      output: { codeSplitting: { groups: [{ name: "game", test: /\/src\/game\/[^?]*\.css$/ }] } },
    },
  },
}));
