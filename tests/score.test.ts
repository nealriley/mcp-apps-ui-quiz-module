import { describe, expect, test } from "vitest";
import { EXAM, publicQuiz, type Quiz, type Trait } from "../lib/quiz";
import { QUIZZES, scoreQuiz, type Answer } from "../lib/score";

const QUIZ_ID = EXAM.id;

/** The first `right` questions correct, the rest wrong with the given trait. */
function answers(right: number, trait: Trait = "chaos", quiz: Quiz = EXAM): Answer[] {
  return quiz.questions.map((q, i) => ({
    questionId: q.id,
    optionId: q.options.find((o) => (i < right ? o.correct : !o.correct && o.trait === trait))!.id,
  }));
}

describe.each(QUIZZES.map((quiz) => [quiz.title, quiz] as const))("%s", (_title, quiz) => {
  test("has five questions, each with one correct answer and one wrong answer per trait", () => {
    expect(quiz.questions).toHaveLength(5);
    for (const q of quiz.questions) {
      expect(q.options.filter((o) => o.correct)).toHaveLength(1);
      const traits = q.options.flatMap((o) => (o.correct ? [] : [o.trait]));
      expect(traits.sort()).toEqual(["chaos", "corporate", "plausible"]);
      expect(new Set(q.options.map((o) => o.id)).size).toBe(4);
      expect(new Set(q.options.map((o) => o.text)).size).toBe(4);
    }
  });

  test("cannot be beaten by always choosing the same letter", () => {
    for (const id of ["a", "b", "c", "d"]) {
      const picks = quiz.questions.map((q) => ({ questionId: q.id, optionId: id }));
      expect(scoreQuiz(quiz.id, picks).score).toBeLessThanOrEqual(2);
    }
  });

  test("the same score with different answers gives a different insight", () => {
    for (const right of [0, 1, 2, 3, 4]) {
      const insights = (["plausible", "corporate", "chaos"] as const).map((t) => scoreQuiz(quiz.id, answers(right, t, quiz)).insight);
      expect(new Set(insights).size).toBe(3);
    }
  });

  test("the public version has no answer key", () => {
    const text = JSON.stringify(publicQuiz(quiz));
    expect(text).not.toMatch(/"(correct|trait|quip|fact|insights|perfect|verdicts)"/);
    for (const q of quiz.questions) for (const o of q.options) if (!o.correct) expect(text).not.toContain(o.quip);
  });
});

test("quiz IDs are unique", () => {
  expect(new Set(QUIZZES.map((q) => q.id)).size).toBe(QUIZZES.length);
});

test.each([
  [0, "Proudly Unburdened by Facts"],
  [1, "Proudly Unburdened by Facts"],
  [2, "Confidently Half Right"],
  [3, "Confidently Half Right"],
  [4, "Nearly Insufferable"],
  [5, "Suspiciously Well Informed"],
])("score %i gives the verdict %s", (right, verdict) => {
  const result = scoreQuiz(QUIZ_ID, answers(right));
  expect(result).toMatchObject({ status: "completed", score: right, maxScore: 5, verdict });
  expect(result.review.filter((r) => r.correct)).toHaveLength(right);
});

test("answer order does not change the result", () => {
  expect(scoreQuiz(QUIZ_ID, answers(2).reverse())).toEqual(scoreQuiz(QUIZ_ID, answers(2)));
});

test("bad submissions are rejected with a readable reason", () => {
  const all = answers(5);
  expect(() => scoreQuiz("other", all)).toThrow(/Unknown quiz/);
  expect(() => scoreQuiz(QUIZ_ID, all.slice(0, 3))).toThrow(/Missing answers for: q4, q5/);
  expect(() => scoreQuiz(QUIZ_ID, [...all, all[0]])).toThrow(/more than once/);
  expect(() => scoreQuiz(QUIZ_ID, [{ questionId: "q9", optionId: "a" }])).toThrow(/Unknown question/);
  expect(() => scoreQuiz(QUIZ_ID, [{ ...all[0], optionId: "z" }, ...all.slice(1)])).toThrow(/not an option/);
});
