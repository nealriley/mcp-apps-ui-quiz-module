# The Questionable Knowledge Exam

A funny five-question quiz that runs inside ChatGPT and other AI apps, built as an [MCP App](https://modelcontextprotocol.io/extensions/apps/overview). The user answers in an interactive panel, the conversation keeps track of the answers, and a final tool checks them and returns a score with an insight based on what was chosen.

**Live site:** [mcp-apps-ui-quiz-module.vercel.app](https://mcp-apps-ui-quiz-module.vercel.app)

**MCP server address:** `https://mcp-apps-ui-quiz-module.vercel.app/mcp`

There is no sign-in, no database and no AI model on the server.

## Try it in ChatGPT

1. Open **Plugins**, select **Add**, then **Add custom MCP server**.
2. Enter the MCP server address above and set **Authentication** to **No authentication**.
3. Read and accept the risk statement, select **Create as a plugin**, then connect it.
4. Start a new chat, choose the plugin with `@` and say "start the quiz".

Partway through, ask "what have I answered so far?". At the end, ask "why did I get that score?".

## How it works

```mermaid
sequenceDiagram
    actor User
    participant Chat as ChatGPT
    participant Panel as Quiz panel
    participant Server as MCP server (Vercel)

    User->>Chat: "Start the quiz"
    Chat->>Server: tools/call start_quiz
    Server-->>Chat: Questions, without the answer key
    Chat->>Server: resources/read ui://quiz/v1/app.html
    Server-->>Chat: Panel HTML
    Chat->>Panel: Show the panel and pass it the questions
    loop Each answer
        User->>Panel: Choose an option
        Panel->>Chat: ui/update-model-context (all answers so far)
    end
    User->>Panel: "Check my answers"
    Panel->>Chat: tools/call submit_quiz
    Chat->>Server: Forward the call
    Server-->>Panel: Score, verdict, insight and marking
    Panel->>Chat: ui/update-model-context (answers and result)
    User->>Chat: "Why did I get that score?"
```

Three choices shape the design:

- **The conversation holds the answers.** The server is stateless, so any server instance can handle any request. The panel keeps the current answers and copies them into the model's context.
- **The panel submits, not the model.** This makes submission reliable, and the model can't reword or invent an answer on the way.
- **The answer key stays on the server.** It leaves only as part of a marked result. Anyone can call `submit_quiz` repeatedly to work it out, which is fine for a joke quiz but not for a real exam.

## The parts

### Quiz content: [`lib/quiz.ts`](lib/quiz.ts)

All questions, answers and jokes. Each question has four options: one correct, and three wrong ones that each carry:

- a **trait**: `plausible` (a sensible mistake), `corporate` (office thinking) or `chaos` (no thinking)
- a **quip**: the joke shown for choosing it

`publicQuiz()` builds the version sent to clients. It copies only IDs, questions and option text, so new private fields are left out unless someone adds them there.

### Scoring: [`lib/score.ts`](lib/score.ts)

`scoreQuiz()` is a pure function: the same answers always give the same result. It first rejects an unknown quiz, and any missing, repeated or unknown answer, with a message the user can read. It then returns:

| Field | How it is chosen |
| --- | --- |
| `score` | One point for each correct answer, out of 5 |
| `verdict` | By score: 0–1, 2–3, 4 or 5 |
| `insight` | From the most common trait among the wrong answers, plus the quip for one of them |
| `review` | For each question: the answer given, the correct answer and a comment |

Because the insight depends on *which* answers were wrong, two people with the same score can get different insights. On a tie, the trait that appeared first wins. A perfect score and a single mistake have their own wording.

### MCP tools and UI resource: [`lib/server.ts`](lib/server.ts)

| Name | Kind | What it does |
| --- | --- | --- |
| `start_quiz` | Tool | Returns the questions. Its `_meta.ui.resourceUri` tells the host to open the panel |
| `submit_quiz` | Tool | Checks the answers. `_meta.ui.visibility` lets both the panel and the model call it, so the quiz can also be run as text where no panel is available |
| `ui://quiz/v1/app.html` | Resource | The panel, as one HTML file |

Both tools are marked read-only. The resource asks for no outside domains, so the host can block all of the panel's own network access.

Hosts may cache the panel by its URI. **After changing the panel, raise the version in `VIEW_URI`.** Changes to questions or scoring don't need this.

### Endpoint: [`app/mcp/route.ts`](app/mcp/route.ts)

A Next.js route that connects the tools to HTTP with [`mcp-handler`](https://www.npmjs.com/package/mcp-handler). It serves the current MCP version (`2026-07-28`) and older 2025-era clients from the same address. It also allows requests from any website, because the endpoint is public and holds no user data.

[`app/page.tsx`](app/page.tsx) is the landing page. It shows the address to connect to.

### Quiz panel: [`view/`](view)

Plain TypeScript and CSS, with no UI framework. [`view/main.ts`](view/main.ts) uses the official [`ext-apps`](https://github.com/modelcontextprotocol/ext-apps) library to:

- receive the questions from the `start_quiz` result
- send **every answer so far** after each choice, because each context update replaces the last one
- send updates one at a time, so an older one can't arrive last
- call `submit_quiz`, and keep the answers for another try if that fails
- follow the host's theme, colours and fonts

Hosts pass context to the model with the user's *next* message, so the assistant does not react to each click.

The panel follows the stable MCP Apps spec (`2026-01-26`), with one optional extra: where ChatGPT's `window.openai.setWidgetState` exists, it also saves progress there, so the quiz can be restored if ChatGPT redraws the panel.

### Build: [`scripts/embed-view.mjs`](scripts/embed-view.mjs)

`npm run build` has three steps:

1. Vite bundles `view/` into one HTML file.
2. `embed-view.mjs` turns that file into a module, `lib/generated/view.ts`, so the server needs no file access at runtime.
3. Next.js builds the server.

The generated file is not in Git. Run `npm run build:view` before type-checking a fresh copy.

### Tests: [`tests/`](tests)

- `score.test.ts` covers every score, different insights for the same score, rejected submissions and the hidden answer key.
- `endpoint.test.ts` connects a real MCP client with both the current and the older protocol, then lists the tools, reads the panel and completes a quiz.

## Run it locally

Needs Node 22 or later.

```bash
npm install
npm test
npm run build
npm start
```

The site is at `http://localhost:3470` and the MCP endpoint is at `http://localhost:3470/mcp`.

| Command | What it does |
| --- | --- |
| `npm test` | Builds the panel and runs all tests |
| `npm run typecheck` | Checks types |
| `npm run build:view` | Rebuilds only the panel |

To run the endpoint tests against a live address:

```bash
MCP_URL=https://mcp-apps-ui-quiz-module.vercel.app/mcp npx vitest run tests/endpoint.test.ts
```

## Test local changes in ChatGPT

ChatGPT needs a public HTTPS address. [OpenTunnel](https://github.com/anomalyco/opentunnel) gives the local server one:

```bash
brew install anomalyco/tap/opentunnel
opentunnel route add 3470 --name quiz
```

Add the printed address, followed by `/mcp`, to ChatGPT as above. After changing the tools, refresh the plugin in ChatGPT.

Anyone with the address can reach the server, so run the production build and close the tunnel when you finish. Otherwise it starts again when you log in:

```bash
opentunnel down
```

## Deploy

The live site runs on Vercel and needs no environment variables. Deploys are manual; pushing to GitHub does not deploy.

```bash
npx vercel deploy --prod
```
