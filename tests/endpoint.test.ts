import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { DELETE, GET, OPTIONS, POST } from "../app/mcp/route";
import { EXAM, type PublicQuiz } from "../lib/quiz";
import { QUIZZES } from "../lib/score";
import { FILM_URI, VIEW_URI } from "../lib/server";

/** Set MCP_URL to run the same checks against a tunnel or a deployment. */
const remote = process.env.MCP_URL;
const url = new URL(remote ?? "http://quiz.test/mcp");
const handlers: Record<string, (r: Request) => Response | Promise<Response>> = { GET, POST, DELETE, OPTIONS };
const local = async (input: string | URL | Request, init?: RequestInit) => {
  const request = new Request(input, init);
  return handlers[request.method](request);
};

describe.each([
  ["2026-07-28", { mode: { pin: "2026-07-28" } }],
  ["2025-era", { mode: "legacy" }],
] as const)("%s client", (era, versionNegotiation) => {
  const client = new Client({ name: "quiz-tests", version: "1.0.0" }, { versionNegotiation });

  beforeAll(() => client.connect(new StreamableHTTPClientTransport(url, remote ? {} : { fetch: local })));
  afterAll(() => client.close());

  test("negotiates the expected protocol", () => {
    const version = client.getNegotiatedProtocolVersion();
    if (era === "2025-era") expect(version).toMatch(/^2025-/);
    else expect(version).toBe(era);
  });

  test("lists the tools with the metadata hosts need", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "build_quiz", "finish_round", "play_film", "pull_cracker", "specialist_subject", "start_quiz", "submit_quiz",
    ]);
    for (const tool of tools) {
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
    }
    const ui = (name: string) => tools.find((t) => t.name === name)?._meta?.ui;
    for (const name of ["pull_cracker", "start_quiz", "build_quiz"]) expect(ui(name)).toMatchObject({ resourceUri: VIEW_URI });
    expect(ui("play_film")).toMatchObject({ resourceUri: FILM_URI });
    for (const name of ["submit_quiz", "finish_round"]) expect(ui(name)).toEqual({ visibility: ["model", "app"] });
    // Choosing a subject belongs in chat.
    expect(ui("specialist_subject")).toBeUndefined();
  });

  test.each([VIEW_URI, FILM_URI])("serves %s as one self-contained file", async (uri) => {
    const { contents } = await client.readResource({ uri });
    const [view] = contents as { mimeType?: string; text: string }[];
    expect(view.mimeType).toBe("text/html;profile=mcp-app");
    expect(view.text).toContain("<main");
    expect(view.text).not.toMatch(/<(script|link)[^>]+(src|href)=/);
    for (const quiz of QUIZZES) for (const q of quiz.questions) expect(view.text).not.toContain(q.fact);
  });

  test("runs a quiz from start to result", async () => {
    const started = await client.callTool({ name: "start_quiz", arguments: {} });
    const quiz = started.structuredContent as PublicQuiz;
    expect(quiz.questions).toHaveLength(5);
    expect(JSON.stringify(started)).not.toMatch(/"(correct|trait|quip|fact)"/);

    const answers = quiz.questions.map((q) => ({ questionId: q.id, optionId: "a" }));
    const done = await client.callTool({ name: "submit_quiz", arguments: { quizId: quiz.quizId, answers } });
    expect(done.isError).toBeFalsy();
    expect(done.structuredContent).toMatchObject({ status: "completed", score: 1, maxScore: 5 });
  });

  test("runs a cracker from bang to paper hat", async () => {
    const pulled = await client.callTool({ name: "pull_cracker", arguments: { cracker: "grotto" } });
    const quiz = pulled.structuredContent as PublicQuiz;
    expect(quiz).toMatchObject({ kind: "quiz", cracker: "grotto" });
    const [{ text }] = pulled.content as { text: string }[];
    for (const q of quiz.questions) for (const o of q.options) expect(text).toContain(`${o.id}) ${o.text}`);
    expect(JSON.stringify(pulled)).not.toMatch(/"(correct|trait|quip|fact)"/);
    const answers = quiz.questions.map((q) => ({ questionId: q.id, optionId: "a" }));
    const done = await client.callTool({ name: "submit_quiz", arguments: { quizId: quiz.quizId, answers } });
    expect(done.structuredContent).toMatchObject({ status: "completed", score: 1, verdict: "The Hat the Dog Wore" });

    const surprise = await client.callTool({ name: "pull_cracker", arguments: {} });
    expect((surprise.structuredContent as PublicQuiz).cracker).toBeTruthy();
  });

  test("briefs the agent through a tool and a prompt, with the same text", async () => {
    const args = { subject: "The shipping forecast" };
    const tool = await client.callTool({ name: "specialist_subject", arguments: args });
    const prompt = await client.getPrompt({ name: "specialist-subject", arguments: args });
    const [content] = tool.content as { text: string }[];
    expect(content.text).toContain('"The shipping forecast"');
    expect(content.text).toMatch(/Difficulty[^]+Seriousness[^]+build_quiz/);
    expect(prompt.messages[0].content).toMatchObject({ type: "text", text: content.text });
  });

  test("builds a quiz from one card to a finished round", async () => {
    const brief = { subject: "Christmas pudding", difficulty: "tricky", seriousness: 2 };
    const cards = [
      { question: "Which coin was traditionally hidden in the pudding?", answer: "Sixpence", accept: ["A silver sixpence"], fact: "Finding it meant luck." },
      { question: "Which spirit is usually set alight on top?", answer: "Brandy" },
      { question: "What is the day for stirring it called?", answer: "Stir-up Sunday" },
    ];
    const build = (questions: unknown[]) => client.callTool({ name: "build_quiz", arguments: { ...brief, questions } });
    expect((await build(cards.slice(0, 1))).structuredContent).toMatchObject({ kind: "specialist", stage: "sample" });
    expect((await build(cards)).structuredContent).toMatchObject({ stage: "ready", questions: [{ answer: "Sixpence" }, { accept: [] }, {}] });

    const answers = ["a silver sixpence", null, "Boxing Day"];
    const finish = (given: unknown[]) =>
      client.callTool({ name: "finish_round", arguments: { ...brief, questions: cards, answers: given, contender: "Nan" } });
    const done = await finish(answers);
    expect(done.structuredContent).toMatchObject({ status: "completed", contender: "Nan", score: 1, passes: 1, maxScore: 3 });
    expect((done.structuredContent as { insight: string }).insight).toContain("Boxing Day");
    expect((await finish(answers.slice(1))).isError).toBe(true);
  });

  test("sends a bad question back to the agent", async () => {
    const questions = [{ question: "In which year did the 1966 World Cup take place?", answer: "1966" }];
    const bad = await client.callTool({ name: "build_quiz", arguments: { subject: "Football", difficulty: "gentle", seriousness: 3, questions } });
    expect(bad.isError).toBe(true);
    expect(JSON.stringify(bad.content)).toContain("contains its own answer");
  });

  test("plays the built-in film, or the agent's own", async () => {
    const play = (args: object) => client.callTool({ name: "play_film", arguments: { ...args } });
    expect((await play({})).structuredContent).toMatchObject({ kind: "film", title: "The Last Mince Pie" });

    const scenes = [{ place: "rooftops", cast: [{ who: "robin", at: "left" }], lines: [{ who: "robin", text: "Mind the chimney." }] }];
    expect((await play({ title: "Robin Up", scenes })).structuredContent).toMatchObject({ title: "Robin Up", scenes: [{ weather: "snow" }] });

    const bad = await play({ title: "Robin Up", scenes: [{ ...scenes[0], then: "nowhere" }] });
    expect(bad.isError).toBe(true);
    expect(JSON.stringify(bad.content)).toContain("no scene has that id");
    expect((await play({ title: "Only a title" })).isError).toBe(true);
  });

  test("reports an unfinished quiz as a tool error", async () => {
    const bad = await client.callTool({ name: "submit_quiz", arguments: { quizId: EXAM.id, answers: [] } });
    expect(bad.isError).toBe(true);
    expect(JSON.stringify(bad.content)).toContain("Missing answers");
  });
});

test("answers browser preflight requests", async () => {
  const init = { method: "OPTIONS", headers: { "Access-Control-Request-Headers": "content-type,mcp-protocol-version" } };
  const response = await (remote ? fetch : local)(url, init);
  expect(response.status).toBe(204);
  expect(response.headers.get("access-control-allow-origin")).toBe("*");
});
