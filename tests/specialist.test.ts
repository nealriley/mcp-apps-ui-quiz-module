import { describe, expect, test } from "vitest";
import { checkCards, mark, scoreRound, type Brief, type Card } from "../lib/specialist";

const card = (answer: string, accept: string[] = [], question = "Which one is it?"): Card => ({ question, answer, accept, fact: "" });
const brief: Brief = { subject: "Tea", difficulty: "tricky", seriousness: 2 };

describe("marking", () => {
  test.each([
    ["The Beatles", "beatles"],
    ["Brontë", "  BRONTE!"],
    ["Stir-up Sunday", "stir up sunday"],
    ["Marks & Spencer", "marks and spencer"],
    ["Seven", "7"],
    ["1,000", "1000"],
    ["St Paul's", "st pauls"],
    ["Shakespeare", "Shakespere"],
    ["Darjeeling", "Darjeelnig"],
  ])("%s accepts %j", (answer, given) => expect(mark(card(answer), given)).toBe("correct"));

  test.each([
    ["Iceland", "Ireland"],
    ["Gambia", "Zambia"],
    ["Austria", "Australia"],
    ["1966", "1967"],
    ["Apollo 11", "Apollo 12"],
    ["Brandy", "Paris or brandy"],
  ])("%s does not accept %j", (answer, given) => expect(mark(card(answer), given)).toBe("wrong"));

  test("uses the accepted variants, and treats an empty answer as a pass", () => {
    expect(mark(card("Bobby Moore", ["Moore"]), "moore")).toBe("correct");
    for (const given of [null, "", "  ", "?"]) expect(mark(card("Tea"), given)).toBe("pass");
  });

  test("works in other alphabets", () => {
    expect(mark(card("Москва"), "москва")).toBe("correct");
    expect(mark(card("東京"), "東京")).toBe("correct");
  });
});

test("weak questions are caught before anyone sees them", () => {
  expect(checkCards([card("Assam", [], "Which region gives Assam tea its name?")])[0]).toMatch(/contains its own answer/);
  expect(checkCards([card("Assam"), card("Ceylon")])[0]).toMatch(/Question 2: it repeats/);
  expect(checkCards([card("a long answer that nobody could ever type")])[0]).toMatch(/too long/);
  expect(checkCards([card("!!")])[0]).toMatch(/empty/);
  expect(checkCards([card("Assam")])).toEqual([]);
});

describe("the result", () => {
  const cards = ["Assam", "Ceylon", "Milk", "Kettle", "Scone"].map((a, i) => card(a, [], `Question number ${i}?`));
  const score = (answers: (string | null)[], change: Partial<Brief> = {}) => scoreRound({ ...brief, ...change }, cards, answers, "");
  const right = cards.map((c) => c.answer);

  test.each([
    [0, "Not Your Specialist Subject"],
    [2, "An Enthusiastic Amateur"],
    [4, "Very Nearly a Specialist"],
    [5, "Certified Specialist"],
  ])("%i right is %s", (n, verdict) => {
    expect(score(right.map((a, i) => (i < n ? a : null)))).toMatchObject({ score: n, passes: 5 - n, verdict });
  });

  test("depends on how the points were lost", () => {
    const passed = score([right[0], null, null, null, null]);
    const guessed = score([right[0], "x", "x", "x", "x"]);
    expect(passed.score).toBe(guessed.score);
    expect(passed.insight).not.toBe(guessed.insight);
    expect(guessed.insight).toContain("“x” when it was “Ceylon”");
  });

  test("depends on seriousness and difficulty", () => {
    expect(score(right, { seriousness: 5 }).insight).not.toBe(score(right).insight);
    expect(score(right, { difficulty: "gentle" }).insight).toContain("gentle");
    expect(score([...right.slice(0, 2), null, null, null], { difficulty: "fiendish" }).insight).toContain("better than it looks");
  });

  test("names the contender and the subject", () => {
    expect(scoreRound(brief, cards, right, "Nan").message).toBe("Nan scored 5 out of 5 on “Tea”.");
  });
});
