import { mark, type Card, type Deck, type Mark, type RoundResult } from "../lib/specialist";
import { callTool, el, errorBox, restore, save, sayButton, shareContext, show } from "./host";

/** Specialist Subject. One question shows a sample card; a full set shows the chair, the round and the scoreboard. */
type Board = { name: string; score: number; passes: number }[];
type Phase = "lobby" | "round" | "marking" | "result";
type State = {
  /** Identifies the deck, so saved progress is never applied to a different quiz. */
  key: string;
  phase: Phase;
  contender: string;
  clock: boolean;
  /** When the clock runs out, in milliseconds since 1970. */
  endsAt: number | null;
  answers: (string | null)[];
  /** When the answer now on screen was given, or null while a question is open. The clock stops here. */
  shownAt: number | null;
  result: RoundResult | null;
  board: Board;
};

const SECONDS_PER_QUESTION = 20;

let deck: Deck;
let state: State;
let error = "";
let ticker: ReturnType<typeof setInterval> | undefined;

const seconds = () => deck.questions.length * SECONDS_PER_QUESTION;
const timeLeft = () =>
  state.endsAt === null ? Infinity : Math.max(0, Math.ceil((state.endsAt - (state.shownAt ?? Date.now())) / 1000));

export function openDeck(next: Deck) {
  deck = next;
  const key = JSON.stringify(next.questions.map((q) => q.question));
  const saved = restore<State>();
  state =
    saved?.key === key
      ? { ...saved, phase: saved.phase === "marking" ? "round" : saved.phase }
      : { key, phase: "lobby", contender: "", clock: next.seriousness >= 3, endsAt: null, answers: [], shownAt: null, result: null, board: [] };
  render(false);
}

function update(change: Partial<State>, moveFocus = true) {
  state = { ...state, ...change };
  error = "";
  save(state);
  render(moveFocus);
}

// ---- Conversation context ----

/** Each update replaces the last one, so this always describes the whole round so far. */
function share() {
  const { result, board } = state;
  const who = state.contender || "The contender";
  const text = result
    ? [
        `${result.message} Verdict: ${result.verdict}. ${result.insight}`,
        "The panel has shown this result. You are the question master: if an answer is disputed, judge it.",
        ...result.review.map(
          (r, i) => `${i + 1}. ${r.question} ${r.mark === "pass" ? "Passed." : `Answered "${r.yourAnswer}": ${r.mark}.`} Correct answer: "${r.correctAnswer}".`,
        ),
        ...(board.length > 1 ? ["", "Scoreboard:", ...board.map((b) => `${b.name}: ${b.score}, ${b.passes} passed`)] : []),
      ].join("\n")
    : [
        `${who} is in the chair, answering on "${deck.subject}" in the panel. ${state.answers.length} of ${deck.questions.length} questions done. Do not give away any answers.`,
        ...state.answers.map((a, i) => `${i + 1}. ${a === null ? "Passed." : `Answered "${a}": ${mark(deck.questions[i], a)}.`}`),
      ].join("\n");
  void shareContext({ text, data: { subject: deck.subject, contender: state.contender, answers: state.answers, result, board } });
}

// ---- The round ----

function sitDown() {
  update({ phase: "round", answers: [], shownAt: null, result: null, endsAt: state.clock ? Date.now() + seconds() * 1000 : null });
  share();
}

function answer(given: string | null) {
  const text = given?.trim() || null;
  update({ answers: [...state.answers, text], shownAt: Date.now() });
  share();
}

/** Once the clock has run out, the question on screen is the last one. */
function nextQuestion() {
  const done = state.answers.length === deck.questions.length;
  if (done || timeLeft() === 0) return void finish();
  const paused = Date.now() - (state.shownAt ?? Date.now());
  update({ shownAt: null, endsAt: state.endsAt && state.endsAt + paused });
}

