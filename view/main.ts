import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables, type McpUiHostContext } from "@modelcontextprotocol/ext-apps";
import type { PublicQuiz } from "../lib/quiz";
import type { QuizResult } from "../lib/score";
import "./style.css";

type Saved = { quizId: string; step: number; answers: Record<string, string>; result: QuizResult | null };

/** ChatGPT's own per-panel storage. Other hosts do not have it, and the quiz works without it. */
type ChatGptHost = {
  widgetState?: { privateContent?: Saved } | null;
  setWidgetState?: (state: { modelContent: null; privateContent: Saved; imageIds: string[] }) => unknown;
};
const chatGpt = () => (window as { openai?: ChatGptHost }).openai;

const root = document.getElementById("app")!;
const app = new App({ name: "quiz-panel", version: "1.0.0" });

let quiz: PublicQuiz | null = null;
let step = 0;
let answers: Record<string, string> = {};
let result: QuizResult | null = null;
let submitting = false;
let error = "";

// ---- Conversation context ----

/** Each update replaces the last one, so this always describes the whole quiz so far. */
function contextText(): string {
  if (!quiz) return "";
  const lines = quiz.questions.flatMap((q, i) => {
    const picked = q.options.find((o) => o.id === answers[q.id]);
    return picked ? [`${i + 1}. ${q.prompt} User answered: "${picked.text}" (${q.id}: ${picked.id})`] : [];
  });
  const state = result
    ? `The user completed "${quiz.title}". Score: ${result.score}/${result.maxScore}. Verdict: ${result.verdict}. Insight: ${result.insight}`
    : `The user is taking "${quiz.title}" in the panel and has answered ${lines.length} of ${quiz.questions.length} questions. The answers have not been checked yet.`;
  const checked = result?.review.map((r, i) => `${i + 1}. ${r.correct ? "Correct" : "Wrong"}. Correct answer: "${r.correctAnswer}". ${r.comment}`);
  return [state, "", "Answers:", ...(lines.length ? lines : ["None yet."]), ...(checked ? ["", "Marking:", ...checked] : [])].join("\n");
}

let sending = false;
let resend = false;

/** Sends one update at a time, so an older one can never arrive last. */
async function shareProgress() {
  if (!quiz) return;
  chatGpt()?.setWidgetState?.({ modelContent: null, privateContent: { quizId: quiz.quizId, step, answers, result }, imageIds: [] });
  if (sending) {
    resend = true;
    return;
  }
  sending = true;
  do {
    resend = false;
    try {
      await app.updateModelContext({
        content: [{ type: "text", text: contextText() }],
        structuredContent: { quizId: quiz.quizId, answers: answerList(), result },
      });
    } catch (e) {
      // The quiz still works; the assistant just cannot see progress.
      console.warn("Could not share quiz progress with the conversation", e);
    }
  } while (resend);
  sending = false;
}

const answerList = () => Object.entries(answers).map(([questionId, optionId]) => ({ questionId, optionId }));

// ---- Actions ----

function load(next: PublicQuiz) {
  const saved = chatGpt()?.widgetState?.privateContent;
  quiz = next;
  if (saved?.quizId === next.quizId) {
    ({ step, answers, result } = saved);
  }
  render(false);
}

function goTo(next: number) {
  step = next;
  error = "";
  render();
}

async function submit() {
  if (!quiz || submitting) return;
  submitting = true;
  error = "";
  render(false);
  try {
    const response = await app.callServerTool({ name: "submit_quiz", arguments: { quizId: quiz.quizId, answers: answerList() } });
    if (response.isError || !response.structuredContent) {
      const text = response.content?.find((c) => c.type === "text");
      error = text?.type === "text" ? text.text : "The answers could not be checked. Try again.";
    } else {
      result = response.structuredContent as QuizResult;
    }
  } catch (e) {
    console.error(e);
    error = "The answers could not be checked. They are still here, so try again.";
  }
  submitting = false;
  render();
  if (result) void shareProgress();
}

function restart() {
  step = 0;
  answers = {};
  result = null;
  error = "";
  render();
  void shareProgress();
}

// ---- Rendering ----

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** `moveFocus` puts screen reader and keyboard users at the start of the new step. */
function render(moveFocus = true) {
  if (!quiz) return;
  root.replaceChildren(...(result ? resultView(result) : questionView(quiz)));
  if (moveFocus) root.querySelector("h2")?.focus({ preventScroll: true });
}

function questionView(quiz: PublicQuiz): Node[] {
  const total = quiz.questions.length;
  const question = quiz.questions[step];
  const last = step === total - 1;

  const next = el("button", {
    type: "button",
    className: "main",
    textContent: submitting ? "Checking…" : last ? "Check my answers" : "Next",
    disabled: submitting || !answers[question.id],
    onclick: () => (last ? void submit() : goTo(step + 1)),
  });

  const heading = el("h2", { id: "question", tabIndex: -1 }, question.prompt);
  const options = el("fieldset", { disabled: submitting });
  options.setAttribute("aria-labelledby", "question");
  for (const option of question.options) {
    const input = el("input", { type: "radio", name: question.id, value: option.id, checked: answers[question.id] === option.id });
    input.onchange = () => {
      answers = { ...answers, [question.id]: option.id };
      next.disabled = false;
      void shareProgress();
    };
    options.append(el("label", {}, input, option.text));
  }

  const actions = el("div", { className: "actions" });
  if (step > 0) {
    actions.append(el("button", { type: "button", textContent: "Back", disabled: submitting, onclick: () => goTo(step - 1) }));
  }
  actions.append(next);

  const progress = el("progress", { max: total, value: step + 1 });
  progress.setAttribute("aria-hidden", "true");
  const nodes: Node[] = [
    el("div", { className: "top" }, el("h1", {}, quiz.title), el("span", {}, `Question ${step + 1} of ${total}`)),
    progress,
    heading,
    options,
  ];
  if (error) {
    const box = el("p", { className: "error" }, error);
    box.setAttribute("role", "alert");
    nodes.push(box);
  }
  return [...nodes, actions];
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
  return [
    el(
      "section",
      { className: "result" },
      el("p", { className: "score" }, String(r.score), el("small", {}, ` out of ${r.maxScore}`)),
      el("h2", { tabIndex: -1 }, r.verdict),
      el("p", {}, r.insight),
    ),
    el("details", {}, el("summary", {}, "See the answers"), review),
    el("div", { className: "actions" }, el("button", { type: "button", textContent: "Play again", onclick: restart })),
  ];
}

// ---- Host connection ----

function applyHost(context: McpUiHostContext) {
  if (context.theme) applyDocumentTheme(context.theme);
  if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
  if (context.styles?.css?.fonts) applyHostFonts(context.styles.css.fonts);
}

app.ontoolresult = (toolResult) => {
  const data = toolResult.structuredContent as PublicQuiz | undefined;
  if (data?.questions?.length) load(data);
  else root.replaceChildren(el("p", { className: "error" }, "The quiz did not load. Ask the assistant to start it again."));
};
app.onhostcontextchanged = applyHost;
app.onerror = console.error;

await app.connect();
const context = app.getHostContext();
if (context) applyHost(context);
