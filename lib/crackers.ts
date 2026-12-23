import type { Question, Quiz, Trait } from "./quiz";

/**
 * Traditional British cracker jokes. They are anonymous and widely published:
 * docs/jokes.md lists where each one appears. The wrong punchlines are ours.
 */
type Joke = { ask: string; punchline: string; wrong: Record<Trait, [text: string, quip: string]> };

/** Puts the punchline at a fixed, uneven position, so "always B" is no strategy. */
const ORDER: ("punchline" | Trait)[][] = [
  ["plausible", "chaos", "punchline", "corporate"],
  ["punchline", "corporate", "plausible", "chaos"],
  ["chaos", "plausible", "corporate", "punchline"],
  ["corporate", "punchline", "chaos", "plausible"],
  ["plausible", "corporate", "punchline", "chaos"],
];

const questions = (jokes: Joke[], shift: number): Question[] =>
  jokes.map((joke, i) => ({
    id: `q${i + 1}`,
    prompt: joke.ask,
    fact: `The cracker says: “${joke.punchline}”`,
    options: ORDER[(i + shift) % ORDER.length].map((slot, n) => {
      const id = "abcd"[n];
      if (slot === "punchline") return { id, text: joke.punchline, correct: true as const };
      const [text, quip] = joke.wrong[slot];
      return { id, text, trait: slot, quip };
    }),
  }));

const shared = {
  verdicts: ["The Hat the Dog Wore", "A Hat, Torn at the Back", "A Hat That Actually Fits", "The Gold Hat"] as Quiz["verdicts"],
  insights: {
    plausible: "You keep giving sensible answers to a cracker. You are the one who asks whether the bang is strictly necessary.",
    corporate: "You brought work to Christmas dinner. Put the laptop down and pass the sprouts.",
    chaos: "You make up your own punchlines and laugh before you reach the end. Every family has one.",
  },
  oneSlip: "So close to a perfect groan.",
  perfect: "You knew every punchline. Either you are somebody's dad, or it is time you were.",
};

