import type { Game, S } from "../types";
import { add, allIn, nameOf, shuffle, tallyOf } from "../util";
import { Big, PickPlayer, Progress, Rank } from "../ui";
import { aiPrompts } from "../ai";

const PROMPTS = [
  "get away with murder", "fake their own death", "sell a kidney for a phone upgrade", "get banned from a whole country",
  "sacrifice everyone else to survive a zombie apocalypse", "snitch under mild interrogation", "end up on a true crime podcast",
  "start a cult", "die in a stupid way", "get cancelled before lunch", "rob a bank and get caught on day one",
  "bury a body and tell nobody", "sell their friends out for 50 quid", "get arrested at a wedding", "become a dictator",
  "survive a plane crash by doing something unforgivable", "fake an illness to skip a funeral",
  "outlive everyone and be insufferable about it", "end up in a documentary called What Went Wrong", "get haunted by their own search history",
];
const TOTAL = 6;

const result = (s: S): S => {
  const tally = tallyOf(s.hidden.votes);
  let totals = s.totals;
  for (const [id, n] of Object.entries(tally)) totals = add(totals, id, n);
  return { ...s, phase: "result", done: [], tally, totals };
};

export const mostlikely: Game = {
  id: "mostlikely",
  title: "Most Likely To",
  emoji: "🗳️",
  blurb: "Who is most likely to…? Everyone votes, the screen reveals who got it.",
  min: 3,
  solo: true,
  prepare: (_p, theme) => aiPrompts("mostlikely", theme, TOTAL),
  recap(s) {
    if (s.phase !== "result") return null;
    const rows = Object.entries(s.tally as Record<string, number>).sort((a, b) => b[1] - a[1]);
    return { key: "r" + s.round, facts: `Who is most likely to ${s.prompt}? Votes: ${rows.map(([id, n]) => `${nameOf(s, id)} ${n}`).join(", ") || "none"}.` };
  },
  start(players, extra) {
    const picks = [...((extra as string[] | null) ?? []), ...shuffle(PROMPTS)].slice(0, TOTAL);
    return { players, phase: "vote", done: [], round: 0, picks, prompt: picks[0], tally: {}, totals: {}, hidden: { votes: {} } };
  },
  reduce(s, who, type, v) {
    if (s.phase === "vote") {
      if (type === "vote" && who !== "host" && v !== who) {
        const votes = { ...s.hidden.votes, [who]: v };
        const n = { ...s, hidden: { votes }, done: Object.keys(votes) };
        return allIn(s.players.map((p) => p.id), n.done) ? result(n) : n;
      }
      if (type === "force") return result(s);
    }
    if (s.phase === "result" && type === "next") {
      if (s.round + 1 >= TOTAL) return { ...s, phase: "end" };
      const round = s.round + 1;
      return { ...s, phase: "vote", done: [], round, prompt: s.picks[round], tally: {}, hidden: { votes: {} } };
    }
    return s;
  },
  Host({ s, dispatch }) {
    if (s.phase === "vote")
      return (
        <>
          <p className="muted">Round {s.round + 1}/{TOTAL}</p>
          <Big>Who is most likely to {s.prompt}?</Big>
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    if (s.phase === "result") {
      const rows = Object.entries(s.tally as Record<string, number>).sort((a, b) => b[1] - a[1]);
      const max = rows[0]?.[1] ?? 1;
      return (
        <>
          <p className="muted">Most likely to {s.prompt}</p>
          <Big>🏆 {rows.length ? nameOf(s, rows[0][0]) : "Nobody"}</Big>
          <div className="card">
            {rows.map(([id, n]) => (
              <div key={id} style={{ textAlign: "left", margin: "10px 0", fontSize: "1.4rem" }}>
                {nameOf(s, id)} — {n}
                <div className="bar" style={{ width: `${(n / max) * 100}%` }} />
              </div>
            ))}
          </div>
          <button onClick={() => dispatch("next")}>{s.round + 1 >= TOTAL ? "Final results" : "Next"}</button>
        </>
      );
    }
    return (
      <>
        <Big>Times voted most likely</Big>
        <Rank scores={s.totals} s={s} />
      </>
    );
  },
  Phone({ s, me, send }) {
    if (s.phase === "vote")
      return (
        <>
          <p className="muted">Who is most likely to…</p>
          <h1>{s.prompt}?</h1>
          <PickPlayer s={s} me={me} send={send} />
        </>
      );
    return <Big>Look at the big screen 👀</Big>;
  },
};
