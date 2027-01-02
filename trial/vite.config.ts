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

// The test version on the site (scripts/test-version.mjs, which asks for it with TRIAL_APP) is an app of its own on the
// home screen of a phone, beside the game: with its own name and icon (trial/app/), and it opens at /test/. Those files
// go into the build as they are, and the page names them: the page alone, not the one in a phone on a computer. A
// trial version built by hand, as for an artifact, has none.
const APP = process.env.TRIAL_APP ? path.join(import.meta.dirname, "app") : null;
const head = (tag: string, attrs: Record<string, string>) => ({ tag, attrs, injectTo: "head" as const });
const asApp = {
  name: "trial-app",
  transformIndexHtml: {
    order: "post" as const,
    handler: (_html: string, { filename }: { filename: string }) =>
      path.basename(filename) !== "index.html"
        ? []
        : [
            head("link", { rel: "manifest", href: "./manifest.webmanifest" }),
            head("link", { rel: "icon", type: "image/svg+xml", href: "./icon.svg" }),
            head("link", { rel: "apple-touch-icon", href: "./apple-touch-icon.png" }),
            head("meta", { name: "apple-mobile-web-app-capable", content: "yes" }),
            head("meta", { name: "mobile-web-app-capable", content: "yes" }),
            head("meta", { name: "apple-mobile-web-app-title", content: "Mord Test" }),
            head("meta", { name: "apple-mobile-web-app-status-bar-style", content: "default" }),
            // (The game gives it the colour of its bar, in the light and the dark theme: theme.ts.)
            head("meta", { name: "theme-color", content: "#d6c295" }),
          ],
  },
};

export default defineConfig(({ command }) => ({
  root: command === "build" ? import.meta.dirname : repo,
  base: command === "build" ? "./" : "/mordaunted/",
  publicDir: command === "build" ? (APP ?? false) : path.join(repo, "public"),
  // Not the one of `yarn dev`: two servers at work in one cache get in each other's way.
  cacheDir: path.join(repo, "node_modules/.vite-trial"),
  plugins: [react(), ...(command === "build" && APP ? [asApp] : [])],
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
