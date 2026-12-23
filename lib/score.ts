import { CRACKERS } from "./crackers";
import { EXAM, type Quiz, type Trait } from "./quiz";

export const QUIZZES: Quiz[] = [EXAM, ...CRACKERS];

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

function verdictFor({ verdicts }: Quiz, score: number): string {
  if (score === 5) return verdicts[3];
  if (score === 4) return verdicts[2];
  return score >= 2 ? verdicts[1] : verdicts[0];
}

/** Same answers in, same result out. */
export function scoreQuiz(quizId: string, answers: Answer[]): QuizResult {
  const quiz = QUIZZES.find((q) => q.id === quizId);
  if (!quiz) throw new SubmissionError(`Unknown quiz "${quizId}". Start a new quiz and try again.`);

  const chosen = new Map<string, string>();
  for (const { questionId, optionId } of answers) {
    if (!quiz.questions.some((q) => q.id === questionId)) throw new SubmissionError(`Unknown question "${questionId}".`);
    if (chosen.has(questionId)) throw new SubmissionError(`Question "${questionId}" was answered more than once.`);
    chosen.set(questionId, optionId);
  }
  const missing = quiz.questions.filter((q) => !chosen.has(q.id)).map((q) => q.id);
  if (missing.length) throw new SubmissionError(`Not finished yet. Missing answers for: ${missing.join(", ")}.`);

  const wrong: { trait: Trait; quip: string }[] = [];
  const review = quiz.questions.map((q) => {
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

  const score = quiz.questions.length - wrong.length;
  return {
    status: "completed",
    message: `${quiz.cracker ? "Cracker" : "Quiz"} completed. You scored ${score} out of ${quiz.questions.length}.`,
    score,
    maxScore: quiz.questions.length,
    verdict: verdictFor(quiz, score),
    insight: insightFor(quiz, wrong),
    review,
  };
}

function insightFor(quiz: Quiz, wrong: { trait: Trait; quip: string }[]): string {
  if (!wrong.length) return quiz.perfect;
  const count = (trait: Trait) => wrong.filter((w) => w.trait === trait).length;
  // On a tie, the trait that appeared first wins.
  const main = wrong.reduce((best, w) => (count(w.trait) > count(best.trait) ? w : best));
  // With one mistake, "your mistakes" would be an overstatement.
  if (wrong.length === 1) return `${quiz.oneSlip} ${main.quip}`;
  return `${quiz.insights[main.trait]} Exhibit A: ${lowerFirst(main.quip)}`;
}

const lowerFirst = (s: string) => (/^(You|One|The) /.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
