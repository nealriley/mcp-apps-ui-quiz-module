import { describe, expect, test } from "vitest";
import { checkScenes, LAST_MINCE_PIE, lineSeconds, sceneAfter, sceneSchema, type Scene } from "../lib/film";

const scene = (extra: object = {}): Scene =>
  sceneSchema.parse({ place: "garden", cast: [{ who: "cat", at: "left" }], lines: [{ who: "cat", text: "Miaow." }], ...extra });
const choice = (...goTo: (string | undefined)[]) => ({ question: "Which?", options: goTo.map((g, i) => ({ label: `Option ${i}`, goTo: g })) });

describe("the built-in film", () => {
  const { scenes } = LAST_MINCE_PIE;

  test("follows its own rules", () => {
    expect(checkScenes(scenes)).toEqual([]);
    for (const s of scenes) expect(sceneSchema.parse(s)).toEqual(s);
  });

  test("runs for about 30 seconds, whichever ending is chosen", () => {
    const seconds = (at: number | null): number =>
      at === null ? 0 : scenes[at].lines.reduce((sum, l) => sum + lineSeconds(l), 0) + (scenes[at].choice ? 0 : seconds(sceneAfter(scenes, at)));
    for (const option of scenes[1].choice!.options) {
      if (!option.goTo) continue;
      const total = seconds(0) + seconds(scenes.findIndex((s) => s.id === option.goTo));
      expect(total).toBeGreaterThan(24);
      expect(total).toBeLessThan(40);
    }
  });
});

describe("scene order", () => {
  test("plays the list unless told otherwise", () => {
    const scenes = [scene({ then: "last" }), scene(), scene({ id: "last" })];
    expect(sceneAfter(scenes, 0)).toBe(2);
    expect(sceneAfter(scenes, 1)).toBe(2);
    expect(sceneAfter(scenes, 2)).toBeNull();
    expect(sceneAfter([scene({ then: "end" }), scene()], 0)).toBeNull();
  });
});

describe("script checks", () => {
  test.each([
    ["an unknown scene", [scene({ then: "nowhere" })], 'leads to "nowhere"'],
    ["a choice to an unknown scene", [scene({ choice: choice("nowhere", undefined) })], 'leads to "nowhere"'],
    ["a repeated id", [scene({ id: "a" }), scene({ id: "a" })], "Two scenes"],
    ["the reserved id", [scene({ id: "end" })], "reserved"],
    ["choice with then", [scene({ choice: choice(undefined, undefined), then: "end" })], "Use one"],
    ["a speaker who is not there", [scene({ lines: [{ who: "santa", text: "Ho." }] })], "not in the cast"],
    ["a speaker who has left", [scene({ lines: [{ who: "cat", text: "Bye.", act: "leave" }, { who: "cat", text: "Hello." }] })], "after leaving"],
    ["two in one spot", [scene({ cast: [{ who: "cat", at: "left" }, { who: "robin", at: "left" }] })], "one spot"],
    ["a character twice", [scene({ cast: [{ who: "cat", at: "left" }, { who: "cat", at: "right" }] })], "same character"],
    ["a film that never ends", [scene({ id: "a" }), scene({ then: "a" })], "never ends"],
  ])("rejects %s", (_, scenes, message) => {
    expect(checkScenes(scenes).join("\n")).toContain(message);
  });

  test("allows a loop that the user can leave", () => {
    expect(checkScenes([scene({ id: "a" }), scene({ choice: choice("a", "b") }), scene({ id: "b" })])).toEqual([]);
  });
});
