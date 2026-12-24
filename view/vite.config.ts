import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

/** Each panel is its own file, so each needs its own build. PANEL is the name of an HTML file in this folder. */
const panel = process.env.PANEL ?? "index";

export default defineConfig({
  root: import.meta.dirname,
  plugins: [viteSingleFile()],
  build: { outDir: `dist/${panel}`, emptyOutDir: true, target: "esnext", rollupOptions: { input: `${import.meta.dirname}/${panel}.html` } },
});
