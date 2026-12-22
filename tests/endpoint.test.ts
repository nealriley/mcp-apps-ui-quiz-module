import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { DELETE, GET, OPTIONS, POST } from "../app/mcp/route";
import { QUESTIONS, QUIZ_ID, type PublicQuiz } from "../lib/quiz";
import { VIEW_URI } from "../lib/server";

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

  test("lists both tools with the metadata hosts need", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["start_quiz", "submit_quiz"]);
    for (const tool of tools) {
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
      expect(tool.outputSchema).toBeDefined();
    }
    expect(tools.find((t) => t.name === "start_quiz")?._meta).toMatchObject({ ui: { resourceUri: VIEW_URI } });
    expect(tools.find((t) => t.name === "submit_quiz")?._meta).toMatchObject({ ui: { visibility: ["model", "app"] } });
  });

  test("serves a self-contained UI", async () => {
    const { contents } = await client.readResource({ uri: VIEW_URI });
    const [view] = contents as { mimeType?: string; text: string }[];
    expect(view.mimeType).toBe("text/html;profile=mcp-app");
    expect(view.text).toContain("<main");
    expect(view.text).not.toMatch(/<(script|link)[^>]+(src|href)=/);
    for (const q of QUESTIONS) expect(view.text).not.toContain(q.fact);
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

  test("reports an unfinished quiz as a tool error", async () => {
    const bad = await client.callTool({ name: "submit_quiz", arguments: { quizId: QUIZ_ID, answers: [] } });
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
