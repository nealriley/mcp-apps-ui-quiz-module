/**
 * Specialist Subject: the rules shared by the server and the panel.
 * Everything here is pure. The panel marks each answer at once with `mark()`,
 * and the server marks the whole round again with the same function.
 */
export const DIFFICULTIES = ["gentle", "tricky", "fiendish"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const MIN_ROUND = 3;
export const MAX_ROUND = 10;

export type Brief = { subject: string; difficulty: Difficulty; seriousness: number };
export type Card = { question: string; answer: string; accept: string[]; fact: string };
export type Deck = Brief & { kind: "specialist"; stage: "sample" | "ready"; questions: Card[] };

export type Mark = "correct" | "wrong" | "pass";
export type RoundResult = {
  status: "completed";
  message: string;
  contender: string;
  score: number;
  maxScore: number;
  passes: number;
  verdict: string;
  insight: string;
  review: { question: string; yourAnswer: string; correctAnswer: string; mark: Mark; fact: string }[];
};

const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** Removes differences that should never cost a point: case, accents, punctuation, "the". */
export function normalise(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/(\d),(?=\d{3})/g, "$1")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(the|a|an) (?=.)/, "")
    .split(" ")
    .map((word) => (NUMBERS.includes(word) ? String(NUMBERS.indexOf(word)) : word))
    .join(" ");
}

/** Whether two words differ by one letter added, removed, changed or swapped with its neighbour. */
function oneTypoApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [restA, restB] = [a.slice(i), b.slice(i)];
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}

/** Short words are left out, because one letter separates Iceland from Ireland, and Gambia from Zambia. */
const isTypo = (said: string, answer: string) =>
  answer.length >= 8 && said[0] === answer[0] && !/\d/.test(said + answer) && oneTypoApart(said, answer);

/** Generous with spelling, strict with numbers. Anything closer to the line goes to appeal in chat. */
export function mark(card: Card, given: string | null): Mark {
  const said = normalise(given ?? "");
  if (!said) return "pass";
  const right = [card.answer, ...card.accept].map(normalise).filter(Boolean);
  return right.some((answer) => said === answer || isTypo(said, answer)) ? "correct" : "wrong";
}

/** Problems the agent can fix before anyone sees the question. */
export function checkCards(cards: Card[]): string[] {
  const seen = new Set<string>();
  return cards.flatMap((card, i) => {
    const problems: string[] = [];
    const question = normalise(card.question);
    const answer = normalise(card.answer);
    if (!answer) problems.push("the answer is empty");
    else if (answer.length > 2 && ` ${question} `.includes(` ${answer} `)) problems.push("the question contains its own answer");
    if (answer.split(" ").length > 6) problems.push("the answer is too long to type. Ask for a name, place, number or short phrase");
    if (seen.has(question)) problems.push("it repeats an earlier question");
    seen.add(question);
    return problems.map((problem) => `Question ${i + 1}: ${problem}.`);
  });
}

type Pattern = "perfect" | "silent" | "passer" | "guesser" | "mixed";

/** Each pattern has a silly line and a straight-faced one. The user's seriousness picks. */
const INSIGHTS: Record<Pattern, [silly: string, serious: string]> = {
  perfect: [
    "Nobody at this table will ever play against you again. Enjoy the last mince pie alone.",
    "A complete round. The claim to be a specialist is upheld.",
  ],
  silent: [
    "You said nothing at all, with tremendous dignity. The furniture was impressed.",
    "No answers were offered. The subject remains special, if not specialist.",
  ],
  passer: [
    "You passed like someone avoiding the washing-up.",
    "You know where your knowledge ends, and declined to go further. That is rarer than knowledge.",
  ],
  guesser: [
    "You were wrong at speed and at volume, which is the true spirit of Christmas.",
    "You answered with a confidence that the evidence did not support.",
  ],
  mixed: [
    "You know this subject the way most of us know the second verse of a carol: loudly, then humming.",
    "A sound general grasp, with gaps where the detail should be.",
  ],
};

const VERDICTS = ["Not Your Specialist Subject", "An Enthusiastic Amateur", "Very Nearly a Specialist", "Certified Specialist"];

export function scoreRound(brief: Brief, cards: Card[], answers: (string | null)[], contender: string): RoundResult {
  const review = cards.map((card, i) => ({
    question: card.question,
    yourAnswer: answers[i]?.trim() || "Pass",
    correctAnswer: card.answer,
    mark: mark(card, answers[i]),
    fact: card.fact,
  }));
  const count = (kind: Mark) => review.filter((r) => r.mark === kind).length;
  const [score, passes, wrong, total] = [count("correct"), count("pass"), count("wrong"), cards.length];

  const pattern: Pattern =
    score === total ? "perfect" : passes === total ? "silent" : score * 2 > total ? "mixed" : passes > wrong ? "passer" : "guesser";
  const band = score === total ? 3 : score / total >= 0.7 ? 2 : score / total >= 0.35 ? 1 : 0;

  const notes = [INSIGHTS[pattern][brief.seriousness >= 4 ? 1 : 0]];
  const miss = review.find((r) => r.mark === "wrong");
  if (miss) notes.push(`For the record, you said “${miss.yourAnswer}” when it was “${miss.correctAnswer}”.`);
  if (brief.difficulty === "gentle" && band === 3) notes.push("The questions were gentle, though. Try fiendish.");
  if (brief.difficulty === "fiendish" && band > 0 && band < 3) notes.push("These were fiendish questions, so that score is better than it looks.");

  const name = contender.trim();
  return {
    status: "completed",
    message: `${name || "The contender"} scored ${score} out of ${total} on “${brief.subject}”${passes ? `, with ${passes} ${passes === 1 ? "pass" : "passes"}` : ""}.`,
    contender: name,
    score,
    maxScore: total,
    passes,
    verdict: VERDICTS[band],
    insight: notes.join(" "),
    review,
  };
}
