import { z } from "zod";
import { ACTS, castSchema, CHARACTERS, checkScenes, lineSchema, lineSeconds, MAX_SCENES, PLACES, sceneAfter, sceneSchema, WEATHERS, type Character, type Film, type Line, type Scene } from "../lib/film";
import { app, applyHost, el, errorBox, restore, save, sayButton, sayInChat, shareContext } from "./host";
import { isMuted, keepPlaying, pauseSound, setMuted, soundState, startSound, voice } from "./sound";
import { advance, burst, draw, H, SPOT_X, W, type Actor, type Picture } from "./stage";
import "./style.css";
import "./film.css";

/**
 * poster: before the first play. playing: lines run by themselves. choice: the film waits for the user.
 * waiting: the film waits for the director, who is the agent. end: the credits.
 */
type Phase = "loading" | "poster" | "playing" | "choice" | "waiting" | "end";
type Saved = { title: string; scenes: Scene[]; index: number; pokes: Partial<Record<Character, number>> };

const NAMES: Record<Character | "narrator", string> = {
  snowman: "Snowman", robin: "Robin", cat: "Cat", santa: "Father Christmas", pudding: "Pudding", "mince-pie": "Mince pie", narrator: "",
};
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

let title = "";
let scenes: Scene[] = [];
let index = 0;
let phase: Phase = "loading";
let paused = false;
let onScreen = true;
let line = 0;
let lineTime = 0;
/** A line the director added. It interrupts the script, which then carries on. */
let aside: { line: Line; time: number } | null = null;
let changing: { to: number; time: number } | null = null;
let pokes: Saved["pokes"] = {};
let story: string[] = [];
const picture: Picture = { place: "village", weather: "snow", wind: 0, time: 0, actors: [], dark: 0, calm };

/** What this host turned out to support. Shown under "Behind the scenes". */
const seen = { scriptUpdates: 0, directed: 0, looked: 0, fps: 0 };

// ---- The page ----

const canvas = el("canvas");
canvas.setAttribute("aria-hidden", "true");
const pen = canvas.getContext("2d")!;
const heading = el("h2", { tabIndex: -1 });
const cast = el("div", { className: "cast" });
const playBig = el("button", { type: "button", className: "main play", textContent: "Play the film" });
const poster = el("div", { className: "poster" }, heading, playBig);
const stage = el("div", { className: "stage" }, canvas, cast, poster);
const speaker = el("b");
const words = el("span");
const caption = el("p", { className: "caption" }, speaker, words);
caption.setAttribute("role", "status");
const prompt = el("div", { className: "prompt" });
const playButton = el("button", { type: "button" });
const soundButton = el("button", { type: "button" });
const bigButton = el("button", { type: "button", textContent: "Full screen", hidden: true });
const controls = el("div", { className: "controls" }, playButton, soundButton, bigButton);
const facts = el("ul");
const backstage = el("details", {}, el("summary", {}, "Behind the scenes"), facts);
document.getElementById("app")!.append(stage, caption, prompt, controls, backstage);

const scene = () => scenes[index];
const currentLine = (): Line | undefined => aside?.line ?? (phase === "playing" ? scene().lines[line] : undefined);

function setCaption(who: string, text: string) {
  if (speaker.textContent === who && words.textContent === text) return;
  speaker.textContent = who;
  words.textContent = text;
}

/** Redraws everything around the picture. Call after any change of state. */
function refresh() {
  const spoken = currentLine();
  if (spoken) setCaption(NAMES[spoken.who], spoken.text);
  else if (phase === "choice") setCaption("", scene().choice!.question);
  else if (phase === "waiting") setCaption("", "Waiting for the director…");
  else if (phase === "end") setCaption("", "The End");
  else if (phase !== "loading") setCaption("", "");

  poster.hidden = phase !== "poster" && phase !== "loading";
  cast.inert = !poster.hidden;
  playBig.hidden = phase !== "poster";
  heading.textContent = title;
  controls.hidden = phase === "loading" || phase === "poster";
  playButton.textContent = phase === "end" ? "Play again" : paused ? "Play" : "Pause";
  soundButton.textContent = isMuted() ? "Sound on" : "Sound off";
}

