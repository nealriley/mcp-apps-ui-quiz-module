import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { VIEW_HTML } from "./generated/view";
import { CRACKER_NAMES, CRACKERS } from "./crackers";
import { checkScenes, LAST_MINCE_PIE, MAX_SCENES, sceneSchema, type Film } from "./film";
import { FILM_HTML } from "./generated/film";
import { questionMasterGuide } from "./guide";
import { EXAM, publicQuiz, type PublicQuiz, type Quiz } from "./quiz";
import { scoreQuiz, SubmissionError } from "./score";
import { checkCards, DIFFICULTIES, MAX_ROUND, MIN_ROUND, scoreRound, type Deck } from "./specialist";

/** Hosts cache the UI by URI. Raise the version when the UI changes in a breaking way. */
export const VIEW_URI = "ui://quiz/v2/app.html";
export const FILM_URI = "ui://film/v1/app.html";

const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const securitySchemes = [{ type: "noauth" }];

const quizSchema = z.object({
  kind: z.literal("quiz"),
  quizId: z.string(),
  title: z.string(),
  cracker: z.string().optional(),
  questions: z.array(
    z.object({
      id: z.string(),
      prompt: z.string(),
      options: z.array(z.object({ id: z.string(), text: z.string() })),
    }),
  ),
});

const resultSchema = z.object({
  status: z.literal("completed"),
  message: z.string(),
  score: z.number().int(),
  maxScore: z.number().int(),
  verdict: z.string(),
  insight: z.string(),
  review: z.array(
    z.object({
      questionId: z.string(),
      prompt: z.string(),
      yourAnswer: z.string(),
      correctAnswer: z.string(),
      correct: z.boolean(),
      comment: z.string(),
    }),
  ),
});

const brief = {
  subject: z.string().trim().min(1).max(120).describe("The specialist subject, as narrow as the user made it"),
  difficulty: z.enum(DIFFICULTIES),
  seriousness: z.number().int().min(1).max(5).describe("1 is paper hats, 5 is black leather chair"),
};

const cardSchema = z.object({
  question: z.string().trim().min(5).max(300),
  answer: z.string().trim().min(1).max(100).describe("One short, true, unambiguous answer"),
  accept: z.array(z.string().trim().max(100)).max(20).default([]).describe("Every other wording that deserves the point"),
  fact: z.string().trim().max(300).default("").describe("One sentence shown after the answer"),
});

const roundSchema = z.object({
  status: z.literal("completed"),
  message: z.string(),
  contender: z.string(),
  score: z.number().int(),
  maxScore: z.number().int(),
  passes: z.number().int(),
  verdict: z.string(),
  insight: z.string(),
  review: z.array(
    z.object({
      question: z.string(),
      yourAnswer: z.string(),
      correctAnswer: z.string(),
      mark: z.enum(["correct", "wrong", "pass"]),
      fact: z.string(),
    }),
  ),
});

const say = (text: string) => [{ type: "text" as const, text }];
const problem = (text: string) => ({ isError: true, content: say(text) });

/** `invoking` and `invoked` are the status lines ChatGPT shows. */
const panelMeta = (invoking: string, invoked: string, resourceUri = VIEW_URI) => ({
  ui: { resourceUri },
  securitySchemes,
  "openai/toolInvocation/invoking": invoking,
  "openai/toolInvocation/invoked": invoked,
});

/** The questions are repeated as text because some apps do not pass structured data to the model. */
const asText = ({ quizId, questions }: PublicQuiz) =>
  [`quizId: ${quizId}`, ...questions.map((q) => `${q.id}. ${q.prompt}\n${q.options.map((o) => `  ${o.id}) ${o.text}`).join("\n")}`)].join("\n");

const opened = (quiz: Quiz) => {
  const shown = publicQuiz(quiz);
  return {
    structuredContent: shown,
    content: say(
      `"${quiz.title}" is open in its panel. Let the user answer there: do not repeat the questions, hint at answers or submit for them. Only if you know that no panel can be shown, ask these questions one at a time in chat, then call submit_quiz.\n\n${asText(shown)}`,
    ),
  };
};

export function registerTools(server: McpServer) {
  registerQuizzes(server);
  registerSpecialistSubject(server);
  registerFilm(server);

  // The UI is one self-contained file, so it needs no outside domains.
  const ui = { csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true };
  registerAppResource(
    server,
    "Quiz panel",
    VIEW_URI,
    { description: "Crackers, quizzes and the Specialist Subject chair", _meta: { ui } },
    async () => ({ contents: [{ uri: VIEW_URI, mimeType: RESOURCE_MIME_TYPE, text: VIEW_HTML, _meta: { ui } }] }),
  );
}

