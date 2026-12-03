import { mcGame, mk, type MCItem } from "./mc";
import { shuffle } from "../util";
import { aiList } from "../ai";

const QS: [string, string, string[]][] = [
  ["Which planet is closest to the Sun?", "Mercury", ["Venus", "Mars", "Earth"]],
  ["How many bones are in the adult human body?", "206", ["186", "212", "230"]],
  ["Which country has the biggest population?", "India", ["China", "USA", "Indonesia"]],
  ["What is the chemical symbol for sodium?", "Na", ["So", "Sd", "S"]],
  ["In which year did the Titanic sink?", "1912", ["1905", "1920", "1898"]],
  ["Who wrote 1984?", "George Orwell", ["Aldous Huxley", "Ray Bradbury", "H.G. Wells"]],
  ["What is the largest organ of the human body?", "Skin", ["Liver", "Lungs", "Brain"]],
  ["Which spirit is the base of a Margarita?", "Tequila", ["Vodka", "Rum", "Gin"]],
  ["Which blood type is the universal donor?", "O negative", ["AB positive", "A negative", "O positive"]],
  ["How many hearts does an octopus have?", "3", ["1", "2", "8"]],
  ["What is the capital of Canada?", "Ottawa", ["Toronto", "Vancouver", "Montreal"]],
  ["Which country gave the Statue of Liberty to the USA?", "France", ["UK", "Spain", "Italy"]],
  ["In which city was JFK assassinated?", "Dallas", ["Houston", "Washington DC", "New York"]],
  ["Which animal kills the most humans every year?", "Mosquito", ["Shark", "Snake", "Hippo"]],
  ["What is the legal drinking age in the USA?", "21", ["18", "19", "20"]],
  ["Which drink is traditionally made from fermented honey?", "Mead", ["Cider", "Sake", "Absinthe"]],
];

export const megamind = mcGame({
  id: "megamind",
  title: "Megamind",
  emoji: "🧠",
  blurb: "Rapid-fire quiz. Answer on your phone, faster correct answers score more.",
  heading: "Megamind",
  rounds: 10,
  seconds: 15,
  builtin: () => shuffle(QS).map(([q, a, w]) => mk(q, a, w)),
  prepare: async (theme) => {
    const items = await aiList("quiz", theme, 10);
    return items?.map((x: { q: string; options: string[]; answer: number }): MCItem => ({ prompt: x.q, options: x.options, correct: x.answer })) ?? null;
  },
});