async function finish() {
  const answers = deck.questions.map((_, i) => state.answers[i] ?? null);
  update({ phase: "marking" }, false);
  const { subject, difficulty, seriousness, questions } = deck;
  try {
    const result = await callTool<RoundResult>(
      "finish_round",
      { subject, difficulty, seriousness, questions, answers, contender: state.contender },
      "The round could not be marked. The answers are still here, so try again.",
    );
    const entry = { name: state.contender || `Contender ${state.board.length + 1}`, score: result.score, passes: result.passes };
    // Fewer passes wins a tie.
    const board = [...state.board, entry].sort((a, b) => b.score - a.score || a.passes - b.passes);
    update({ phase: "result", result, board });
    share();
  } catch (e) {
    state = { ...state, phase: "round" };
    error = (e as Error).message;
    render();
  }
}

// ---- Rendering ----

function render(moveFocus = true) {
  clearInterval(ticker);
  if (deck.stage === "sample") return show("studio", sampleView(), false);
  if (state.phase === "lobby") return show("studio", lobbyView(), moveFocus);
  if (state.phase === "result" && state.result) return show("studio", resultView(state.result), moveFocus);
  show("studio", state.phase === "round" && state.shownAt === null ? questionView() : reactionView(), moveFocus);
}

const tag = () => `${deck.difficulty[0].toUpperCase()}${deck.difficulty.slice(1)} · Seriousness ${deck.seriousness} of 5`;

/** The answer stays hidden until someone turns the card. */
function faceDown(card: Card): HTMLElement {
  return el(
    "details",
    { className: "answer" },
    el("summary", {}, "Turn over the answer"),
    el("p", { className: "big" }, card.answer),
    ...(card.fact ? [el("p", { className: "note" }, card.fact)] : []),
  );
}

function sampleView(): Node[] {
  return [
    el("div", { className: "top" }, el("h1", {}, deck.subject), el("span", {}, tag())),
    ...deck.questions.flatMap((card) => [el("h2", { tabIndex: -1 }, card.question), faceDown(card)]),
    el("p", { className: "note ask" }, "How is that? Pick one, or tell the question master in your own words."),
    el(
      "div",
      { className: "chips" },
      sayButton("Spot on, write the rest", "That question is spot on. Write the rest.", "main"),
      sayButton("Harder", "Make the questions harder."),
      sayButton("Easier", "Make the questions easier."),
      sayButton("Sillier", "Make the questions sillier."),
      sayButton("More serious", "Make the questions more serious."),
    ),
  ];
}

function lobbyView(): Node[] {
  const name = el("input", { type: "text", id: "name", value: state.contender, maxLength: 40, autocomplete: "off", placeholder: "Optional" });
  const clock = el("input", { type: "checkbox", checked: state.clock });
  const form = el(
    "form",
    {},
    el("label", { className: "field", htmlFor: "name" }, "Who is in the chair?", name),
    el("label", { className: "check" }, clock, `Use the clock (${seconds()} seconds)`),
    el("div", { className: "actions" }, el("button", { type: "submit", className: "main", textContent: "Sit in the chair" })),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    state = { ...state, contender: name.value.trim(), clock: clock.checked };
    sitDown();
  };
  const cards = el("ol");
  for (const card of deck.questions) cards.append(el("li", {}, el("h3", {}, card.question), faceDown(card)));
  return [
    el("p", { className: "eyebrow" }, "Tonight's specialist subject"),
    el("h2", { tabIndex: -1, className: "title" }, deck.subject),
    el("p", { className: "note" }, `${deck.questions.length} questions · ${tag()}`),
    ...(state.board.length ? [boardView()] : []),
    form,
    el("details", {}, el("summary", {}, "Question master only: check the cards"), cards),
  ];
}

function topBar(index: number): HTMLElement {
  const clock = el("span", { className: "clock" });
  const tick = () => {
    const left = timeLeft();
    clock.textContent = left === Infinity ? "No clock" : left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Time! Finish this one";
    clock.classList.toggle("late", left <= 10);
  };
  tick();
  if (state.endsAt !== null && state.shownAt === null) ticker = setInterval(tick, 250);
  return el("div", { className: "top" }, el("h1", {}, `Question ${index + 1} of ${deck.questions.length}`), clock);
}

