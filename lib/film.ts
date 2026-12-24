import { z } from "zod";

/** The script format. The agent writes scripts, never code: a panel's sandbox does not run generated code. */
export const PLACES = ["garden", "village", "rooftops", "fireside"] as const;
export const WEATHERS = ["clear", "snow", "blizzard", "aurora"] as const;
export const CHARACTERS = ["snowman", "robin", "cat", "santa", "pudding", "mince-pie"] as const;
export const SPOTS = ["left", "middle", "right"] as const;
export const ACTS = ["hop", "shiver", "spin", "laugh", "leave"] as const;
export const MAX_SCENES = 12;

export type Place = (typeof PLACES)[number];
export type Weather = (typeof WEATHERS)[number];
export type Character = (typeof CHARACTERS)[number];
export type Spot = (typeof SPOTS)[number];
export type Act = (typeof ACTS)[number];

const id = z.string().trim().min(1).max(32);

export const lineSchema = z.object({
  who: z.enum([...CHARACTERS, "narrator"]).describe("Must be in this scene's cast, or narrator"),
  text: z.string().trim().min(1).max(140).describe("One short spoken line, shown as a caption"),
  act: z.enum(ACTS).optional().describe("What the speaker does while saying it"),
});

export const castSchema = z.object({ who: z.enum(CHARACTERS), at: z.enum(SPOTS) });

export const sceneSchema = z.object({
  id: id.optional().describe("Needed only if a choice or another scene leads here"),
  place: z.enum(PLACES),
  weather: z.enum(WEATHERS).default("snow"),
  cast: z.array(castSchema).max(3).default([]).describe("Each character once, each spot once"),
  lines: z.array(lineSchema).min(1).max(6),
  choice: z
    .object({
      question: z.string().trim().min(1).max(100),
      options: z
        .array(
          z.object({
            label: z.string().trim().min(1).max(40),
            goTo: id.optional().describe("The scene id it leads to. Leave out to have the user's pick sent to you, so you can write what happens next"),
          }),
        )
        .min(2)
        .max(3),
    })
    .optional()
    .describe("Asked after the last line. The film waits for the user"),
  then: id.optional().describe('Scene id to play next, or "end". Leave out to play the next scene in the list'),
});

export type Line = z.infer<typeof lineSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Film = { kind: "film"; title: string; scenes: Scene[] };

/** The index of the scene that follows, or null at the end. A choice decides for itself. */
export function sceneAfter(scenes: Scene[], index: number): number | null {
  const { then } = scenes[index];
  if (then === "end") return null;
  if (then) return scenes.findIndex((s) => s.id === then);
  return index + 1 < scenes.length ? index + 1 : null;
}

/** Everything the schema cannot catch, in words the agent can act on. */
export function checkScenes(scenes: Scene[]): string[] {
  const problems: string[] = [];
  const ids = scenes.flatMap((s) => (s.id ? [s.id] : []));
  const repeated = ids.find((name, i) => ids.indexOf(name) !== i);
  if (repeated) problems.push(`Two scenes have the id "${repeated}".`);
  if (ids.includes("end")) problems.push('"end" is reserved. Give that scene another id.');

  scenes.forEach((scene, i) => {
    const where = `Scene ${i + 1}`;
    const known = (name: string) => ids.includes(name) || problems.push(`${where} leads to "${name}", but no scene has that id.`);
    if (scene.then && scene.then !== "end") known(scene.then);
    for (const option of scene.choice?.options ?? []) if (option.goTo) known(option.goTo);
    if (scene.choice && scene.then) problems.push(`${where} has both "choice" and "then". Use one.`);

    const cast = scene.cast.map((c) => c.who);
    if (new Set(cast).size < cast.length) problems.push(`${where} has the same character twice.`);
    if (new Set(scene.cast.map((c) => c.at)).size < cast.length) problems.push(`${where} has two characters in one spot.`);
    const gone = new Set<string>();
    for (const line of scene.lines) {
      if (line.who === "narrator") continue;
      if (!cast.includes(line.who)) problems.push(`${where}: ${line.who} speaks but is not in the cast.`);
      else if (gone.has(line.who)) problems.push(`${where}: ${line.who} speaks after leaving.`);
      if (line.act === "leave") gone.add(line.who);
    }
  });
  if (problems.length) return problems;

  // A loop is fine if the user gets a choice somewhere in it.
  for (let start = 0; start < scenes.length; start++) {
    const seen = new Set<number>();
    for (let at: number | null = start; at !== null && !scenes[at].choice; at = sceneAfter(scenes, at)) {
      if (seen.has(at)) return [`The film never ends: scene ${at + 1} comes round again with no choice on the way.`];
      seen.add(at);
    }
  }
  return [];
}

/** Long enough to read aloud, in seconds. */
export const lineSeconds = (line: Line) => 1.6 + line.text.length * 0.055;

/** What plays when the agent sends no script of its own. */
export const LAST_MINCE_PIE: Film = {
  kind: "film",
  title: "The Last Mince Pie",
  scenes: [
    {
      place: "garden",
      weather: "snow",
      cast: [{ who: "snowman", at: "left" }, { who: "mince-pie", at: "middle" }],
      lines: [
        { who: "narrator", text: "Christmas Eve. One mince pie, left out for Father Christmas." },
        { who: "snowman", text: "I'm guarding it. I've never had a job before.", act: "hop" },
      ],
    },
    {
      place: "garden",
      weather: "snow",
      cast: [{ who: "snowman", at: "left" }, { who: "mince-pie", at: "middle" }, { who: "cat", at: "right" }],
      lines: [
        { who: "cat", text: "Evening. Lovely pie. Shame if somebody sat on it." },
        { who: "snowman", text: "It's not for you.", act: "shiver" },
        { who: "cat", text: "I'm a cat. Everything is for me.", act: "laugh" },
      ],
      choice: {
        question: "Who gets the last mince pie?",
        options: [
          { label: "The cat", goTo: "cat" },
          { label: "Father Christmas", goTo: "santa" },
          { label: "Let the director decide" },
        ],
      },
    },
    {
      id: "cat",
      place: "rooftops",
      weather: "aurora",
      cast: [{ who: "cat", at: "middle" }],
      lines: [
        { who: "cat", text: "Worth it.", act: "spin" },
        { who: "narrator", text: "The cat was never sorry, and slept until Easter." },
      ],
      then: "end",
    },
    {
      id: "santa",
      place: "fireside",
      weather: "snow",
      cast: [{ who: "santa", at: "left" }, { who: "mince-pie", at: "middle" }, { who: "snowman", at: "right" }],
      lines: [
        { who: "santa", text: "You brought it all the way in here? Next to the fire?" },
        { who: "snowman", text: "It's my first job. I wanted to do it properly.", act: "shiver" },
        { who: "santa", text: "I'll eat it on the sleigh. Now, let's get you outside.", act: "laugh" },
      ],
      then: "end",
    },
  ],
};
