import type { Game, S } from "../types";
import { add, allIn, nameOf, pick, secsLeft, shuffle } from "../util";
import { Big, Progress, Rank } from "../ui";
import { aiJudge, aiPrompts } from "../ai";
import { WriteBox } from "./fake";

const CATS = [
  "Things you'd find at a crime scene", "Reasons to get kicked out of a pub", "Ways to die in a horror film",
  "Things you should never say to a police officer", "Excuses for being late to work hungover", "Words to describe your ex",
  "Things to take to a doomsday bunker", "Drinking games", "Cocktails", "Crimes", "Things in a serial killer's van",
  "Famous villains", "Things that would ruin a funeral", "Reasons to fake your own death", "Hangover cures",
];
const LETTERS = "ABCDEFGHIJKLMNOPRSTW".split("");
const TOTAL = 5;
const SECONDS = 30;

const norm = (t: string) => t.toLowerCase().replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9]/g, "");
const fallback = (letter: string, texts: string[]) => texts.map((t) => norm(t).startsWith(letter.toLowerCase()));

const newRound = (s: S, round: number): S => ({
  ...s, phase: "write", done: [], round, category: s.hidden.cats[round], letter: pick(LETTERS),
  deadline: Date.now() + SECONDS * 1000, results: [], hidden: { ...s.hidden, answers: {} },
});
const toJudge = (s: S): S => {
  const list = s.players.map((p) => ({ id: p.id, text: (s.hidden.answers[p.id] ?? "") as string }));
  return { ...s, phase: "judging", done: [], deadline: undefined, hidden: { ...s.hidden, list } };
};
const reveal = (s: S, verdict: boolean[]): S => {
  const list = s.hidden.list as { id: string; text: string }[];
  const valid = list.map((x, i) => !!x.text && !!verdict[i]);
  const counts: Record<string, number> = {};
  list.forEach((x, i) => valid[i] && (counts[norm(x.text)] = (counts[norm(x.text)] ?? 0) + 1));
  let totals = s.totals as Record<string, number>;
  const results = list.map((x, i) => {
    const points = !valid[i] ? 0 : counts[norm(x.text)] > 1 ? 50 : 100;
    totals = add(totals, x.id, points);
    return { ...x, valid: valid[i], points };
  });
  return { ...s, phase: "reveal", results, totals };
};

export const categories: Game = {
  id: "categories",
  title: "Categories",
  emoji: "🔤",
  blurb: "A category and a letter. 30 seconds to write an answer. AI judges. Unique answers score double.",
  min: 2,
  prepare: (_p, theme) => aiPrompts("categories", theme, TOTAL),
  recap(s) {
    if (s.phase !== "reveal") return null;
    const r = (s.results as { id: string; text: string; valid: boolean }[]).map((x) => `${nameOf(s, x.id)}: "${x.text || "nothing"}" (${x.valid ? "accepted" : "rejected"})`);
    return { key: "r" + s.round, facts: `Categories. Category "${s.category}", letter ${s.letter}. ${r.join("; ")}.` };
  },
  effect(s) {
    if (s.phase !== "judging") return null;
    const list = s.hidden.list as { id: string; text: string }[];
    return {
      key: "j" + s.round,
      run: async () => {
        const texts = list.map((x) => x.text);
        const filled = texts.map((t, i) => [t, i] as const).filter(([t]) => t);
        const ai = filled.length ? await aiJudge(s.category, s.letter, filled.map(([t]) => t)) : [];
        const verdict = ai ? texts.map(() => false) : fallback(s.letter, texts);
        if (ai) filled.forEach(([, i], k) => (verdict[i] = ai[k]));
        return { type: "judged", v: verdict };
      },
    };
  },
  start(players, extra) {
    const cats = [...((extra as string[] | null) ?? []), ...shuffle(CATS)].slice(0, TOTAL);
    return newRound({ players, phase: "write", done: [], totals: {}, hidden: { cats, answers: {} } } as S, 0);
  },
  reduce(s, who, type, v) {
    if (s.phase === "write") {
      if (type === "answer" && who !== "host" && typeof v === "string" && v.trim()) {
        const answers = { ...s.hidden.answers, [who]: v.trim().slice(0, 50) };
        const n = { ...s, hidden: { ...s.hidden, answers }, done: Object.keys(answers) };
        return allIn(s.players.map((p) => p.id), n.done) ? toJudge(n) : n;
      }
      if (type === "force") return toJudge(s);
    }
    if (s.phase === "judging") {
      if (type === "judged" && who === "host" && Array.isArray(v)) return reveal(s, v);
      if (type === "force") return reveal(s, fallback(s.letter, (s.hidden.list as { text: string }[]).map((x) => x.text)));
    }
    if (s.phase === "reveal" && type === "next") return s.round + 1 >= TOTAL ? { ...s, phase: "end" } : newRound(s, s.round + 1);
    return s;
  },
  tick: (s, now) => (s.phase === "write" && s.deadline && now > s.deadline ? toJudge(s) : s),
  Host({ s, now, dispatch }) {
    if (s.phase === "write")
      return (
        <>
          <p className="muted">Round {s.round + 1}/{TOTAL} · ⏱ {secsLeft(s.deadline, now)}s</p>
          <div className="mid">{s.category}</div>
          <div className="code">{s.letter}</div>
          <Progress s={s} />
        </>
      );
    if (s.phase === "judging")
      return (
        <>
          <Big>🤖 AI is judging your answers…</Big>
          <button className="ghost" onClick={() => dispatch("force")}>Skip AI (letter check only)</button>
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <div className="mid">{s.category} · {s.letter}</div>
          {(s.results as { id: string; text: string; valid: boolean; points: number }[]).map((r) => (
            <div key={r.id} className={"opt" + (r.valid ? " truth" : "")}>
              {r.valid ? "✅" : "❌"} {nameOf(s, r.id)}: {r.text || "(nothing)"} <b style={{ float: "right" }}>+{r.points}</b>
            </div>
          ))}
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.round + 1 >= TOTAL ? "Final results" : "Next round"}</button>
        </>
      );
    return (
      <>
        <Big>Final scores</Big>
        <Rank scores={s.totals} s={s} />
      </>
    );
  },
  Phone({ s, me, send }) {
    if (s.phase === "write")
      return (
        <>
          <p className="muted">{s.category}</p>
          <h1>Starts with {s.letter}</h1>
          {s.done.includes(me) ? <p className="muted">Submitted ✔</p> : <WriteBox send={send} placeholder={`Something starting with ${s.letter}`} />}
        </>
      );
    return <Big>Look at the big screen 👀</Big>;
  },
};