function questionView(): Node[] {
  const index = state.answers.length;
  const input = el("input", { type: "text", id: "answer", autocomplete: "off", spellcheck: false, maxLength: 200, enterKeyHint: "go" });
  input.dataset.focus = "";
  input.setAttribute("aria-labelledby", "question");
  const form = el(
    "form",
    {},
    input,
    el(
      "div",
      { className: "actions" },
      el("button", { type: "button", textContent: "Pass", onclick: () => answer(null) }),
      el("button", { type: "submit", className: "main", textContent: "Answer" }),
    ),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    if (input.value.trim()) answer(input.value);
  };
  return [topBar(index), el("h2", { id: "question", className: "asked" }, deck.questions[index].question), form];
}

const REACTION: Record<Mark, string> = { correct: "Correct", wrong: "No", pass: "Pass" };

function reactionView(): Node[] {
  const index = state.answers.length - 1;
  const card = deck.questions[index];
  const verdict = mark(card, state.answers[index]);
  const marking = state.phase === "marking";
  const last = state.answers.length === deck.questions.length || timeLeft() === 0;
  const next = el("button", {
    type: "button",
    className: "main",
    textContent: marking ? "Marking…" : error ? "Try again" : last ? "See the verdict" : "Next question",
    disabled: marking,
    onclick: nextQuestion,
  });
  next.dataset.focus = "";
  const line =
    verdict === "pass" ? "You will get the answer at the end." : verdict === "wrong" ? `It was ${card.answer}.` : card.fact || "One point.";
  const box = el("div", { className: `reaction ${verdict}` }, el("p", { className: "big" }, REACTION[verdict]), el("p", {}, line));
  box.setAttribute("role", "status");
  return [
    topBar(index),
    el("h2", { className: "asked", tabIndex: -1 }, card.question),
    box,
    ...(error ? [errorBox(error)] : []),
    el("div", { className: "actions" }, next),
  ];
}

function boardView(): HTMLElement {
  const rows = state.board.map((b) =>
    el("tr", {}, el("td", {}, b.name), el("td", {}, `${b.score} out of ${deck.questions.length}`), el("td", {}, `${b.passes} passed`)),
  );
  return el("table", {}, el("caption", {}, "Scoreboard"), el("tbody", {}, ...rows));
}

const MARKED: Record<Mark, string> = { correct: "Correct: ", wrong: "Wrong: ", pass: "" };

function resultView(r: RoundResult): Node[] {
  const review = el("ol");
  for (const item of r.review) {
    review.append(
      el(
        "li",
        {},
        el("h3", {}, item.question),
        el("p", {}, el("b", {}, MARKED[item.mark]), item.mark === "pass" ? "Passed" : item.yourAnswer),
        el("p", {}, item.mark === "correct" ? item.fact : `The answer is ${item.correctAnswer}. ${item.fact}`),
      ),
    );
  }
  const passes = r.passes ? `, ${r.passes} passed` : "";
  return [
    el(
      "section",
      { className: "result" },
      ...(r.contender ? [el("p", { className: "eyebrow" }, r.contender)] : []),
      el("p", { className: "score" }, String(r.score), el("small", {}, ` out of ${r.maxScore}${passes}`)),
      el("h2", { tabIndex: -1 }, r.verdict),
      el("p", {}, r.insight),
    ),
    ...(state.board.length > 1 ? [boardView()] : []),
    el("details", {}, el("summary", {}, "See the answers"), review),
    el(
      "div",
      { className: "actions" },
      sayButton("Same subject, harder", `Give me a harder round on ${deck.subject}.`),
      el("button", {
        type: "button",
        className: "main",
        textContent: "Next contender",
        onclick: () => update({ phase: "lobby", contender: "", answers: [], shownAt: null, result: null }),
      }),
    ),
    el("p", { className: "note ask" }, "Robbed of a point? Appeal to the question master in the chat."),
  ];
}
