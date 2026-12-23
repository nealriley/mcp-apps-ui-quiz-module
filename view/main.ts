import type { PublicQuiz } from "../lib/quiz";
import type { Deck } from "../lib/specialist";
import { app, applyHost, errorBox, show } from "./host";
import { openQuiz } from "./quiz";
import { openDeck } from "./specialist";
import "./style.css";

/** One bundle holds every panel. The tool result says which one this moment needs. */
app.ontoolresult = (result) => {
  const data = result.structuredContent as PublicQuiz | Deck | undefined;
  if (!result.isError && data?.kind === "quiz") openQuiz(data);
  else if (!result.isError && data?.kind === "specialist") openDeck(data);
  else show("", [errorBox("Nothing to show here. The assistant has been told why and can try again.")], false);
};
app.onhostcontextchanged = applyHost;
app.onerror = console.error;

await app.connect();
const context = app.getHostContext();
if (context) applyHost(context);
