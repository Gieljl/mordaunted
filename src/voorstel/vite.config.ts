import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
const root = path.resolve(import.meta.dirname, "../../voorstel");
export default defineConfig({ root, base: "./", publicDir: path.join(root, "public"), plugins: [react()], define: { "import.meta.env.VITE_ONLINE_SERVER": JSON.stringify("https://voorstel.invalid") }, build: { outDir: process.env.VOORSTEL_OUT, emptyOutDir: false, assetsInlineLimit: 0 } });
