import { QUESTIONS, QUIZ_ID, type Trait } from "./quiz";

export type Answer = { questionId: string; optionId: string };

export type QuizResult = {
  status: "completed";
  message: string;
  score: number;
  maxScore: number;
  verdict: string;
  insight: string;
  review: {
    questionId: string;
    prompt: string;
    yourAnswer: string;
    correctAnswer: string;
    correct: boolean;
    comment: string;
  }[];
};

/** A submission the caller can fix. The message is shown to the user. */
export class SubmissionError extends Error {}

const TRAIT_INSIGHT: Record<Trait, string> = {
  plausible: "Your mistakes were all too sensible. You keep assuming the world is run by reasonable people.",
  corporate: "You see the natural world as a company with poor governance. Please take some leave.",
  chaos: "Given a choice, you pick the answer that would cause the most paperwork.",
};

function verdictFor(score: number): string {
  if (score === 5) return "Suspiciously Well Informed";
  if (score === 4) return "Nearly Insufferable";
  if (score >= 2) return "Confidently Half Right";
  return "Proudly Unburdened by Facts";
}

/** Same answers in, same result out. */
export function scoreQuiz(quizId: string, answers: Answer[]): QuizResult {
  if (quizId !== QUIZ_ID) throw new SubmissionError(`Unknown quiz "${quizId}". Start a new quiz and try again.`);

  const chosen = new Map<string, string>();
  for (const { questionId, optionId } of answers) {
    if (!QUESTIONS.some((q) => q.id === questionId)) throw new SubmissionError(`Unknown question "${questionId}".`);
    if (chosen.has(questionId)) throw new SubmissionError(`Question "${questionId}" was answered more than once.`);
    chosen.set(questionId, optionId);
  }
  const missing = QUESTIONS.filter((q) => !chosen.has(q.id)).map((q) => q.id);
  if (missing.length) throw new SubmissionError(`Not finished yet. Missing answers for: ${missing.join(", ")}.`);

  const wrong: { trait: Trait; quip: string }[] = [];
  const review = QUESTIONS.map((q) => {
    const picked = q.options.find((o) => o.id === chosen.get(q.id));
    if (!picked) throw new SubmissionError(`"${chosen.get(q.id)}" is not an option for question "${q.id}".`);
    if (!picked.correct) wrong.push(picked);
    return {
      questionId: q.id,
      prompt: q.prompt,
      yourAnswer: picked.text,
      correctAnswer: q.options.find((o) => o.correct)!.text,
      correct: picked.correct === true,
      comment: picked.correct ? q.fact : `${picked.quip} ${q.fact}`,
    };
  });

  const score = QUESTIONS.length - wrong.length;
  return {
    status: "completed",
    message: `Quiz completed. You scored ${score} out of ${QUESTIONS.length}.`,
    score,
    maxScore: QUESTIONS.length,
    verdict: verdictFor(score),
    insight: insightFor(wrong),
    review,
  };
}

function insightFor(wrong: { trait: Trait; quip: string }[]): string {
  if (!wrong.length) {
    return "You know about cube-shaped poo and the legal rights of guinea pigs. Nobody will ever thank you for this.";
  }
  const count = (trait: Trait) => wrong.filter((w) => w.trait === trait).length;
  // On a tie, the trait that appeared first wins.
  const main = wrong.reduce((best, w) => (count(w.trait) > count(best.trait) ? w : best));
  // With one mistake, "your mistakes" would be an overstatement.
  if (wrong.length === 1) return `One slip, and it was a telling one. ${main.quip}`;
  return `${TRAIT_INSIGHT[main.trait]} Exhibit A: ${lowerFirst(main.quip)}`;
}

const lowerFirst = (s: string) => (/^(You|One|The) /.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
