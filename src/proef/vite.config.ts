import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
const root = path.resolve(import.meta.dirname, "../../proef");
export default defineConfig({ root, base: "./", publicDir: false, plugins: [react()], build: { outDir: process.env.PROEF_OUT ?? "/tmp/k/site/spel", emptyOutDir: true, assetsInlineLimit: 0 } });