function registerQuizzes(server: McpServer) {
  registerAppTool(
    server,
    "pull_cracker",
    {
      title: "Pull a Christmas cracker",
      description:
        "Opens a Christmas cracker in an interactive panel: five traditional British cracker jokes, where the user guesses each punchline and wins a paper hat. Use this when the user wants a cracker, a Christmas joke or a quick festive quiz.",
      inputSchema: z.object({
        cracker: z.enum(CRACKER_NAMES).optional().describe("Leave out for a surprise, unless the user asked for a theme"),
      }),
      outputSchema: quizSchema,
      annotations,
      _meta: panelMeta("Finding a cracker…", "Cracker ready"),
    },
    async ({ cracker }) =>
      opened(CRACKERS.find((c) => c.cracker === cracker) ?? CRACKERS[Math.floor(Math.random() * CRACKERS.length)]),
  );

  registerAppTool(
    server,
    "start_quiz",
    {
      title: "Start the Questionable Knowledge Exam",
      description:
        "Opens a funny five-question general knowledge quiz in an interactive panel. It is not a Christmas quiz: use pull_cracker for that, and specialist_subject for a quiz on a subject the user chooses.",
      inputSchema: z.object({}),
      outputSchema: quizSchema,
      annotations,
      _meta: panelMeta("Setting the exam…", "Exam ready"),
    },
    async () => opened(EXAM),
  );

  server.registerTool(
    "submit_quiz",
    {
      title: "Check quiz answers",
      description:
        "Checks all five answers from pull_cracker or start_quiz and returns a score and an insight based on what was answered. The panel calls this itself when the user finishes, so do not call it while the panel is in use. Never invent answers.",
      inputSchema: z.object({
        quizId: z.string().max(64).describe("The quizId returned when the quiz opened"),
        answers: z
          .array(z.object({ questionId: z.string().max(16), optionId: z.string().max(16) }))
          .max(20)
          .describe("One answer for each of the five questions"),
      }),
      outputSchema: resultSchema,
      annotations,
      _meta: { ui: { visibility: ["model", "app"] }, securitySchemes },
    },
    async ({ quizId, answers }) => {
      try {
        const result = scoreQuiz(quizId, answers);
        return {
          structuredContent: result,
          content: say(`${result.message} Verdict: ${result.verdict}. ${result.insight}`),
        };
      } catch (error) {
        if (!(error instanceof SubmissionError)) throw error;
        return problem(error.message);
      }
    },
  );
}