function showPrompt(...nodes: Node[]) {
  prompt.replaceChildren(...nodes);
}

/** Real buttons over the drawings, so characters can be reached by keyboard and by screen readers. */
function layButtons() {
  const have = new Map([...cast.children].map((b) => [(b as HTMLElement).dataset.who, b as HTMLButtonElement]));
  for (const actor of picture.actors) {
    let button = have.get(actor.who);
    have.delete(actor.who);
    if (!button) {
      button = el("button", { type: "button" });
      button.dataset.who = actor.who;
      button.setAttribute("aria-label", `Poke the ${NAMES[actor.who].toLowerCase()}`);
      button.onclick = () => poke(actor.who);
      cast.append(button);
    }
    button.style.left = `${(actor.x / W) * 100}%`;
  }
  for (const gone of have.values()) gone.remove();
}

// ---- The story ----

function setCast(wanted: Scene["cast"]) {
  for (const { who, at } of wanted) {
    const there = picture.actors.find((a) => a.who === who);
    if (there) Object.assign(there, { goal: SPOT_X[at], act: there.act === "leave" ? null : there.act });
    else picture.actors.push({ who, x: at === "left" ? -70 : at === "right" ? W + 70 : SPOT_X[at], goal: SPOT_X[at], act: null, since: 0, pokes: pokes[who] ?? 0 });
  }
}

function act(who: Line["who"], what: Actor["act"]) {
  const actor = picture.actors.find((a) => a.who === who);
  if (!actor || !what) return;
  Object.assign(actor, { act: what, since: 0 });
  if (what === "leave") actor.goal = actor.x < W / 2 ? -120 : W + 120;
}

/** Puts a scene on stage at once, without running it. */
function setScene(to: number) {
  index = to;
  line = 0;
  lineTime = 0;
  Object.assign(picture, { place: scene().place, weather: scene().weather, wind: 0, actors: [] });
  setCast(scene().cast);
  for (const a of picture.actors) a.x = a.goal;
}

function enter(to: number) {
  const moving = scenes[to].place !== picture.place;
  const before = picture.actors;
  setScene(to);
  if (!moving) {
    // Same place: whoever was here walks to their mark, new arrivals come in from the side.
    const stay = before.filter((a) => scene().cast.some((c) => c.who === a.who));
    picture.actors = stay;
    setCast(scene().cast);
  }
  phase = "playing";
  showPrompt();
  speak();
  remember();
}

/** Fades out only if the next scene is somewhere else. */
function goTo(to: number) {
  if (scenes[to].place === picture.place) enter(to);
  else changing = { to, time: 0 };
}

function speak() {
  const { who, act: what } = scene().lines[line];
  if (what) act(who, what);
  refresh();
}

function finishScene() {
  const { choice } = scene();
  if (choice) {
    phase = "choice";
    showPrompt(
      ...choice.options.map((option) => {
        const button = el("button", { type: "button", className: option.goTo ? "" : "main", textContent: option.label });
        button.onclick = () => choose(choice.question, option.label, option.goTo);
        return button;
      }),
    );
  } else {
    const next = sceneAfter(scenes, index);
    if (next !== null) return goTo(next);
    phase = "end";
    showPrompt(sayButton("Ask for a sequel", `Direct a sequel to ‘${title}’. Pick up what I did in the film.`, "main"));
  }
  refresh();
  tellAgent();
}

function choose(question: string, label: string, to?: string) {
  startSound();
  voice("sky");
  story.push(`Asked “${question}”, chose “${label}”.`);
  if (to) goTo(scenes.findIndex((s) => s.id === to));
  else void askDirector(`I chose ‘${label}’. You are the director: what happens next?`);
  tellAgent();
}

