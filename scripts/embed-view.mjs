// Bundles each panel, then turns it into a module, so the server needs no file reads at runtime.
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";

const root = new URL("../", import.meta.url);
const panels = [
  { panel: "index", module: "view", name: "VIEW_HTML" },
  { panel: "film", module: "film", name: "FILM_HTML" },
];

await mkdir(new URL("lib/generated/", root), { recursive: true });
await Promise.all(
  panels.map(async ({ panel, module, name }) => {
    await promisify(execFile)("npx", ["vite", "build", "--config", "view/vite.config.ts"], { cwd: root, env: { ...process.env, PANEL: panel } });
    const html = await readFile(new URL(`view/dist/${panel}/${panel}.html`, root), "utf8");
    await writeFile(new URL(`lib/generated/${module}.ts`, root), `export const ${name} = ${JSON.stringify(html)};\n`);
    console.log(`Embedded ${panel}.html (${Math.round(html.length / 1024)} kB)`);
  }),
);