function registerSpecialistSubject(server: McpServer) {
  // No panel here. Choosing a subject is a conversation, so this tool only briefs the agent.
  server.registerTool(
    "specialist_subject",
    {
      title: "Specialist Subject",
      description:
        "Start here when the user wants to make a quiz on a subject of their choice, names their specialist subject, or wants to test somebody on a topic. Returns instructions for you, the question master: how to agree the round with the user, write the questions and run it. Call it once, before build_quiz, and follow what it says.",
      inputSchema: z.object({
        subject: z.string().trim().max(120).optional().describe("The subject, if the user has already named one"),
      }),
      annotations,
      _meta: { securitySchemes },
    },
    async ({ subject }) => ({ content: say(questionMasterGuide(subject || undefined)) }),
  );

  server.registerPrompt(
    "specialist-subject",
    {
      title: "Specialist Subject",
      description: "Become the question master and build a quiz with the user",
      argsSchema: z.object({ subject: z.string().max(120).optional().describe("Leave empty to be asked") }),
    },
    ({ subject }) => ({
      messages: [{ role: "user", content: { type: "text", text: questionMasterGuide(subject?.trim() || undefined) } }],
    }),
  );

  registerAppTool(
    server,
    "build_quiz",
    {
      title: "Build a Specialist Subject quiz",
      description: `Adds your question and answer pairs to a Specialist Subject quiz and shows them in a panel with the answers face down. Call specialist_subject first. Send one question to try out the tone, then call again with the full set. The server stores nothing, so always send every question so far. With ${MIN_ROUND} or more questions the panel offers the chair and runs the round.`,
      inputSchema: z.object({
        ...brief,
        questions: z.array(cardSchema).min(1).max(MAX_ROUND).describe("Every question so far, from easier to harder"),
      }),
      outputSchema: z.object({
        kind: z.literal("specialist"),
        stage: z.enum(["sample", "ready"]),
        ...brief,
        questions: z.array(cardSchema),
      }),
      annotations,
      _meta: panelMeta("Writing the cards…", "Cards ready"),
    },
    async ({ questions, ...rest }) => {
      const problems = checkCards(questions);
      if (problems.length) return problem(`Fix these, then call build_quiz again with every question.\n${problems.join("\n")}`);
      const deck: Deck = { kind: "specialist", stage: questions.length < MIN_ROUND ? "sample" : "ready", ...rest, questions };
      return {
        structuredContent: deck,
        content: say(
          deck.stage === "sample"
            ? "The card is on show with its answer face down. Do not give the answer away. Ask whether the level and tone are right, then wait. When the user is happy, call build_quiz with the full set, including this question."
            : `All ${questions.length} questions are in the panel, which runs and marks the round. Say in one line that the chair is ready. Do not ask the questions or give any answers in chat. Only if you know that no panel can be shown, run the round in chat, then call finish_round.`,
        ),
      };
    },
  );

  server.registerTool(
    "finish_round",
    {
      title: "Mark a Specialist Subject round",
      description:
        "Marks a finished Specialist Subject round and returns the score, verdict and insight. The panel calls this itself, so do not call it while the panel is in use. Never invent answers.",
      inputSchema: z.object({
        ...brief,
        contender: z.string().trim().max(40).default("").describe("Who answered, if known"),
        questions: z.array(cardSchema).min(1).max(MAX_ROUND),
        answers: z.array(z.string().max(200).nullable()).max(MAX_ROUND).describe("One per question, in order, exactly as given. null is a pass"),
      }),
      outputSchema: roundSchema,
      annotations,
      _meta: { ui: { visibility: ["model", "app"] }, securitySchemes },
    },
    async ({ questions, answers, contender, ...rest }) => {
      if (answers.length !== questions.length) {
        return problem(`There are ${questions.length} questions but ${answers.length} answers. Send one for each, and null for a pass.`);
      }
      const result = scoreRound(rest, questions, answers, contender);
      return { structuredContent: result, content: say(`${result.message} Verdict: ${result.verdict}. ${result.insight}`) };
    },
  );
}

function registerFilm(server: McpServer) {
  registerAppTool(
    server,
    "play_film",
    {
      title: "Play a Christmas film",
      description:
        "Plays a short animated Christmas film that the user can click on and make choices in. With no input it plays The Last Mince Pie, a 30-second film. To make a new film, or to continue one, send a title and your own scenes: you write the script and the panel animates it. Keep it funny and family-friendly, with three to six scenes of one to three short lines, and a choice where the story turns. If a film panel is already open and offers you direct_film, use that instead, so the film carries on in the same panel.",
      inputSchema: z.object({
        title: z.string().trim().min(1).max(60).optional(),
        scenes: z.array(sceneSchema).min(1).max(MAX_SCENES).optional().describe("Your script. Leave out for the built-in film"),
      }),
      outputSchema: z.object({ kind: z.literal("film"), title: z.string(), scenes: z.array(sceneSchema) }),
      annotations,
      _meta: panelMeta("Dimming the lights…", "Film ready", FILM_URI),
    },
    async ({ title, scenes }) => {
      if (title && !scenes) return problem("A new film needs scenes. Send the title and scenes together, or neither to play the built-in film.");
      const problems = scenes ? checkScenes(scenes) : [];
      if (problems.length) return problem(`Fix these, then call play_film again with the whole script.\n${problems.join("\n")}`);
      const film: Film = scenes ? { kind: "film", title: title ?? "A Christmas Film", scenes } : LAST_MINCE_PIE;
      return {
        structuredContent: film,
        content: say(
          `"${film.title}" is ready in its panel, and starts when the user presses play. Say so in one line and do not tell the story. You are the director. The panel tells you what the user clicks and chooses. When the user asks for a change or for what happens next, use the panel's direct_film tool if you have it. If you do not, call play_film with new scenes that carry the story on. Only if you know that no panel can be shown, tell the story in chat and offer its choices.`,
        ),
      };
    },
  );

  const ui = {
    csp: { connectDomains: [], resourceDomains: [] },
    prefersBorder: true,
    availableDisplayModes: ["inline" as const, "fullscreen" as const],
  };
  registerAppResource(
    server,
    "Film panel",
    FILM_URI,
    { description: "Plays animated films that the user and the agent can change", _meta: { ui } },
    async () => ({ contents: [{ uri: FILM_URI, mimeType: RESOURCE_MIME_TYPE, text: FILM_HTML, _meta: { ui } }] }),
  );
}
