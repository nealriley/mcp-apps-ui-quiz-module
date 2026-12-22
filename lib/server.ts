import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { VIEW_HTML } from "./generated/view";
import { publicQuiz, QUESTIONS } from "./quiz";
import { scoreQuiz, SubmissionError } from "./score";

/** Hosts cache the UI by URI. Raise the version when the UI changes in a breaking way. */
export const VIEW_URI = "ui://quiz/v1/app.html";

const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const securitySchemes = [{ type: "noauth" }];

const quizSchema = z.object({
  quizId: z.string(),
  title: z.string(),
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

export function registerQuiz(server: McpServer) {
  registerAppTool(
    server,
    "start_quiz",
    {
      title: "Start the quiz",
      description:
        "Opens a funny five-question quiz in an interactive panel. Use this when the user wants to take, start or replay the quiz. The panel asks the questions, reports each answer to the conversation and submits the answers itself.",
      inputSchema: z.object({}),
      outputSchema: quizSchema,
      annotations,
      _meta: {
        ui: { resourceUri: VIEW_URI },
        securitySchemes,
        "openai/toolInvocation/invoking": "Setting the exam…",
        "openai/toolInvocation/invoked": "Exam ready",
      },
    },
    async () => ({
      structuredContent: publicQuiz(),
      content: [
        {
          type: "text",
          text: "The quiz is open in its panel. Let the user answer there: do not repeat the questions, hint at answers or submit for them. Only if you know that no panel can be shown, ask the questions one at a time in chat, then call submit_quiz.",
        },
      ],
    }),
  );

  server.registerTool(
    "submit_quiz",
    {
      title: "Check quiz answers",
      description:
        "Checks all five quiz answers and returns a completion message, a score and an insight based on what was answered. The quiz panel calls this itself when the user finishes, so do not call it while the panel is in use. Never invent answers.",
      inputSchema: z.object({
        quizId: z.string().max(64).describe("The quizId returned by start_quiz"),
        answers: z
          .array(z.object({ questionId: z.string().max(16), optionId: z.string().max(16) }))
          .max(20)
          .describe(`One answer for each of the ${QUESTIONS.length} questions`),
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
          content: [{ type: "text", text: `${result.message} Verdict: ${result.verdict}. ${result.insight}` }],
        };
      } catch (error) {
        if (!(error instanceof SubmissionError)) throw error;
        return { isError: true, content: [{ type: "text", text: error.message }] };
      }
    },
  );

  // The UI is one self-contained file, so it needs no outside domains.
  const ui = { csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true };
  registerAppResource(
    server,
    "Quiz panel",
    VIEW_URI,
    { description: "Interactive quiz panel", _meta: { ui } },
    async () => ({ contents: [{ uri: VIEW_URI, mimeType: RESOURCE_MIME_TYPE, text: VIEW_HTML, _meta: { ui } }] }),
  );
}
