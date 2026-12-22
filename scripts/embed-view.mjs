// Turns the bundled UI into a module, so the server needs no file reads at runtime.
import { mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const html = await readFile(new URL("view/dist/index.html", root), "utf8");
await mkdir(new URL("lib/generated/", root), { recursive: true });
await writeFile(new URL("lib/generated/view.ts", root), `export const VIEW_HTML = ${JSON.stringify(html)};\n`);
console.log(`Embedded the quiz UI (${Math.round(html.length / 1024)} kB)`);
