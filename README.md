# Christmas Crackers

Pull a cracker, groan at the jokes, then sit in the chair and prove you know your specialist subject. It runs inside ChatGPT and other AI apps as an [MCP App](https://modelcontextprotocol.io/extensions/apps/overview), and shows how to use interactive panels in *parts* of a conversation, only where they beat chat.

**Live site:** [mcp-apps-ui-quiz-module.vercel.app](https://mcp-apps-ui-quiz-module.vercel.app)

**MCP server address:** `https://mcp-apps-ui-quiz-module.vercel.app/mcp`

There is no sign-in, no database and no AI model on the server. The AI app you connect does the writing.

## What you can do

| Say | What happens |
| --- | --- |
| "Pull a cracker" | A cracker opens with five traditional British jokes. Guess the punchlines to win a paper hat |
| "My specialist subject is biscuits" | The assistant becomes question master, agrees the round with you, and writes a quiz that anyone at the table can play |
| "Start the exam" | The original Questionable Knowledge Exam: flamingos, wombats and other serious matters |

## Try it in ChatGPT

1. Open **Plugins**, select **Add**, then **Add custom MCP server**.
2. Enter the MCP server address above and set **Authentication** to **No authentication**.
3. Read and accept the risk statement, select **Create as a plugin**, then connect it.
4. Start a new chat, choose the plugin with `@` and say "pull a cracker".

If you connected it before Christmas Crackers was released, refresh the plugin to get the new tools.

## Install the commands

The [`christmas` plugin](plugins/christmas) connects the MCP server and adds two commands, so you can start by name. Neither needs a separate MCP setup.

**Claude Code**

```bash
claude plugin marketplace add nealriley/mcp-apps-ui-quiz-module
claude plugin install christmas@christmas-crackers
```

Then type `/christmas:cracker` or `/christmas:specialist-subject biscuits`. A terminal has no panels, so the quiz runs as text.

**ChatGPT desktop app and Codex**

```bash
codex plugin marketplace add nealriley/mcp-apps-ui-quiz-module
codex plugin add christmas@christmas-crackers
```

Restart the app and start a new chat. In ChatGPT, type `@` and choose Christmas Crackers or one of its skills. In Codex, type `$`.

## How Specialist Subject works

```mermaid
sequenceDiagram
    actor User
    participant Chat as AI app
    participant Panel
    participant Server as MCP server

    User->>Chat: "My specialist subject is biscuits"
    Chat->>Server: specialist_subject
    Server-->>Chat: The question master's brief (no panel)
    Chat->>User: How hard? How serious? Who is in the chair?
    User->>Chat: "Gentle, very silly, it's for my nan"
    Chat->>Server: build_quiz with one question
    Server-->>Panel: One card, answer face down
    User->>Panel: "Sillier"
    Panel->>Chat: ui/message, sent as the user
    Chat->>Server: build_quiz with every question
    Server-->>Panel: The chair is ready
    loop Each question
        User->>Panel: Types an answer, or passes
        Panel->>Chat: ui/update-model-context (the round so far)
    end
    Panel->>Server: finish_round
    Server-->>Panel: Score, verdict and insight
    User->>Chat: "Low by Blur should count!"
    Chat->>User: Appeal upheld
```

[docs/journey.md](docs/journey.md) has the whole customer journey, and says for each moment why it is a panel or chat.

The main design choices:

- **A tool can deliver a prompt.** `specialist_subject` returns instructions, not data. They tell the agent what to ask, how to write a good question and what to keep secret. AI apps call tools without being asked, so the user never has to find a prompt menu.
- **One question before five.** The first card settles the tone while it is cheap to change.
- **Panels talk back.** Buttons such as "Sillier" send an ordinary chat message, so a click and a typed reply work the same way.
- **The conversation holds the quiz.** The server is stateless. Each `build_quiz` call carries every question so far, so nothing is stored.
- **Code marks, the agent judges.** Marking is predictable and instant. Disputes go to the chat, because fairness needs judgement.

## The parts

### Tools: [`lib/server.ts`](lib/server.ts)

| Tool | Panel? | What it does |
| --- | --- | --- |
| `pull_cracker` | Yes | Opens a cracker: `grotto`, `snowed-in`, `dinner-table` or a surprise |
| `start_quiz` | Yes | Opens the original exam |
| `submit_quiz` | No | Marks a cracker or the exam. The panel calls it |
| `specialist_subject` | No | Gives the agent its brief as question master |
| `build_quiz` | Yes | Takes question and answer pairs. One or two show sample cards; three or more offer the chair |
| `finish_round` | No | Marks a Specialist Subject round. The panel calls it |

The same brief is also an MCP prompt, `specialist-subject`, for apps that list prompts.

All tools are marked read-only. `submit_quiz` and `finish_round` are also open to the agent, so everything can be played as text where no panel is available.

Hosts may cache the panel by its URI. **After changing the panel, raise the version in `VIEW_URI`.**

### The question master's brief: [`lib/guide.ts`](lib/guide.ts)

Plain English for the agent: agree the subject, difficulty (gentle, tricky, fiendish) and seriousness (1 to 5), write one pair, then the rest. Seriousness changes the wording, never the facts. To change how the agent behaves, edit this file.

### Specialist Subject rules: [`lib/specialist.ts`](lib/specialist.ts)

- **Checking:** `build_quiz` sends a question back to the agent if it contains its own answer, repeats another, or needs an answer too long to type.
- **Marking:** ignores capitals, accents, punctuation, "the" and "a", and treats "seven" as 7. Longer words may have one typo. Short words may not, because one letter separates Iceland from Ireland. Numbers must be exact.
- **Verdict:** the score sets the verdict. The insight depends on passes, wrong answers, difficulty and seriousness. Questions left when the clock runs out count as passes.

The panel and the server use the same `mark()` function, so they always agree.

The panel receives the answers, so that it can mark at once and turn cards over. A determined contender could find them. This is a game for the dinner table, not an exam.

### Crackers and the exam: [`lib/crackers.ts`](lib/crackers.ts), [`lib/quiz.ts`](lib/quiz.ts), [`lib/score.ts`](lib/score.ts)

Every joke is traditional and appears in published collections, listed in [docs/jokes.md](docs/jokes.md). The wrong punchlines are our own. Each has a **trait**: `plausible` (too sensible), `corporate` (brought work to dinner) or `chaos`. The most common trait among the wrong answers picks the insight, so two people with the same score can get different ones.

These answer keys never leave the server before the answers are submitted. `publicQuiz()` copies only what a player may see.

### Panels: [`view/`](view)

Plain TypeScript and CSS with the official [`ext-apps`](https://github.com/modelcontextprotocol/ext-apps) library, and no UI framework. One bundle holds every panel, and the `kind` in the tool result says which to show.

| File | Contents |
| --- | --- |
| [`main.ts`](view/main.ts) | Chooses the panel |
| [`host.ts`](view/host.ts) | Everything shared: conversation updates, buttons that speak in chat, tool calls |
| [`quiz.ts`](view/quiz.ts) | The cracker and multiple-choice quizzes |
| [`specialist.ts`](view/specialist.ts) | The card, the chair, the clock and the scoreboard |

Context updates replace each other, so each one describes the whole game so far. Hosts pass them to the model with the user's *next* message, so the assistant does not react to every click.

The panels follow the stable MCP Apps spec (`2026-01-26`), with one optional extra: where ChatGPT's `window.openai.setWidgetState` exists, progress is also saved there.

### Endpoint: [`app/mcp/route.ts`](app/mcp/route.ts)

A Next.js route using [`mcp-handler`](https://www.npmjs.com/package/mcp-handler). It serves the current MCP version (`2026-07-28`) and older 2025-era clients from the same address, and allows requests from any website. [`app/page.tsx`](app/page.tsx) is the landing page.

### Build: [`scripts/embed-view.mjs`](scripts/embed-view.mjs)

`npm run build` bundles `view/` into one HTML file with Vite, turns that into a module (`lib/generated/view.ts`), then builds Next.js. The generated file is not in Git: run `npm run build:view` before type-checking a fresh copy.

### Plugin: [`plugins/christmas/`](plugins/christmas)

| File | Read by | Contents |
| --- | --- | --- |
| `skills/*/SKILL.md` | Both | The two commands |
| `.mcp.json` | Both | The live server's address |
| `.claude-plugin/plugin.json` | Claude Code | Name and description |
| `.codex-plugin/plugin.json` | ChatGPT and Codex | The same, plus how it looks in the app |

The skills only say which tool to call. The jokes, rules and question master's brief stay on the server, so changing those needs a deploy but no reinstall. After changing the plugin itself, raise `version` in both `plugin.json` files.

The repository is also its own plugin marketplace, listed in [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) for Claude Code and [`.agents/plugins/marketplace.json`](.agents/plugins/marketplace.json) for OpenAI.

### Tests: [`tests/`](tests)

- `score.test.ts`: every quiz has a sound answer key, and every score and insight works.
- `specialist.test.ts`: marking, question checks and verdicts.
- `plugin.test.ts`: the plugin files agree with each other and with the server.
- `endpoint.test.ts`: a real MCP client uses every tool, with both the current and the older protocol.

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
