import type { Act, Character, Place, Spot, Weather } from "../lib/film";

/** All the drawing. The stage is always 640 by 360 units, whatever its size on screen. */
export const W = 640;
export const H = 360;
export const SPOT_X: Record<Spot, number> = { left: 150, middle: 325, right: 500 };
const GROUND: Record<Place, number> = { garden: 304, village: 312, rooftops: 288, fireside: 312 };

export type Actor = {
  who: Character;
  x: number;
  goal: number;
  /** What it is doing, and for how many seconds so far. */
  act: Act | "poked" | null;
  since: number;
  /** How often the user has clicked it. */
  pokes: number;
};
export type Picture = { place: Place; weather: Weather; wind: number; time: number; actors: Actor[]; dark: number; calm: boolean };

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** The same "random" numbers every time, so scenery stays put between frames. */
const seeded = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

const flakes = Array.from({ length: 260 }, (_, i) => ({ x: seeded(i) * W, y: seeded(i + 500) * H, size: 0.8 + seeded(i + 900) * 2.4 }));
type Spark = { x: number; y: number; dx: number; dy: number; life: number; colour: string };
let sparks: Spark[] = [];

export function burst(x: number, y: number, colours = ["#ffffff", "#ffe9a8", "#bfe3ff"]) {
  for (let i = 0; i < 26; i++) {
    const angle = Math.random() * TAU;
    const speed = 30 + Math.random() * 110;
    sparks.push({ x, y, dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed - 40, life: 1, colour: colours[i % colours.length] });
  }
}

/** Moves the snow, sparks and actors. Separate from drawing, so a paused film can still be drawn. */
export function advance(p: Picture, dt: number) {
  const gale = p.weather === "blizzard" ? 170 : 0;
  for (const f of flakes) {
    f.y = (f.y + f.size * (gale ? 34 : 15) * dt) % H;
    f.x = (f.x + (Math.sin(p.time + f.size * 9) * 7 + p.wind * 22 + gale) * dt + W) % W;
  }
  for (const s of sparks) {
    s.x += s.dx * dt;
    s.y += s.dy * dt;
    s.dy += 170 * dt;
    s.life -= dt * 1.2;
  }
  sparks = sparks.filter((s) => s.life > 0);
  for (const a of p.actors) {
    a.x += (a.goal - a.x) * Math.min(1, dt * 3.2);
    if (a.act) a.since += dt;
    if (a.since > 1.3 && a.act !== "leave") Object.assign(a, { act: null, since: 0 });
  }
  p.actors = p.actors.filter((a) => a.act !== "leave" || (a.x > -90 && a.x < W + 90));
}

export function draw(c: C, p: Picture) {
  c.save();
  if (p.place === "fireside") fireside(c, p);
  else outdoors(c, p);
  for (const a of p.actors) actor(c, a, p);
  if (p.place !== "fireside") snow(c, p, 1);
  for (const s of sparks) {
    c.globalAlpha = s.life;
    dot(c, s.x, s.y, 2.6, s.colour);
  }
  c.globalAlpha = 1;
  const edge = c.createRadialGradient(W / 2, H / 2, 190, W / 2, H / 2, 400);
  edge.addColorStop(0, "rgba(4,6,20,0)");
  edge.addColorStop(1, "rgba(4,6,20,.6)");
  box(c, 0, 0, W, H, edge);
  if (p.dark > 0) box(c, 0, 0, W, H, `rgba(5,6,16,${p.dark})`);
  c.restore();
}

// ---- Brushes ----

