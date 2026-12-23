# Christmas Crackers: the customer journey

**The story:** it is after lunch. Someone pulls a cracker, everyone groans, and then one of you claims to know *everything* about something. Prove it.

There are two acts. Crackers are the quick way in, with nothing to set up. Specialist Subject is the main event, and the guests write it themselves.

## Chat or panel?

A panel appears only when it does something chat cannot. Everything else stays in the conversation.

| Moment | Where | Why |
| --- | --- | --- |
| Pull a cracker and guess the punchlines | **Panel** | Choices to tap, and a bang |
| Choose a subject, difficulty and seriousness | Chat | It is a conversation. A form would be worse |
| Try out the first question | **Panel** | The answer stays face down, which chat cannot do |
| "Harder", "sillier", "no more cricket" | Chat | Free text says it best. The card has shortcuts that write the message |
| Write the remaining questions | Chat | The agent works and there is nothing to show yet |
| Sit in the chair and play | **Panel** | A clock, one question at a time, no spoilers |
| See the score and who is winning | **Panel** | It follows from the round, in the same panel |
| "I said Bobby Moore, that should count" | Chat | An appeal needs judgement, and the agent is the question master |
| "Same again, but fiendish" | Chat | The agent already knows the subject |

## Act one: the cracker

1. **"Pull a cracker."** `pull_cracker` opens a cracker. The user pulls it.
2. **Five jokes, four punchlines each.** One is the real groaner. The wrong ones are too sensible, too corporate or plain chaos.
3. **A paper hat and a motto.** `submit_quiz` marks the answers. The hat depends on the score, and the motto on *how* the user went wrong.
4. **The hand-over.** Pull another, or press "Choose my specialist subject", which sends a message to the chat and starts act two.

## Act two: Specialist Subject

1. **"My specialist subject is…"** `specialist_subject` shows nothing. It gives the agent its brief: how to be a question master.
2. **The agent asks what it needs**, in one message: how hard, how serious from 1 to 5, and who is in the chair. It narrows a subject that is too broad.
3. **One question first.** The agent writes a question and answer pair and sends it with `build_quiz`. A card appears with the answer face down. This settles the tone before the agent writes the rest.
4. **The full set.** After any changes, the agent calls `build_quiz` again with every question. The same tool now shows the chair.
5. **The round.** Contenders type their answers. They hear at once if they are wrong; passes are revealed at the end.
6. **The verdict.** `finish_round` marks the round. The verdict depends on the score and difficulty, and the insight on wrong answers, passes and seriousness.
7. **Next contender.** Pass the device along. The panel keeps the scoreboard.
8. **Appeals.** Back in chat, the agent has seen every answer and can rule on a disputed one.

## Rules we keep

- **The conversation holds the quiz.** The server stores nothing. Each `build_quiz` call carries all the questions so far.
- **Seriousness changes the tone, never the facts.** A silly question still needs a true answer.
- **No spoilers.** The agent never writes an answer in chat before the round ends.
- **It works without panels.** Every tool result also tells the agent how to run the step in chat.