export const CRACKERS: Quiz[] = [
  {
    ...shared,
    id: "cracker-grotto-v1",
    title: "The Grotto Cracker",
    cracker: "grotto",
    questions: questions(
      [
        {
          ask: "What do Santa's helpers learn at school?",
          punchline: "The elf-abet",
          wrong: {
            plausible: ["Basic toy making", "You gave the elves a sound vocational education."],
            corporate: ["Safeguarding, module two", "You enrolled the elves in compliance training."],
            chaos: ["How to lie to reindeer", "You think elves are taught to deceive reindeer."],
          },
        },
        {
          ask: "What do you call someone who is afraid of Santa?",
          punchline: "Claustrophobic",
          wrong: {
            plausible: ["A toddler", "“A toddler” is accurate, and no use to a cracker."],
            corporate: ["A non-believing stakeholder", "You called a frightened child a stakeholder."],
            chaos: ["Keith", "You blamed Keith, who has been through enough."],
          },
        },
        {
          ask: "How does Santa remember which chimneys he has been down?",
          punchline: "He keeps a log",
          wrong: {
            plausible: ["He has a list", "The list was right there in the song, and it was still wrong."],
            corporate: ["A shared spreadsheet", "You gave Santa a spreadsheet, and it is locked for editing by Rudolph."],
            chaos: ["He licks them", "You have Santa licking chimneys."],
          },
        },
        {
          ask: "Why did Santa's little helper see a therapist?",
          punchline: "He had low elf-esteem",
          wrong: {
            plausible: ["Seasonal overwork", "Seasonal overwork is a real problem, which is why it is not a joke."],
            corporate: ["It was in his development plan", "You put therapy in an elf's development plan."],
            chaos: ["The toys had started talking back", "You have been listening to the toys again."],
          },
        },
        {
          ask: "What does Santa have for being good at karate?",
          punchline: "A black belt",
          wrong: {
            plausible: ["A certificate", "A certificate is what karate gives you before the funny part."],
            corporate: ["An unresolved grievance", "You reported Santa to HR for karate."],
            chaos: ["A restraining order from a snowman", "You have invented a snowman with a solicitor."],
          },
        },
      ],
      0,
    ),
  },
  {
    ...shared,
    id: "cracker-snowed-in-v1",
    title: "The Snowed-In Cracker",
    cracker: "snowed-in",
    questions: questions(
      [
        {
          ask: "What do you get if you cross a snowman with a vampire?",
          punchline: "Frostbite",
          wrong: {
            plausible: ["A puddle by morning", "You applied physics to a vampire snowman."],
            corporate: ["A hostile merger", "You saw two monsters and thought of mergers."],
            chaos: ["Two of them. Run", "You did not solve the joke, you fled from it."],
          },
        },
        {
          ask: "What do snowmen wear on their heads?",
          punchline: "Ice caps",
          wrong: {
            plausible: ["An old top hat", "A top hat is exactly what they wear, and that is the trouble with you."],
            corporate: ["A company lanyard, badly", "You issued a snowman with a lanyard."],
            chaos: ["A smaller, angrier snowman", "You stacked an angry snowman on another snowman."],
          },
        },
        {
          ask: "Why are Christmas trees so bad at sewing?",
          punchline: "They keep dropping their needles",
          wrong: {
            plausible: ["They have no hands", "“They have no hands” is a fair point, coldly made."],
            corporate: ["Nobody signed off the training", "You blamed a tree's sewing on the training budget."],
            chaos: ["The baubles distract them", "You think trees are easily distracted by jewellery."],
          },
        },
        {
          ask: "Which athlete stays warmest in winter?",
          punchline: "The long jumper",
          wrong: {
            plausible: ["The marathon runner", "The marathon runner is warm, tired and not a pun."],
            corporate: ["The one hot-desking", "You sent an athlete to hot-desk."],
            chaos: ["Whoever is holding the torch", "You solved the cold with an open flame."],
          },
        },
        {
          ask: "What did the snowflake say to the fallen leaf?",
          punchline: "You are so last season",
          wrong: {
            plausible: ["Mind out, I'm landing", "You gave the snowflake good manners and no material."],
            corporate: ["Let's take this offline", "You have been in too many meetings with leaves."],
            chaos: ["Nothing. It bit him", "You think snowflakes bite."],
          },
        },
      ],
      2,
    ),
  },
  {
    ...shared,
    id: "cracker-dinner-table-v1",
    title: "The Dinner Table Cracker",
    cracker: "dinner-table",
    questions: questions(
      [
        {
          ask: "Who hides in the bakery at Christmas?",
          punchline: "A mince spy",
          wrong: {
            plausible: ["The baker, from the queue", "The baker is indeed hiding, and who could blame him."],
            corporate: ["An undercover auditor", "You sent an auditor to a bakery at Christmas."],
            chaos: ["Your uncle, since Tuesday", "You know where your uncle is and told nobody."],
          },
        },
        {
          ask: "What do you get if you eat the Christmas decorations?",
          punchline: "Tinsillitis",
          wrong: {
            plausible: ["Six hours in A&E", "Six hours in A&E is medically sound and festively bleak."],
            corporate: ["A written warning", "You gave someone a written warning for eating tinsel."],
            chaos: ["Festive from the inside", "You make eating a bauble sound like self-care."],
          },
        },
        {
          ask: "How does Good King Wenceslas like his pizza?",
          punchline: "Deep pan, crisp and even",
          wrong: {
            plausible: ["Delivered, given the snow", "Delivery in deep snow is practical, and not what the carol says."],
            corporate: ["Itemised, for expenses", "You made a king claim a pizza on expenses."],
            chaos: ["Fired from a trebuchet", "You launched a pizza at a castle."],
          },
        },
        {
          ask: "Why is a broken drum the best present?",
          punchline: "You can't beat it",
          wrong: {
            plausible: ["The neighbours get some peace", "You thought of the neighbours, which no cracker ever has."],
            corporate: ["It comes in under budget", "You judged a present on cost control."],
            chaos: ["You can keep a ham in it", "You looked at a drum and thought of ham storage."],
          },
        },
        {
          ask: "Why was the advent calendar worried?",
          punchline: "Its days were numbered",
          wrong: {
            plausible: ["Someone ate the 24th early", "Someone always eats the 24th early, and we suspect you."],
            corporate: ["It had a hard deadline", "You gave an advent calendar a delivery date."],
            chaos: ["It had seen what was behind door nine", "You have opened door nine, and you will not discuss it."],
          },
        },
      ],
      1,
    ),
  },
];

export const CRACKER_NAMES = CRACKERS.map((c) => c.cracker!) as [string, ...string[]];