type Paint = string | CanvasGradient;
function box(c: C, x: number, y: number, w: number, h: number, fill: Paint, r = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function dot(c: C, x: number, y: number, r: number, fill: Paint, ry = r) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, TAU);
  c.fill();
}
function shape(c: C, points: number[], fill: Paint) {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fill();
}
function stroke(c: C, colour: string, width: number, path: () => void) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  path();
  c.stroke();
}
function down(c: C, y0: number, y1: number, ...colours: string[]) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  colours.forEach((colour, i) => g.addColorStop(i / (colours.length - 1), colour));
  return g;
}
function glow(c: C, x: number, y: number, r: number, rgb: string, strength: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${strength})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  box(c, x - r, y - r, r * 2, r * 2, g);
}
/** A ball lit from the upper left. */
function ball(c: C, x: number, y: number, r: number, light: string, shade: string) {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
  g.addColorStop(0, light);
  g.addColorStop(1, shade);
  dot(c, x, y, r, g);
}

// ---- Places ----

function outdoors(c: C, p: Picture) {
  const { time: t, weather } = p;
  const sky = { clear: ["#0b1238", "#243c7d", "#5b6fae"], snow: ["#101a45", "#2b3f7c", "#7484b8"], blizzard: ["#2a3350", "#56617f", "#949db3"], aurora: ["#060a26", "#10284e", "#1f5563"] }[weather];
  box(c, 0, 0, W, H, down(c, 0, 290, ...sky));
  if (weather !== "blizzard") {
    for (let i = 0; i < 70; i++) {
      c.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * (0.4 + seeded(i)) + i));
      dot(c, seeded(i + 40) * W, seeded(i + 80) * 190, 0.6 + seeded(i + 120), "#ffffff");
    }
    c.globalAlpha = 1;
  }
  if (weather === "aurora") aurora(c, t);
  glow(c, 548, 62, 110, "255,244,205", weather === "blizzard" ? 0.18 : 0.42);
  if (weather !== "blizzard") {
    ball(c, 548, 62, 26, "#fffbe8", "#e9dcae");
    dot(c, 540, 56, 4, "rgba(190,176,130,.35)");
    dot(c, 556, 70, 6, "rgba(190,176,130,.28)");
  }
  snow(c, p, 0.45);
  ({ garden, village, rooftops })[p.place as "garden"](c, t);
}

