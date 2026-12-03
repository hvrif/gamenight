// Shared timed multiple-choice engine (Megamind, Guess the Song).
import type { Game, S } from "../types";
import { add, allIn, nameOf, secsLeft, shuffle } from "../util";
import { Big, Progress, Rank } from "../ui";

export type MCItem = { prompt: string; options: string[]; correct: number };
const LETTERS = ["A", "B", "C", "D"];

// build an item with the right answer shuffled among wrong ones
export const mk = (prompt: string, right: string, wrong: string[]): MCItem => {
  const options = shuffle([right, ...wrong.slice(0, 3)]);
  return { prompt, options, correct: options.indexOf(right) };
};

type Cfg = {
  id: string; title: string; emoji: string; blurb: string; heading: string;
  rounds: number; seconds: number;
  builtin: () => MCItem[];
  prepare: (theme: string) => Promise<MCItem[] | null>;
};

export function mcGame(c: Cfg): Game {
  const ask = (s: S, i: number): S => {
    const it = s.hidden.items[i] as MCItem;
    return { ...s, phase: "ask", done: [], i, prompt: it.prompt, options: it.options, correct: -1, right: [], deadline: Date.now() + c.seconds * 1000, hidden: { ...s.hidden, answers: {}, times: {} } };
  };
  const reveal = (s: S): S => {
    const it = s.hidden.items[s.i] as MCItem;
    const { answers, times } = s.hidden as { answers: Record<string, number>; times: Record<string, number> };
    let totals = s.totals as Record<string, number>;
    const right = Object.keys(answers).filter((id) => answers[id] === it.correct);
    right.forEach((id) => {
      const left = Math.max(0, (s.deadline ?? 0) - times[id]) / (c.seconds * 1000);
      totals = add(totals, id, 100 + Math.round(100 * left));
    });
    return { ...s, phase: "reveal", done: [], correct: it.correct, right, totals, deadline: undefined };
  };
  return {
    id: c.id, title: c.title, emoji: c.emoji, blurb: c.blurb, min: 2,
    prepare: (_p, theme) => c.prepare(theme),
    recap(s) {
      if (s.phase !== "reveal") return null;
      const wrong = s.players.filter((p) => !s.right.includes(p.id)).map((p) => p.name);
      return { key: "q" + s.i, facts: `${c.title} question: "${s.prompt}" Answer: ${s.options[s.correct]}. Got it: ${s.right.map((id: string) => nameOf(s, id)).join(", ") || "nobody"}. Got it wrong: ${wrong.join(", ") || "nobody"}.` };
    },
    start(players, extra) {
      const items = [...((extra as MCItem[] | null) ?? []), ...c.builtin()].slice(0, c.rounds);
      return ask({ players, phase: "ask", done: [], totals: {}, total: items.length, hidden: { items } } as S, 0);
    },
    reduce(s, who, type, v) {
      if (s.phase === "ask") {
        if (type === "pick" && who !== "host" && Number.isInteger(v) && v >= 0 && v < 4 && s.hidden.answers[who] === undefined) {
          const answers = { ...s.hidden.answers, [who]: v };
          const n = { ...s, hidden: { ...s.hidden, answers, times: { ...s.hidden.times, [who]: Date.now() } }, done: Object.keys(answers) };
          return allIn(s.players.map((p) => p.id), n.done) ? reveal(n) : n;
        }
        if (type === "force") return reveal(s);
      }
      if (s.phase === "reveal" && type === "next") return s.i + 1 >= s.total ? { ...s, phase: "end" } : ask(s, s.i + 1);
      return s;
    },
    tick: (s, now) => (s.phase === "ask" && s.deadline && now > s.deadline ? reveal(s) : s),
    Host({ s, now, dispatch }) {
      if (s.phase === "end")
        return (
          <>
            <Big>Final scores</Big>
            <Rank scores={s.totals} s={s} />
          </>
        );
      const rev = s.phase === "reveal";
      return (
        <>
          <p className="muted">{c.heading} · {s.i + 1}/{s.total}{!rev && ` · ⏱ ${secsLeft(s.deadline, now)}s`}</p>
          <div className="mid">{s.prompt}</div>
          {(s.options as string[]).map((o, i) => (
            <div key={i} className={"opt" + (rev && i === s.correct ? " truth" : "")} style={rev && i !== s.correct ? { opacity: 0.4 } : undefined}>
              {LETTERS[i]}. {o}
            </div>
          ))}
          {!rev && (
            <>
              <Progress s={s} />
              <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
            </>
          )}
          {rev && (
            <>
              <p className="mid">✅ {s.right.map((id: string) => nameOf(s, id)).join(", ") || "Nobody got it 💀"}</p>
              <Rank scores={s.totals} s={s} />
              <button onClick={() => dispatch("next")}>{s.i + 1 >= s.total ? "Final results" : "Next"}</button>
            </>
          )}
        </>
      );
    },
    Phone({ s, me, send }) {
      if (s.phase === "ask") {
        const locked = s.done.includes(me);
        return (
          <>
            <p className="muted">{s.prompt}</p>
            {(s.options as string[]).map((o, i) => (
              <button key={i} className="vote" disabled={locked} onClick={() => send("pick", i)}>{LETTERS[i]}. {o}</button>
            ))}
            {locked && <p className="muted">Locked in ✔ faster = more points</p>}
          </>
        );
      }
      if (s.phase === "reveal") return <Big>{s.right.includes(me) ? "✅ Correct!" : "❌ Wrong 💀"}</Big>;
      return <Big>Look at the big screen 👀</Big>;
    },
  };
}
