import type { PublicQuiz } from "../lib/quiz";
import type { QuizResult } from "../lib/score";
import { CRACKER, HAT } from "./drawings";
import { callTool, drawing, el, errorBox, restore, save, sayButton, shareContext, show } from "./host";

/** The multiple-choice panel, used by the crackers and the exam. */
type State = { quizId: string; pulled: boolean; step: number; answers: Record<string, string>; result: QuizResult | null };

let quiz: PublicQuiz;
let state: State;
let busy = false;
let error = "";

const fresh = (): State => ({ quizId: quiz.quizId, pulled: !quiz.cracker, step: 0, answers: {}, result: null });
const answerList = () => Object.entries(state.answers).map(([questionId, optionId]) => ({ questionId, optionId }));

export function openQuiz(next: PublicQuiz, saved = restore<State>()) {
  quiz = next;
  state = saved?.quizId === next.quizId ? saved : fresh();
  render(false);
}

// ---- Conversation context ----

/** Each update replaces the last one, so this always describes the whole quiz so far. */
function contextText(): string {
  const { answers, result } = state;
  const lines = quiz.questions.flatMap((q, i) => {
    const picked = q.options.find((o) => o.id === answers[q.id]);
    return picked ? [`${i + 1}. ${q.prompt} User answered: "${picked.text}" (${q.id}: ${picked.id})`] : [];
  });
  const status = result
    ? `The user completed "${quiz.title}". Score: ${result.score}/${result.maxScore}. ${quiz.cracker ? "Paper hat" : "Verdict"}: ${result.verdict}. Insight: ${result.insight}`
    : `The user is taking "${quiz.title}" in the panel and has answered ${lines.length} of ${quiz.questions.length} questions. The answers have not been checked yet.`;
  const checked = result?.review.map((r, i) => `${i + 1}. ${r.correct ? "Correct" : "Wrong"}. Correct answer: "${r.correctAnswer}". ${r.comment}`);
  return [status, "", "Answers:", ...(lines.length ? lines : ["None yet."]), ...(checked ? ["", "Marking:", ...checked] : [])].join("\n");
}

function share() {
  save(state);
  void shareContext({ text: contextText(), data: { quizId: quiz.quizId, answers: answerList(), result: state.result } });
}

// ---- Actions ----

function update(change: Partial<State>) {
  state = { ...state, ...change };
  error = "";
  render();
}

async function run(action: () => Promise<void>) {
  if (busy) return;
  busy = true;
  error = "";
  render(false);
  try {
    await action();
  } catch (e) {
    error = (e as Error).message;
  }
  busy = false;
  render();
}

const submit = () =>
  run(async () => {
    const result = await callTool<QuizResult>(
      "submit_quiz",
      { quizId: quiz.quizId, answers: answerList() },
      "The answers could not be checked. They are still here, so try again.",
    );
    state = { ...state, result };
    share();
  });

const NEXT: Record<string, string> = { grotto: "snowed-in", "snowed-in": "dinner-table", "dinner-table": "grotto" };

const another = () =>
  run(async () => {
    quiz = await callTool<PublicQuiz>("pull_cracker", { cracker: NEXT[quiz.cracker!] }, "The next cracker did not arrive. Try again.");
    state = fresh();
    share();
  });

function restart() {
  state = fresh();
  render();
  share();
}

// ---- Rendering ----

function render(moveFocus = true) {
  const view = state.result ? resultView(state.result) : state.pulled ? questionView() : crackerView();
  show(quiz.cracker ? "cracker" : "exam", view, moveFocus);
}

function crackerView(): Node[] {
  const art = drawing(CRACKER, "cracker-art");
  const pull = el("button", { type: "button", className: "main", textContent: "Pull the cracker" });
  pull.onclick = () => {
    pull.disabled = true;
    pull.textContent = "BANG!";
    art.classList.add("pulled");
    setTimeout(() => update({ pulled: true }), 900);
  };
  return [
    el(
      "section",
      { className: "centre" },
      art,
      el("h2", { tabIndex: -1 }, quiz.title),
      el("p", { className: "note" }, "Five traditional jokes. Guess the real punchlines to win a paper hat."),
      el("div", { className: "actions centred" }, pull),
    ),
  ];
}

function questionView(): Node[] {
  const { step, answers } = state;
  const total = quiz.questions.length;
  const question = quiz.questions[step];
  const last = step === total - 1;

  const next = el("button", {
    type: "button",
    className: "main",
    textContent: busy ? "Checking…" : last ? (quiz.cracker ? "Get my paper hat" : "Check my answers") : "Next",
    disabled: busy || !answers[question.id],
    onclick: () => (last ? void submit() : update({ step: step + 1 })),
  });

  const options = el("fieldset", { disabled: busy });
  options.setAttribute("aria-labelledby", "question");
  for (const option of question.options) {
    const input = el("input", { type: "radio", name: question.id, value: option.id, checked: answers[question.id] === option.id });
    input.onchange = () => {
      state = { ...state, answers: { ...state.answers, [question.id]: option.id } };
      next.disabled = false;
      share();
    };
    options.append(el("label", { className: "option" }, input, option.text));
  }

  const actions = el("div", { className: "actions" });
  if (step > 0) {
    actions.append(el("button", { type: "button", textContent: "Back", disabled: busy, onclick: () => update({ step: step - 1 }) }));
  }
  actions.append(next);

  const progress = el("progress", { max: total, value: step + 1 });
  progress.setAttribute("aria-hidden", "true");
  return [
    el("div", { className: "top" }, el("h1", {}, quiz.title), el("span", {}, `${quiz.cracker ? "Joke" : "Question"} ${step + 1} of ${total}`)),
    progress,
    el("h2", { id: "question", tabIndex: -1 }, question.prompt),
    options,
    ...(error ? [errorBox(error)] : []),
    actions,
  ];
}

function resultView(r: QuizResult): Node[] {
  const review = el("ol");
  for (const item of r.review) {
    review.append(
      el(
        "li",
        {},
        el("h3", {}, item.prompt),
        el("p", {}, el("b", {}, item.correct ? "Correct: " : "Wrong: "), item.yourAnswer),
        el("p", {}, item.comment),
      ),
    );
  }
  const score = el("p", { className: "score" }, String(r.score), el("small", {}, ` out of ${r.maxScore}`));
  const actions = el("div", { className: "actions" });
  if (quiz.cracker) {
    actions.append(
      el("button", { type: "button", textContent: busy ? "Fetching…" : "Pull another", disabled: busy, onclick: () => void another() }),
      sayButton("Choose my specialist subject", "I want to choose my specialist subject.", "main"),
    );
  } else {
    actions.append(el("button", { type: "button", textContent: "Play again", onclick: restart }));
  }
  return [
    el(
      "section",
      { className: "result" },
      ...(quiz.cracker ? [drawing(HAT, `hat hat-${r.score === 5 ? "gold" : r.score >= 2 ? "green" : "plain"}`)] : []),
      score,
      el("h2", { tabIndex: -1 }, r.verdict),
      el("p", {}, r.insight),
    ),
    el("details", {}, el("summary", {}, quiz.cracker ? "See the punchlines" : "See the answers"), review),
    ...(error ? [errorBox(error)] : []),
    actions,
  ];
}