function aurora(c: C, t: number) {
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let band = 0; band < 3; band++) {
    const rgb = ["80,255,170", "90,190,255", "200,110,255"][band];
    for (let x = 0; x < W; x += 8) {
      const y = 78 + band * 20 + Math.sin(x / 92 + t * 0.35 + band * 2) * 26 + Math.sin(x / 37 - t * 0.5) * 7;
      const tall = 74 + Math.sin(x / 50 + t * 0.7 + band) * 26;
      const g = c.createLinearGradient(0, y - tall, 0, y + 14);
      g.addColorStop(0, `rgba(${rgb},0)`);
      g.addColorStop(0.8, `rgba(${rgb},${0.17 + 0.09 * Math.sin(x / 23 + t)})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      box(c, x, y - tall, 8.5, tall + 14, g);
    }
  }
  c.restore();
}

function hill(c: C, base: number, height: number, length: number, shift: number, fill: Paint) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= W; x += 10) c.lineTo(x, base - Math.sin(x / length + shift) * height);
  c.lineTo(W, H);
  c.fill();
}

const LIGHTS = ["#ff5d5d", "#ffd34e", "#5ee08a", "#6cb8ff", "#ff8de0"];

function tree(c: C, x: number, y: number, size: number, t: number, lit: boolean) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  box(c, -5, -12, 10, 14, "#4a3123");
  for (let i = 0; i < 4; i++) {
    const w = 46 - i * 9;
    const top = -52 - i * 24;
    shape(c, [-w, top + 42, 0, top, w, top + 42], down(c, top, top + 42, "#2f7a54", "#123f31"));
    shape(c, [-w * 0.42, top + 17, 0, top, w * 0.42, top + 17, w * 0.2, top + 13, 0, top + 19, -w * 0.2, top + 13], "rgba(240,247,255,.92)");
  }
  if (lit) {
    for (let i = 0; i < 17; i++) {
      const row = Math.floor(i / 4.3);
      const lx = (seeded(i + 7) - 0.5) * (76 - row * 17);
      const ly = -16 - row * 24 - seeded(i + 31) * 9;
      const on = 0.55 + 0.45 * Math.sin(t * 2.6 + i * 1.9);
      c.globalAlpha = 0.45 * on;
      dot(c, lx, ly, 7, LIGHTS[i % 5]);
      c.globalAlpha = 0.6 + 0.4 * on;
      dot(c, lx, ly, 2.4, LIGHTS[i % 5]);
    }
    c.globalAlpha = 1;
    glow(c, 0, -126, 26, "255,225,120", 0.8);
    c.fillStyle = "#ffe27a";
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 4 : 10;
      c.lineTo(Math.sin((i * TAU) / 10) * r, -126 - Math.cos((i * TAU) / 10) * r);
    }
    c.fill();
  }
  c.restore();
}

function house(c: C, x: number, y: number, w: number, h: number, wall: string, t: number, seed: number) {
  box(c, x, y - h, w, h, down(c, y - h, y, wall, "#2a2338"));
  shape(c, [x - 7, y - h + 2, x + w / 2, y - h - w * 0.52, x + w + 7, y - h + 2], "#3b2b3e");
  shape(c, [x - 9, y - h + 3, x + w / 2, y - h - w * 0.58, x + w + 9, y - h + 3, x + w - 2, y - h - 3, x + w / 2, y - h - w * 0.42, x + 2, y - h - 3], "#f1f6ff");
  for (let i = 0; i < 4; i++) {
    const wx = x + w * (i % 2 ? 0.6 : 0.16);
    const wy = y - h + 10 + Math.floor(i / 2) * h * 0.44;
    const bright = 0.75 + 0.2 * Math.sin(t * 1.3 + seed * 5 + i * 2);
    glow(c, wx + w * 0.12, wy + 8, w * 0.36, "255,196,96", 0.4 * bright);
    box(c, wx, wy, w * 0.24, h * 0.24, `rgba(255,214,130,${bright})`, 2);
    box(c, wx + w * 0.11, wy, 1.5, h * 0.24, "#5a4030");
  }
}

function garden(c: C, t: number) {
  hill(c, 236, 20, 95, 0.4, "#5f72a8");
  house(c, 40, 262, 84, 62, "#8a5a5a", t, 1);
  hill(c, 258, 11, 120, 2, "#a9b9dc");
  for (let i = 0; i < 7; i++) tree(c, 190 + i * 66, 262 + (i % 3) * 5, 0.32 + seeded(i) * 0.16, t, false);
  for (let x = -6; x < W; x += 24) shape(c, [x, 288, x, 262, x + 5, 256, x + 10, 262, x + 10, 288], "#7e8bb4");
  box(c, 0, 269, W, 4, "#8d9ac2");
  hill(c, 290, 5, 100, 1, down(c, 282, H, "#eef4ff", "#a9bbe0"));
  tree(c, 592, 306, 1.18, t, true);
}

function village(c: C, t: number) {
  hill(c, 232, 24, 110, 1.4, "#52659c");
  const walls = ["#8e5b52", "#7a6a8e", "#a0785a", "#5f7d86", "#8b5f74", "#97805a"];
  box(c, 298, 156, 34, 116, "#5a5577");
  shape(c, [294, 158, 315, 92, 336, 158], "#3a3450");
  stroke(c, "#ffe27a", 2, () => { c.moveTo(315, 92); c.lineTo(315, 78); c.moveTo(310, 84); c.lineTo(320, 84); });
  dot(c, 315, 178, 9, "#ffe9b0");
  stroke(c, "#4a3a2a", 1.5, () => { c.moveTo(315, 178); c.lineTo(315, 172); c.moveTo(315, 178); c.lineTo(319, 178); });
  walls.forEach((wall, i) => house(c, 8 + i * 108, 278 + (i % 2) * 5, 78, 62 + seeded(i + 3) * 26, wall, t, i));
  hill(c, 292, 3, 130, 0, down(c, 284, H, "#eef4ff", "#9fb1d8"));
  stroke(c, "#2c3150", 1.5, () => { c.moveTo(0, 118); c.quadraticCurveTo(160, 168, 320, 122); c.quadraticCurveTo(480, 168, 640, 118); });
  for (let i = 0; i < 24; i++) {
    const x = 13 + i * 27;
    const y = 121 + 23 * Math.abs(Math.sin((x / 320) * Math.PI));
    c.globalAlpha = 0.55 + 0.45 * Math.sin(t * 3 + i * 2.1);
    glow(c, x, y + 4, 13, "255,220,130", 0.6);
    c.globalAlpha = 1;
    dot(c, x, y + 4, 3, LIGHTS[i % 5]);
  }
}

function rooftops(c: C, t: number) {
  for (let i = 0; i < 12; i++) {
    const x = i * 58 - 14;
    const y = 236 - seeded(i + 12) * 46;
    shape(c, [x, H, x, y, x + 29, y - 26, x + 58, y, x + 58, H], i % 2 ? "#34406f" : "#3d4a7c");
    c.globalAlpha = 0.6 + 0.3 * Math.sin(t + i);
    box(c, x + 22, y + 10, 10, 12, "#ffd88a", 1);
    c.globalAlpha = 1;
  }
  for (let i = 0; i < 9; i++) {
    const rise = (t * 0.14 + i / 9) % 1;
    c.globalAlpha = 0.24 * (1 - rise);
    dot(c, 72 + Math.sin(rise * 7 + i) * 9 + rise * 34, 186 - rise * 130, 8 + rise * 22, "#dfe6f7");
  }
  c.globalAlpha = 1;
  box(c, 48, 196, 46, 100, down(c, 196, 296, "#a2584a", "#5d2f35"));
  for (let y = 206; y < 290; y += 12) box(c, 48, y, 46, 1.5, "rgba(40,18,24,.4)");
  box(c, 42, 187, 58, 13, "#f1f6ff", 6);
  box(c, 0, 282, W, 80, down(c, 282, H, "#6d4152", "#3a2234"));
  for (let row = 0; row < 4; row++) {
    for (let i = -1; i < 23; i++) stroke(c, "rgba(24,12,28,.42)", 2, () => c.arc(i * 30 + (row % 2) * 15 + 15, 300 + row * 17, 15, 0, Math.PI));
  }
  c.fillStyle = "#f1f6ff";
  c.beginPath();
  c.moveTo(0, 278);
  for (let x = 0; x <= W; x += 16) c.quadraticCurveTo(x + 8, 306 + seeded(x) * 9, x + 16, 291);
  c.lineTo(W, 278);
  c.fill();
}

function fireside(c: C, p: Picture) {
  const { time: t } = p;
  const flicker = 0.85 + 0.1 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23);
  box(c, 0, 0, W, H, down(c, 0, 290, "#4a1f2c", "#74333a"));
  for (let x = 14; x < W; x += 40) box(c, x, 0, 12, 278, "rgba(255,210,160,.05)");

  // The window shows the weather outside.
  box(c, 60, 56, 128, 124, "#6b432c", 4);
  c.save();
  c.beginPath();
  c.rect(68, 64, 112, 108);
  c.clip();
  box(c, 68, 64, 112, 108, down(c, 64, 172, p.weather === "blizzard" ? "#56617f" : "#101a45", p.weather === "aurora" ? "#2a8a7a" : "#5a6ca4"));
  snow(c, p, 0.9);
  box(c, 68, 158, 112, 14, "#eef4ff", 6);
  c.restore();
  box(c, 121, 64, 6, 108, "#6b432c");
  box(c, 68, 114, 112, 6, "#6b432c");
  box(c, 52, 176, 144, 9, "#865638", 3);

  box(c, 234, 118, 182, 170, down(c, 118, 288, "#8d5a4c", "#5f3a38"));
  for (let y = 128; y < 280; y += 14) box(c, 234, y, 182, 1.5, "rgba(40,16,20,.35)");
  box(c, 266, 166, 118, 122, "#180d12", 14);
  glow(c, 325, 262, 170, "255,140,50", 0.45 * flicker);
  for (let i = 0; i < 11; i++) {
    const x = 285 + i * 8;
    const tall = (34 + 28 * Math.sin((i / 10) * Math.PI)) * (0.8 + 0.25 * Math.sin(t * 7 + i * 2.3));
    c.fillStyle = down(c, 280 - tall, 280, "rgba(255,90,30,.15)", "#ff8a2a", "#ffe07a");
    c.beginPath();
    c.moveTo(x - 9, 280);
    c.quadraticCurveTo(x - 8, 280 - tall * 0.6, x + Math.sin(t * 5 + i) * 5, 280 - tall);
    c.quadraticCurveTo(x + 9, 280 - tall * 0.5, x + 9, 280);
    c.fill();
  }
  box(c, 282, 276, 86, 9, "#4a2a1c", 4);
  box(c, 218, 108, 214, 13, "#9a6540", 3);
  ["#c33a42", "#2f8a5b", "#d9a53a"].forEach((colour, i) => {
    const x = 250 + i * 66;
    box(c, x, 121, 16, 30, colour, 3);
    box(c, x, 142, 25, 13, colour, 6);
    box(c, x - 2, 119, 20, 8, "#fbf3ec", 3);
  });
  for (const x of [240, 410]) {
    box(c, x - 4, 88, 8, 20, "#f7eede", 2);
    glow(c, x, 80, 24, "255,200,100", 0.7 * flicker);
    dot(c, x, 81, 2.6, "#ffe9a0", 5);
  }
  box(c, 0, 278, W, 82, down(c, 278, H, "#7b4b32", "#3f2420"));
  for (let y = 292; y < H; y += 17) box(c, 0, y, W, 1.5, "rgba(30,12,10,.35)");
  dot(c, 325, 324, 220, "#9b2f3c", 24);
  dot(c, 325, 324, 196, "#c5525a", 19);
  tree(c, 588, 304, 1.42, t, true);
}

function snow(c: C, p: Picture, near: number) {
  const amount = { clear: 0, aurora: 0.12, snow: 0.7, blizzard: 1 }[p.weather] * (p.calm ? 0.35 : 1);
  c.fillStyle = "#ffffff";
  for (let i = 0; i < flakes.length * amount; i++) {
    const f = flakes[i];
    if (near < 1 === f.size > 1.9) continue;
    c.globalAlpha = near * 0.9;
    c.beginPath();
    c.arc(f.x, f.y, f.size * (near < 1 ? 0.8 : 1), 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
}

// ---- Characters. Each stands on 0,0 and faces the viewer. ----

function actor(c: C, a: Actor, p: Picture) {
  const { act, since } = a;
  const t = p.calm ? 0 : p.time;
  const beat = Math.min(1, since / 1.2);
  c.save();
  c.translate(a.x, GROUND[p.place]);
  dot(c, 0, 2, 38, "rgba(20,24,60,.25)", 6);
  if (act === "hop" || act === "poked") c.translate(0, -Math.abs(Math.sin(beat * TAU)) * (act === "hop" ? 24 : 12) * (1 - beat * 0.5));
  if (act === "shiver") c.translate(Math.sin(since * 60) * 2.2 * (1 - beat), 0);
  if (act === "spin") c.scale(Math.cos(beat * TAU) || 0.01, 1);
  if (act === "laugh") c.rotate(Math.sin(since * 17) * 0.06 * (1 - beat));
  if (Math.abs(a.goal - a.x) > 6) c.rotate(Math.sin(p.time * 11) * 0.05);
  const breath = 1 + Math.sin(t * 2.1 + a.goal) * 0.012;
  c.scale(1, breath);
  const blink = Math.sin(t * 0.9 + a.goal) > 0.985 ? 0.15 : 1;
  characters[a.who](c, t, a, blink);
  c.restore();
}

function eyes(c: C, gap: number, y: number, r: number, blink: number, x = 0) {
  for (const side of [-1, 1]) {
    dot(c, x + side * gap, y, r, "#1c1822", r * blink);
    if (blink === 1) dot(c, x + side * gap - r * 0.3, y - r * 0.35, r * 0.32, "#ffffff");
  }
}
const cheeks = (c: C, gap: number, y: number, r = 5) => [-1, 1].forEach((side) => dot(c, side * gap, y, r, "rgba(255,120,120,.4)", r * 0.7));

type Drawing = (c: C, t: number, a: Actor, blink: number) => void;
const characters: Record<Character, Drawing> = {
  snowman(c, t, a, blink) {
    const sway = Math.sin(t * 1.7) * 2;
    for (const side of [-1, 1]) {
      stroke(c, "#5d3f2c", 4, () => {
        c.moveTo(side * 26, -72);
        c.lineTo(side * 58, -92 + Math.sin(t * 2.4 + side) * 5);
        c.moveTo(side * 48, -86);
        c.lineTo(side * 53, -101);
      });
    }
    ball(c, 0, -32, 36, "#ffffff", "#b9cae9");
    ball(c, sway * 0.4, -78, 27, "#ffffff", "#bccdeb");
    for (const y of [-88, -76, -64]) dot(c, sway * 0.4, y, 2.8, "#2a2632");
    ball(c, sway, -117, 21, "#ffffff", "#c3d3ee");
    box(c, sway - 22, -103, 44, 10, "#c8323e", 5);
    box(c, sway + 8, -99, 10, 27, "#c8323e", 4);
    box(c, sway + 8, -82, 10, 4, "#f0c14b");
    eyes(c, 7, -121, 3, blink, sway);
    shape(c, [sway - 2, -117, sway - 1, -111, sway + 21, -111], "#f0872f");
    stroke(c, "#2a2632", 1.8, () => c.arc(sway, -112, 8, 0.5, 2.3));
    // Clicking swaps the hat.
    if (a.pokes % 3 === 1) {
      shape(c, [sway - 20, -132, sway + 5, -176, sway + 20, -132], "#c8323e");
      box(c, sway - 23, -137, 46, 10, "#ffffff", 5);
      dot(c, sway + 6, -176, 6, "#ffffff");
    } else if (a.pokes % 3 === 2) {
      shape(c, [sway - 22, -131, sway - 25, -158, sway - 11, -145, sway, -163, sway + 11, -145, sway + 25, -158, sway + 22, -131], "#f0c14b");
    } else {
      box(c, sway - 25, -138, 50, 6, "#262231", 3);
      box(c, sway - 16, -166, 32, 30, "#322d40", 3);
      box(c, sway - 16, -145, 32, 6, "#c8323e");
    }
  },

  robin(c, t, a, blink) {
    const flying = a.act === "poked" || a.act === "spin";
    if (flying) c.translate(Math.sin(a.since * 5) * 34, -34 - Math.sin(a.since * 2.4) * 48);
    if (!flying) for (const x of [-6, 6]) stroke(c, "#8a5a34", 2.5, () => { c.moveTo(x, -10); c.lineTo(x, 0); c.lineTo(x + 5, 0); });
    shape(c, [-16, -22, -44, -30, -40, -17], "#6b4a35");
    ball(c, 0, -28, 22, "#a07a58", "#5f4230");
    ball(c, 5, -25, 16, "#ff7a45", "#d2402c");
    dot(c, 6, -13, 11, "#f4e8dc", 5);
    eyes(c, 6, -36, 2.8, blink, 7);
    shape(c, [10, -32, 24, -29, 10, -26], "#f0b03a");
    const flap = flying ? Math.sin(a.since * 44) * 0.9 : Math.sin(t * 2) * 0.06;
    c.save();
    c.translate(-9, -32);
    c.rotate(0.35 + flap);
    dot(c, -8, 5, 15, "#5a3d2b", 8);
    c.restore();
  },

  cat(c, t, a, blink) {
    stroke(c, "#2b2838", 9, () => { c.moveTo(24, -12); c.bezierCurveTo(60, -10, 48, -52, 62 + Math.sin(t * 2) * 7, -62); });
    dot(c, 0, -26, 28, "#34304a", 27);
    dot(c, 0, -20, 14, "#efe9f2", 18);
    for (const x of [-11, 11]) dot(c, x, -4, 9, "#efe9f2", 6);
    for (const side of [-1, 1]) {
      shape(c, [side * 22, -62, side * 21, -94, side * 5, -78], "#34304a");
      shape(c, [side * 18, -68, side * 18, -86, side * 9, -76], "#e59aa6");
    }
    dot(c, 0, -62, 25, "#34304a", 22);
    dot(c, 0, -53, 13, "#efe9f2", 9);
    for (const side of [-1, 1]) {
      dot(c, side * 10, -65, 6, "#c9ef6a", 6 * blink);
      dot(c, side * 10, -65, a.act ? 4.2 : 1.8, "#15121c", 5 * blink);
      for (const dy of [-2, 3]) stroke(c, "rgba(255,255,255,.7)", 1, () => { c.moveTo(side * 9, -54 + dy); c.lineTo(side * 31, -57 + dy * 2.4); });
    }
    shape(c, [-3.5, -58, 3.5, -58, 0, -54], "#e5828f");
    if (a.act === "poked" || a.act === "laugh") dot(c, 0, -49, 4, "#a03a4a", 4);
    else stroke(c, "#4a4458", 1.5, () => { c.arc(-3.5, -52, 3.5, 0, Math.PI); c.moveTo(7, -52); c.arc(3.5, -52, 3.5, 0, Math.PI); });
    box(c, -17, -43, 34, 5, "#c8323e", 2);
    dot(c, 0, -37, 4.5, "#f0c14b");
  },

  santa(c, t, a, blink) {
    for (const x of [-17, 17]) box(c, x - 14, -16, 28, 17, "#231f2b", 6);
    ball(c, 0, -52, 43, "#e8464f", "#9c1f30");
    box(c, -8, -92, 16, 82, "#fdf6f0", 4);
    box(c, -43, -50, 86, 11, "#2a2430", 3);
    box(c, -10, -53, 20, 17, "#f0c14b", 3);
    box(c, -5, -48, 10, 7, "#2a2430", 1);
    for (const side of [-1, 1]) {
      const wave = side === 1 && a.act ? -34 + Math.sin(a.since * 15) * 9 : 0;
      stroke(c, "#c9303e", 17, () => { c.moveTo(side * 34, -76); c.lineTo(side * 54, -56 + wave); });
      dot(c, side * 57, -51 + wave * 1.15, 9, "#fdf6f0");
    }
    dot(c, 0, -112, 24, "#f3c3a3", 23);
    cheeks(c, 14, -106);
    for (let i = 0; i < 7; i++) dot(c, -24 + i * 8, -96 + Math.sin((i / 6) * Math.PI) * 13, 12, "#ffffff");
    dot(c, 0, -103, 5.5, "#e89a80", 4.5);
    for (const side of [-1, 1]) dot(c, side * 8, -97, 9, "#ffffff", 5);
    if (a.act === "laugh" || a.act === "poked") dot(c, 0, -90, 6, "#8c2a35", 5);
    eyes(c, 9, -114, 2.8, blink);
    shape(c, [-25, -124, 4, -168, 34, -146 + Math.sin(t * 2) * 3, 25, -124], "#d63a45");
    box(c, -29, -132, 58, 13, "#ffffff", 6);
    dot(c, 36, -142 + Math.sin(t * 2) * 3, 8, "#ffffff");
  },

  pudding(c, t, a, blink) {
    for (const x of [-13, 13]) stroke(c, "#4a2c22", 5, () => { c.moveTo(x, -14); c.lineTo(x, -2); c.lineTo(x + Math.sign(x) * 7, -2); });
    // Clicking sets light to the brandy.
    if (a.pokes % 2) {
      glow(c, 0, -76, 64, "90,150,255", 0.6);
      for (let i = 0; i < 7; i++) {
        const x = -27 + i * 9;
        const tall = 22 + Math.sin(t * 9 + i * 2) * 8;
        shape(c, [x - 7, -66, x + Math.sin(t * 6 + i) * 4, -72 - tall, x + 7, -66], i % 2 ? "rgba(110,170,255,.8)" : "rgba(190,150,255,.75)");
      }
    }
    ball(c, 0, -44, 36, "#8a5236", "#3d2018");
    for (let i = 0; i < 12; i++) dot(c, (seeded(i + 60) - 0.5) * 54, -18 - seeded(i + 70) * 26, 2.4, i % 3 ? "#2a1510" : "#c98a3a");
    c.fillStyle = "#fff4dc";
    c.beginPath();
    c.arc(0, -44, 36.5, Math.PI * 1.04, -Math.PI * 0.04);
    for (let i = 0; i < 6; i++) c.quadraticCurveTo(30 - i * 12, -36 + (i % 2) * 15, 24 - i * 12, -46);
    c.fill();
    for (const side of [-1, 1]) dot(c, side * 10, -85, 11, "#2f8a5b", 5);
    for (const x of [-4, 4, 0]) dot(c, x, x ? -84 : -90, 4.5, "#d8323e");
    eyes(c, 10, -40, 3.6, blink);
    cheeks(c, 18, -32, 4);
    stroke(c, "#fff4dc", 2.4, () => c.arc(0, -34, 7, 0.3, Math.PI - 0.3));
  },

  "mince-pie"(c, t, a) {
    box(c, -30, -34, 60, 7, "#8a5a3a", 3);
    for (const x of [-22, 22]) box(c, x - 3, -28, 6, 28, "#6d452c", 2);
    dot(c, 0, -36, 25, "#f4f1ea", 6);
    // Each click takes a bite. The fourth brings a new pie.
    const bites = a.pokes % 4;
    if (bites === 3) {
      for (let i = 0; i < 9; i++) dot(c, -17 + seeded(i) * 34, -39 + seeded(i + 9) * 4, 1.5, "#c98a45");
      return;
    }
    c.save();
    c.beginPath();
    c.rect(-40, -90, 80, 62);
    for (let b = 0; b < bites; b++) for (let i = 0; i < 3; i++) c.arc(24 - b * 15 - (i % 2) * 5, -61 + i * 9, 8, 0, TAU);
    c.clip("evenodd");
    shape(c, [-21, -52, 21, -52, 15, -36, -15, -36], down(c, -52, -36, "#e0a25a", "#a86a32"));
    dot(c, 0, -53, 24, "#e9b46c", 8);
    dot(c, 0, -55, 18, "#f6cf8d", 5);
    for (let i = 0; i < 5; i++) shape(c, [Math.sin((i * TAU) / 5) * 8, -55 + Math.cos((i * TAU) / 5) * 3, Math.sin((i * TAU) / 5 + 0.6) * 3.4, -55 + Math.cos((i * TAU) / 5 + 0.6) * 1.4, 0, -55], "#c98a45");
    c.restore();
    for (let i = 0; i < 3; i++) {
      const rise = (t * 0.35 + i / 3) % 1;
      c.globalAlpha = 0.4 * Math.sin(rise * Math.PI);
      stroke(c, "#ffffff", 2.4, () => { c.moveTo(-9 + i * 9, -62 - rise * 20); c.quadraticCurveTo(-4 + i * 9, -68 - rise * 20, -9 + i * 9, -75 - rise * 20); });
    }
    c.globalAlpha = 1;
  },
};