async function askDirector(message: string) {
  phase = "waiting";
  const other = scene().choice?.options.find((o) => o.goTo);
  const skip = el("button", { type: "button", textContent: "Carry on without the director" });
  skip.onclick = () => {
    if (other) return goTo(scenes.findIndex((s) => s.id === other.goTo));
    phase = "end";
    showPrompt();
    refresh();
  };
  showPrompt(skip);
  refresh();
  const sent = await sayInChat(message);
  if (!sent && phase === "waiting") {
    const hint = el("p", { className: "note" }, `Type this in the chat: “${message}”`);
    hint.setAttribute("role", "status");
    showPrompt(hint, skip);
  }
}

function start() {
  startSound();
  if (phase === "poster") enter(index);
  paused = false;
  refresh();
}

function restart() {
  aside = null;
  changing = null;
  story = [];
  pokes = {};
  paused = false;
  picture.actors = [];
  enter(0);
}

function setPaused(value: boolean) {
  paused = value;
  if (paused) pauseSound();
  refresh();
}

// ---- The user ----

playBig.onclick = start;
playButton.onclick = () => {
  startSound();
  if (phase === "end") restart();
  else setPaused(!paused);
};
soundButton.onclick = () => {
  if (!paused) startSound();
  setMuted(!isMuted());
  refresh();
};
bigButton.onclick = async () => {
  const mode = app.getHostContext()?.displayMode === "fullscreen" ? "inline" : "fullscreen";
  try {
    await app.requestDisplayMode({ mode });
  } catch (e) {
    console.warn("The host kept its size", e);
  }
};

let pokeTimer = 0;
function poke(who: Character) {
  if (!paused) startSound();
  const actor = picture.actors.find((a) => a.who === who);
  if (!actor) return;
  pokes[who] = actor.pokes += 1;
  if (actor.act !== "leave") Object.assign(actor, { act: "poked", since: 0 });
  burst(actor.x, 220);
  voice(who);
  clearTimeout(pokeTimer);
  pokeTimer = window.setTimeout(() => { remember(); tellAgent(); }, 500);
}

canvas.onclick = (event) => {
  if (!paused) startSound();
  burst((event.offsetX / canvas.clientWidth) * W, (event.offsetY / canvas.clientHeight) * H);
  voice("sky");
};

// ---- The agent ----

const report = () => ({
  title,
  phase: paused ? `paused (${phase})` : phase,
  scene: scenes.length ? `${index + 1} of ${scenes.length}` : "none",
  place: picture.place,
  weather: picture.weather,
  onStage: picture.actors.filter((a) => a.act !== "leave").map((a) => a.who),
  saying: currentLine()?.text ?? null,
  clicks: pokes,
  story,
});

const describe = () => {
  const r = report();
  const clicked = Object.entries(pokes).map(([who, n]) => `${who} ${n}×`).join(", ") || "nobody yet";
  return `Film panel “${title}”: ${r.phase}, scene ${r.scene}, in the ${r.place} (${r.weather}), with ${r.onStage.join(", ") || "nobody"} on stage. The user has poked: ${clicked}. ${story.join(" ")}
To continue or change the film, call direct_film if this panel offers it, or else play_film with new scenes. Do not narrate the film in chat.`;
};
const tellAgent = () => void shareContext({ text: describe(), data: report() });
const remember = () => save({ title, scenes, index, pokes } satisfies Saved);

const ok = (text: string) => ({ content: [{ type: "text" as const, text: `${text}\n${describe()}` }], structuredContent: report() });
const refuse = (text: string) => ({ isError: true, content: [{ type: "text" as const, text }] });

app.registerTool(
  "look_at_film",
  { title: "Look at the film", description: "Reads what is on screen, and what the user has clicked and chosen", annotations: { readOnlyHint: true } },
  async () => {
    seen.looked++;
    return ok("Here is the film now.");
  },
);

