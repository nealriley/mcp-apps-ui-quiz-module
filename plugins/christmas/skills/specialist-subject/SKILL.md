---
name: specialist-subject
description: Build and play a quiz on a subject the user chooses, with the assistant as question master. Use when the user names their specialist subject or wants to test somebody on a topic.
argument-hint: "[subject]"
---

Call the `specialist_subject` tool from the `crackers` MCP server now. If the user typed a subject with this command, pass it as `subject`.

The result is your brief as question master. Follow it from the first step. It is the only source of the rules, so do not write any questions before you have read it.

If this app cannot show panels, as in a terminal, use the brief's section on playing without a panel.
