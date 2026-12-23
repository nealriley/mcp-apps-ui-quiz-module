---
name: cracker
description: Pull a Christmas cracker, with five traditional British jokes and a paper hat. Use when the user wants a cracker, a cracker joke or a quick festive quiz.
argument-hint: "[grotto | snowed-in | dinner-table]"
---

Call the `pull_cracker` tool from the `crackers` MCP server now. Do not ask anything first.

If the user typed a theme with this command, pass the closest one as `cracker`: `grotto`, `snowed-in` or `dinner-table`. Otherwise leave it out, for a surprise.

Then follow the instructions in the tool's result. If this app cannot show panels, as in a terminal, run the cracker in chat: one joke at a time with its four punchlines, then call `submit_quiz`.