app.registerTool(
  "direct_film",
  {
    title: "Direct the film",
    description: "Changes the film while it plays: add scenes, weather, wind, characters or a line. Use this, not play_film, while the panel is open.",
    inputSchema: z.object({
      action: z.enum(["play", "pause", "restart"]).optional(),
      next: z.array(sceneSchema).min(1).max(MAX_SCENES).optional().describe("New scenes. They replace everything after the current scene, and start at once if the film is waiting or over. Same format as play_film"),
      place: z.enum(PLACES).optional().describe("Moves the current scene"),
      weather: z.enum(WEATHERS).optional(),
      wind: z.number().min(-5).max(5).optional().describe("Negative blows left"),
      enter: castSchema.optional().describe("Brings a character on"),
      exit: z.enum(CHARACTERS).optional(),
      say: z.object({ who: lineSchema.shape.who, text: lineSchema.shape.text, act: z.enum(ACTS).optional() }).optional().describe("One line, spoken now"),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  async ({ action, next, place, weather, wind, enter: arrival, exit, say }) => {
    if (phase === "loading") return refuse("The film has not loaded yet.");
    const here = picture.actors.filter((a) => a.act !== "leave" && a.who !== exit);
    if (exit && !picture.actors.some((a) => a.who === exit)) return refuse(`${exit} is not on stage.`);
    if (arrival && here.some((a) => a.who !== arrival.who && a.goal === SPOT_X[arrival.at])) return refuse(`Somebody is already standing ${arrival.at}. Choose another spot, or send them off with exit.`);
    if (say && say.who !== "narrator" && say.who !== arrival?.who && !here.some((a) => a.who === say.who)) return refuse(`${say.who} is not on stage. Bring them on with enter first.`);
    const problems = next ? checkScenes(next) : [];
    if (problems.length) return refuse(`Fix these, then send every new scene again.\n${problems.join("\n")}`);

    // Everything is checked before anything changes.
    seen.directed++;
    if (action === "restart") restart();
    if (place) picture.place = place;
    if (weather) picture.weather = weather;
    if (wind !== undefined) picture.wind = wind;
    if (exit) act(exit, "leave");
    if (arrival) setCast([arrival]);
    if (say) {
      aside = { line: say, time: 0 };
      if (say.act) act(say.who, say.act);
      if (say.who !== "narrator") voice(say.who);
    }
    if (next) {
      const waiting = phase === "waiting" || phase === "end" || phase === "choice";
      const { choice: _choice, then: _then, ...current } = scene();
      scenes = [current, ...next];
      index = 0;
      changing = null;
      if (waiting) goTo(1);
    }
    if (action === "play" && phase === "poster") enter(index);
    if (action) setPaused(action === "pause");
    remember();
    refresh();
    tellAgent();
    return ok(next && phase === "poster" ? "Done. The film starts when the user presses play." : "Done. The user can see it now.");
  },
);

// ---- Loading ----

function openFilm(film: Film) {
  const saved = restore<Saved>();
  const same = saved?.title === film.title && saved.scenes?.length;
  title = film.title;
  scenes = same ? saved.scenes : film.scenes;
  pokes = same ? (saved.pokes ?? {}) : {};
  setScene(same ? Math.min(saved.index, scenes.length - 1) : 0);
  phase = "poster";
  playBig.textContent = same && index > 0 ? "Carry on" : "Play the film";
  refresh();
  tellAgent();
}

/** Some hosts send the script while the agent is still writing it. Finished scenes go on stage as they arrive. */
function preview(args: Record<string, unknown> | undefined, finished: boolean) {
  if (phase !== "loading") return;
  const written = Array.isArray(args?.scenes) ? args.scenes : [];
  if (typeof args?.title === "string") heading.textContent = args.title;
  const whole = (finished ? written : written.slice(0, -1)).flatMap((s) => sceneSchema.safeParse(s).data ?? []);
  if (whole.length && whole.length !== scenes.length) {
    scenes = whole;
    setScene(whole.length - 1);
  }
  setCaption("", written.length && !finished ? `Writing scene ${written.length}…` : "Dimming the lights…");
}

app.ontoolinputpartial = ({ arguments: args }) => {
  seen.scriptUpdates++;
  preview(args, false);
};
app.ontoolinput = ({ arguments: args }) => preview(args, true);
app.ontoolresult = (result) => {
  const film = result.structuredContent as Film | undefined;
  if (!result.isError && film?.kind === "film") return openFilm(film);
  controls.hidden = true;
  setCaption("", "");
  showPrompt(errorBox("This script needs another draft. The assistant has been told why and can try again."));
};
app.ontoolcancelled = () => {
  setCaption("", "");
  showPrompt(errorBox("The film was cancelled."));
};

function hostChanged() {
  const context = app.getHostContext();
  if (!context) return;
  applyHost(context);
  const full = context.displayMode === "fullscreen";
  document.body.classList.toggle("full", full);
  bigButton.hidden = !context.availableDisplayModes?.includes("fullscreen");
  bigButton.textContent = full ? "Exit full screen" : "Full screen";
}
app.onhostcontextchanged = hostChanged;
app.onteardown = async () => {
  setPaused(true);
  return {};
};
app.onerror = console.error;

// ---- The clock ----

function tick(dt: number) {
  if (changing) {
    changing.time += dt;
    picture.dark = Math.min(1, changing.time / 0.45);
    if (changing.time > 0.5) {
      const { to } = changing;
      changing = null;
      enter(to);
    }
    return;
  }
  picture.dark = Math.max(0, picture.dark - dt / 0.5);
  if (aside) {
    aside.time += dt;
    if (aside.time > lineSeconds(aside.line)) {
      aside = null;
      refresh();
    }
    return;
  }
  if (phase !== "playing") return;
  lineTime += dt;
  if (lineTime < lineSeconds(scene().lines[line])) return;
  lineTime = 0;
  line++;
  if (line < scene().lines.length) return speak();
  line = scene().lines.length - 1;
  finishScene();
}

let last = 0;
let frames = 0;
let counted = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  // After a stall, carry on from the same moment instead of jumping ahead.
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!onScreen) return;
  frames++;
  if (now - counted > 1000) {
    seen.fps = Math.round((frames * 1000) / (now - counted));
    frames = 0;
    counted = now;
    if (backstage.open) showFacts();
  }
  if (!paused) {
    picture.time += dt;
    advance(picture, dt);
    tick(dt);
    layButtons();
    if (phase !== "poster" && phase !== "loading") keepPlaying(picture.weather === "blizzard" ? 1 : Math.min(1, Math.abs(picture.wind) / 5));
  }
  const width = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
  if (width && canvas.width !== width) Object.assign(canvas, { width, height: Math.round((width * H) / W) });
  pen.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
  draw(pen, picture);
}

function showFacts() {
  const host = app.getHostVersion();
  facts.replaceChildren(
    ...[
      `App: ${host ? `${host.name} ${host.version}` : "unknown"}`,
      `Speed: ${seen.fps} frames a second`,
      `Sound: ${soundState()}`,
      `Script updates while it was being written: ${seen.scriptUpdates}`,
      `Changes the assistant made to this film: ${seen.directed}`,
      `Times the assistant looked at this film: ${seen.looked}`,
    ].map((fact) => el("li", {}, fact)),
  );
}
backstage.ontoggle = showFacts;

/** Off screen, the film and its sound stop, and later carry on from the same moment. */
let intersecting = true;
function checkVisible() {
  const now = intersecting && document.visibilityState === "visible";
  if (now === onScreen) return;
  onScreen = now;
  if (!now) pauseSound();
  else if (!paused && soundState() === "suspended") startSound();
}
new IntersectionObserver((entries) => {
  intersecting = entries[entries.length - 1].isIntersecting;
  checkVisible();
}).observe(stage);
document.addEventListener("visibilitychange", checkVisible);

setCaption("", "Dimming the lights…");
refresh();
requestAnimationFrame(frame);
await app.connect();
hostChanged();
