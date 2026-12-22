# The Questionable Knowledge Exam

A five-question quiz that runs inside AI apps such as ChatGPT, built as an [MCP App](https://modelcontextprotocol.io/extensions/apps/overview). It needs no sign-in and stores nothing on the server.

1. `start_quiz` returns the questions, without the answer key, and opens the quiz panel.
2. After each answer, the panel sends every answer so far to the conversation's context.
3. After question 5, the panel calls `submit_quiz`. It checks the answers and returns a score, a verdict and an insight that depend on what was answered.
4. The result goes into the conversation's context, so the user can ask the assistant about it.

**Live:** `https://mcp-apps-ui-quiz-module.vercel.app/mcp` (Vercel, team `nealriley's projects`)

It serves MCP `2026-07-28` and older 2025-era clients, and follows the stable MCP Apps spec (`2026-01-26`).

## Where things are

| Path | What it holds |
| --- | --- |
| `lib/quiz.ts` | All questions, answers and jokes |
| `lib/score.ts` | Scoring and insights |
| `lib/server.ts` | MCP tools and the UI resource |
| `app/mcp/route.ts` | The public `/mcp` endpoint |
| `view/` | The quiz panel. The build bundles it into `lib/generated/view.ts` |

Hosts cache the panel by its URI. After changing it, raise the version in `VIEW_URI` (`lib/server.ts`).

## Run it

Needs Node 22 or later.

```bash
npm install
npm test
npm run build
npm start
```

The endpoint is `http://localhost:3470/mcp`.

## Test it from ChatGPT with a tunnel

[OpenTunnel](https://github.com/anomalyco/opentunnel) gives the local server a public HTTPS address. Anyone who has the address can reach the server, so use the production build and close the tunnel afterwards.

```bash
brew install anomalyco/tap/opentunnel
opentunnel route add 3470 --name quiz
```

In ChatGPT, open **Plugins**, select the plus button, then **Add custom MCP server**. Enter the tunnel address followed by `/mcp`, choose no authentication and create it. Start a new chat, choose the plugin with `@` and say "start the quiz". After changing tools, select **Refresh** on the plugin.

`opentunnel` starts again at login until you stop it:

```bash
opentunnel down
```

## Check a live endpoint

This runs the endpoint tests against any address:

```bash
MCP_URL=https://example.com/mcp npx vitest run tests/endpoint.test.ts
```

## Deploy

```bash
npx vercel deploy --prod --scope nealrileys-projects
```
