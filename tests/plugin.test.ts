import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { CRACKER_NAMES } from "../lib/crackers";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const json = (path: string) => JSON.parse(read(path));
const root = "plugins/christmas";

test("both apps get the same plugin", () => {
  const claude = json(`${root}/.claude-plugin/plugin.json`);
  const openai = json(`${root}/.codex-plugin/plugin.json`);
  for (const field of ["name", "version", "description"]) expect(openai[field]).toBe(claude[field]);
  expect(openai).toMatchObject({ skills: "./skills/", mcpServers: "./.mcp.json" });
  // Codex 0.177 ignores the MCP server if this newer manifest is also present.
  expect(existsSync(new URL(`../${root}/plugin.json`, import.meta.url))).toBe(false);
});

test("both marketplaces point to the plugin", () => {
  expect(json(".claude-plugin/marketplace.json").plugins[0]).toMatchObject({ name: "christmas", source: `./${root}` });
  expect(json(".agents/plugins/marketplace.json").plugins[0]).toMatchObject({ name: "christmas", source: { path: `./${root}` } });
});

test("the commands name real tools and themes", () => {
  const server = read("lib/server.ts");
  const cracker = read(`${root}/skills/cracker/SKILL.md`);
  const specialist = read(`${root}/skills/specialist-subject/SKILL.md`);
  for (const tool of ["pull_cracker", "submit_quiz"]) expect(cracker).toContain(`\`${tool}\``);
  expect(specialist).toContain("`specialist_subject`");
  for (const tool of ["pull_cracker", "submit_quiz", "specialist_subject"]) expect(server).toContain(`"${tool}"`);
  for (const name of CRACKER_NAMES) expect(cracker).toContain(`\`${name}\``);
});
