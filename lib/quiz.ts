/**
 * All quiz content lives here. To change the quiz, edit this file.
 * `correct`, `trait` and `quip` are the answer key: they must never leave the
 * server before submission. Send `publicQuiz()` to clients instead.
 */
export type Trait = "plausible" | "corporate" | "chaos";

type Option = { id: string; text: string } & (
  | { correct: true }
  | { correct?: false; trait: Trait; quip: string }
);

export type Question = { id: string; prompt: string; fact: string; options: Option[] };

export const QUIZ_ID = "questionable-knowledge-v1";
export const QUIZ_TITLE = "The Questionable Knowledge Exam";

export const QUESTIONS: Question[] = [
  {
    id: "q1",
    prompt: "What is a group of flamingos called?",
    fact: "A group of flamingos is a flamboyance.",
    options: [
      { id: "a", text: "A leg shortage", trait: "chaos", quip: "You counted a flock of flamingos and reported half the legs missing." },
      { id: "b", text: "A blush", trait: "plausible", quip: "“A blush” of flamingos is such a good name that someone should tell the flamingos." },
      { id: "c", text: "A flamboyance", correct: true },
      { id: "d", text: "A pink-slip committee", trait: "corporate", quip: "You believe flamingos are empowered to make redundancies." },
    ],
  },
  {
    id: "q2",
    prompt: "What is unusual about wombat poo?",
    fact: "Wombat poo is cube-shaped.",
    options: [
      { id: "a", text: "It is cube-shaped", correct: true },
      { id: "b", text: "It is filed quarterly", trait: "corporate", quip: "You think a wombat has a reporting cycle." },
      { id: "c", text: "It glows in the dark", trait: "plausible", quip: "Glowing wombat poo was a sensible guess about a deeply unsensible animal." },
      { id: "d", text: "It holds grudges", trait: "chaos", quip: "You have attributed a long memory to wombat poo." },
    ],
  },
  {
    id: "q3",
    prompt: "Who got the better of the Australian military in 1932?",
    fact: "Emus did, in what became known as the Great Emu War.",
    options: [
      { id: "a", text: "A procurement delay", trait: "corporate", quip: "You looked at a war and blamed procurement." },
      { id: "b", text: "Rabbits", trait: "plausible", quip: "Rabbits have caused Australia plenty of trouble, just not with this much running." },
      { id: "c", text: "One very organised kangaroo", trait: "chaos", quip: "You think a single kangaroo with a clipboard defeated an army." },
      { id: "d", text: "Emus", correct: true },
    ],
  },
  {
    id: "q4",
    prompt: "What is Scotland's national animal?",
    fact: "Scotland's national animal is the unicorn.",
    options: [
      { id: "a", text: "The red deer", trait: "plausible", quip: "The red deer has the advantage of existing, which Scotland did not require." },
      { id: "b", text: "The unicorn", correct: true },
      { id: "c", text: "A damp man named Gordon", trait: "chaos", quip: "Gordon is flattered, and still damp." },
      { id: "d", text: "A key stakeholder", trait: "corporate", quip: "You nominated a stakeholder as a national animal." },
    ],
  },
  {
    id: "q5",
    prompt: "In Switzerland, which pet may you not keep on its own?",
    fact: "Guinea pigs are social animals, so Swiss rules say they need company.",
    options: [
      { id: "a", text: "A fondue", trait: "chaos", quip: "You were worried about a fondue getting lonely." },
      { id: "b", text: "An unsupervised intern", trait: "corporate", quip: "You classed an intern as a pet, and HR would like a word." },
      { id: "c", text: "A guinea pig", correct: true },
      { id: "d", text: "A cat", trait: "plausible", quip: "You assumed a cat wants company, which suggests you have not met one." },
    ],
  },
];

export type PublicQuiz = {
  quizId: string;
  title: string;
  questions: { id: string; prompt: string; options: { id: string; text: string }[] }[];
};

export function publicQuiz(): PublicQuiz {
  return {
    quizId: QUIZ_ID,
    title: QUIZ_TITLE,
    questions: QUESTIONS.map(({ id, prompt, options }) => ({
      id,
      prompt,
      options: options.map(({ id, text }) => ({ id, text })),
    })),
  };
}
