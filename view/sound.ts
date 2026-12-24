import type { Character } from "../lib/film";

/** Every sound is made here, so there are no audio files. Browsers allow sound only after the user clicks something. */
let audio: AudioContext | undefined;
let master: GainNode;
let wind: GainNode;
let muted = false;
let nextNote = 0;
let note = 0;

// Deck the Halls (traditional), first two phrases. Frequency in Hz, length in quarter notes.
const G = 392, F = 349.2, E = 329.6, D = 293.7, C = 261.6, B = 246.9;
const FA_LA: [number, number][] = [[D, 0.5], [E, 0.5], [F, 0.5], [D, 0.5], [E, 1.5], [D, 0.5], [C, 1], [B, 1], [C, 2]];
const VERSE: [number, number][] = [[G, 1.5], [F, 0.5], [E, 1], [D, 1], [C, 1], [D, 1], [E, 1], [C, 1], ...FA_LA];
const TUNE: [number, number][] = [...VERSE, ...VERSE, [0, 4]];
const BEAT = 0.46;

/** Call from a click. */
export function startSound() {
  if (!audio) {
    audio = new AudioContext();
    master = audio.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(audio.destination);

    const hiss = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = new AudioBufferSourceNode(audio, { buffer: hiss, loop: true });
    const filter = new BiquadFilterNode(audio, { type: "bandpass", frequency: 480, Q: 0.7 });
    wind = new GainNode(audio, { gain: 0 });
    source.connect(filter).connect(wind).connect(master);
    source.start();
  }
  void audio.resume();
}

export function setMuted(value: boolean) {
  muted = value;
  if (audio) master.gain.setTargetAtTime(muted ? 0 : 0.5, audio.currentTime, 0.05);
}
export const isMuted = () => muted;
export const soundState = () => (!audio ? "not started" : muted ? "muted" : audio.state);
export const pauseSound = () => void audio?.suspend();

function bell(frequency: number, at: number, length: number, volume: number, type: OscillatorType = "sine") {
  if (!audio) return;
  for (const [ratio, share] of [[1, 1], [2, 0.35], [4.1, 0.12]]) {
    const tone = new OscillatorNode(audio, { frequency: frequency * ratio, type });
    const fade = new GainNode(audio, { gain: 0 });
    fade.gain.setValueAtTime(0, at);
    fade.gain.linearRampToValueAtTime(volume * share, at + 0.008);
    fade.gain.exponentialRampToValueAtTime(0.0001, at + length);
    tone.connect(fade).connect(master);
    tone.start(at);
    tone.stop(at + length);
  }
}

/** Call on every frame: queues the tune slightly ahead, and matches the wind to the weather. */
export function keepPlaying(windiness: number) {
  if (!audio || audio.state !== "running") return;
  wind.gain.setTargetAtTime(windiness * 0.35, audio.currentTime, 0.6);
  if (nextNote < audio.currentTime) nextNote = audio.currentTime + 0.05;
  while (nextNote < audio.currentTime + 0.25) {
    const [frequency, beats] = TUNE[note];
    if (frequency) bell(frequency * 2, nextNote, 1.3, 0.09);
    nextNote += beats * BEAT;
    note = (note + 1) % TUNE.length;
  }
}

const VOICES: Record<Character | "sky", { notes: number[]; type?: OscillatorType }> = {
  snowman: { notes: [392, 523] },
  robin: { notes: [2093, 2637, 2349, 3136] },
  cat: { notes: [880, 660], type: "triangle" },
  santa: { notes: [196, 165, 147], type: "triangle" },
  pudding: { notes: [262, 330, 392] },
  "mince-pie": { notes: [140, 120], type: "square" },
  sky: { notes: [1568, 2093, 2637] },
};
export function voice(who: Character | "sky") {
  if (!audio) return;
  const { notes, type } = VOICES[who];
  notes.forEach((frequency, i) => bell(frequency, audio!.currentTime + i * 0.09, 0.35, 0.12, type));
}
