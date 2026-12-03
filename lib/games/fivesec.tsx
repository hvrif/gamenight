import type { Game, S } from "../types";
import { add, allIn, interleave, nameOf, sameTeam, secsLeft, shuffle } from "../util";
import { Big, Rank } from "../ui";
import { aiPrompts } from "../ai";

const PROMPTS = [
  "Name 3 ways to get fired instantly", "Name 3 things you should not say at a funeral", "Name 3 worst places to hide a body",
  "Name 3 things you would regret googling", "Name 3 red flags in a hostage negotiator", "Name 3 awful last words",
  "Name 3 things you never want to find in your fridge", "Name 3 ways to ruin a wedding", "Name 3 worst things to hear on a plane",
  "Name 3 reasons to be on a watchlist", "Name 3 villains who deserved better", "Name 3 ways to get banned from a country",
  "Name 3 worst things to say to a police officer", "Name 3 horror movie deaths", "Name 3 things that make a bad first date a crime scene",
  "Name 3 terrible things to put in someone's coffee as a joke", "Name 3 things you would confess in your last 5 minutes",
  "Name 3 famous dictators", "Name 3 worst ways to go out", "Name 3 things you would take to a doomsday bunker",
];

const setTurn = (s: S, turn: number): S => ({
  ...s, phase: "ready", done: [], turn, who: s.hidden.turns[turn], prompt: s.hidden.prompts[turn],
  deadline: undefined, hidden: { ...s.hidden, votes: {} },
});
const toJudge = (s: S): S => ({ ...s, phase: "judge", done: [], deadline: undefined, hidden: { ...s.hidden, votes: {} } });
const toResult = (s: S): S => {
  const v = Object.values(s.hidden.votes as Record<string, string>);
  const yes = v.filter((x) => x === "yes").length;
  const no = v.length - yes;
  const pass = yes > no;
  return { ...s, phase: "result", done: [], yes, no, pass, totals: pass ? add(s.totals, s.who, 1) : s.totals, deadline: Date.now() + 3500 };
};
const next = (s: S): S => (s.turn + 1 >= s.hidden.turns.length ? { ...s, phase: "end", deadline: undefined } : setTurn(s, s.turn + 1));

export const fivesec: Game = {
  id: "fivesec",
  title: "5 Second Rule",
  emoji: "⏱️",
  blurb: "Name 3 things in 5 seconds! Everyone else votes whether you got it.",
  min: 3,
  prepare: (players, theme) => aiPrompts("fivesec", theme, Math.min(players.length * 2, 24)),
  recap(s) {
    if (s.phase !== "result") return null;
    return { key: "t" + s.turn, facts: `${nameOf(s, s.who)} had 5 seconds for "${s.prompt}". Judges voted ${s.yes} yes and ${s.no} no, so they ${s.pass ? "passed" : "failed"}.` };
  },
  start(players, extra, teams) {
    const ids = players.map((p) => p.id);
    const turns = [...interleave(ids, teams), ...interleave(ids, teams)];
    const p = [...((extra as string[] | null) ?? []), ...shuffle(PROMPTS)];
    const ps = turns.map((_, i) => p[i % p.length]);
    return setTurn({ players, teams: teams ?? null, phase: "ready", done: [], totals: {}, total: turns.length, hidden: { turns, prompts: ps, votes: {} } } as S, 0);
  },
  reduce(s, who, type, v) {
    if (s.phase === "ready" && type === "go" && (who === s.who || who === "host"))
      return { ...s, phase: "answer", deadline: Date.now() + 5000 };
    if (s.phase === "answer" && type === "done" && (who === s.who || who === "host")) return toJudge(s);
    if (s.phase === "judge") {
      const others = s.players.map((p) => p.id).filter((id) => id !== s.who);
      const rivals = others.filter((id) => !sameTeam(s, id, s.who));
      const judges = rivals.length ? rivals : others;
      if (type === "vote" && judges.includes(who) && (v === "yes" || v === "no")) {
        const votes = { ...s.hidden.votes, [who]: v };
        const n = { ...s, hidden: { ...s.hidden, votes }, done: Object.keys(votes) };
        return allIn(judges, n.done) ? toResult(n) : n;
      }
      if (type === "force") return toResult(s);
    }
    if (s.phase === "result" && type === "next") return next(s);
    return s;
  },
  tick(s, now) {
    if (!s.deadline || now <= s.deadline) return s;
    if (s.phase === "answer") return toJudge(s);
    if (s.phase === "result") return next(s);
    return s;
  },
  Host({ s, now, dispatch }) {
    const who = nameOf(s, s.who);
    if (s.phase === "ready")
      return (
        <>
          <p className="muted">Turn {s.turn + 1}/{s.total}</p>
          <Big>{who}, you are up!</Big>
          <p className="muted">Tap GO on your phone when ready.</p>
          <button onClick={() => dispatch("go")}>Start for {who}</button>
        </>
      );
    if (s.phase === "answer")
      return (
        <>
          <p className="muted">{who}</p>
          <Big>{s.prompt}</Big>
          <div className="code">{secsLeft(s.deadline, now)}</div>
          <button className="ghost" onClick={() => dispatch("done")}>Done early</button>
        </>
      );
    if (s.phase === "judge")
      return (
        <>
          <p className="muted">{who}: {s.prompt}</p>
          <Big>Did they get it? Vote on your phone!</Big>
          <p className="muted">{s.done.length} voted</p>
          <button className="ghost" onClick={() => dispatch("force")}>Count votes now</button>
        </>
      );
    if (s.phase === "result")
      return (
        <>
          <Big>{s.pass ? `✅ ${who} got it!` : `❌ ${who} missed it`}</Big>
          <p className="muted">{s.yes} yes · {s.no} no</p>
          <Rank scores={s.totals} s={s} />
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
    const mine = s.who === me;
    if (s.phase === "ready")
      return mine ? (
        <>
          <Big>You are up!</Big>
          <button className="vote yes" onClick={() => send("go")}>GO!</button>
        </>
      ) : <Big>{nameOf(s, s.who)} is up…</Big>;
    if (s.phase === "answer")
      return mine ? (
        <>
          <h1>{s.prompt}</h1>
          <p className="muted">Say it out loud — 5 seconds!</p>
          <button className="vote" onClick={() => send("done")}>Done</button>
        </>
      ) : <Big>Listen… 👂</Big>;
    if (s.phase === "judge") {
      if (mine) return <Big>Waiting for the judges…</Big>;
      if (sameTeam(s, me, s.who)) return <Big>Your teammate is up. The other team judges 🤞</Big>;
      if (s.done.includes(me)) return <p className="muted">Locked in ✔</p>;
      return (
        <>
          <p className="muted">{nameOf(s, s.who)}: {s.prompt}</p>
          <h1>Did they get it?</h1>
          <button className="vote yes" onClick={() => send("vote", "yes")}>✅ Yes</button>
          <button className="vote no" onClick={() => send("vote", "no")}>❌ No</button>
        </>
      );
    }
    return <Big>Look at the big screen 👀</Big>;
  },
};
