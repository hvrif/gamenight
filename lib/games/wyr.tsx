import type { Game, S } from "../types";
import { add, allIn, nameOf, shuffle } from "../util";
import { Big, Progress, Rank } from "../ui";
import { aiPairs } from "../ai";

const PAIRS: [string, string][] = [
  ["Attend your own funeral and hear what everyone really thinks", "Never die, but outlive everyone you love"],
  ["Be hunted by a serial killer for 24 hours", "Be locked in a lift with your worst ex for 24 hours"],
  ["Have your search history read out at your funeral", "Have your last 10 texts read out at your funeral"],
  ["Wake up in a morgue", "Wake up in a coffin"],
  ["Know exactly when you will die", "Know exactly how you will die"],
  ["Fight a bear with your bare hands", "Fight 10 angry swans with your bare hands"],
  ["Be the only survivor of a plane crash", "Die instantly with all your friends"],
  ["Have your worst secret leaked to the whole country", "Have your worst enemy move in with you for life"],
  ["Be famous for something terrible you did", "Be completely forgotten the day you die"],
  ["Be stuck on an island with your boss and one bullet", "Be stuck on an island alone forever"],
  ["Lose all your friends to a scandal you caused", "Lose all your money to a scam you fell for"],
  ["Survive a zombie apocalypse by betraying your best friend", "Die a hero next to your best friend"],
];
const TOTAL = 6;

const result = (s: S): S => {
  const sides: [string[], string[]] = [[], []];
  Object.entries(s.hidden.votes as Record<string, number>).forEach(([id, v]) => sides[v].push(id));
  let totals = s.totals as Record<string, number>;
  if (sides[0].length !== sides[1].length) {
    const minority = sides[0].length < sides[1].length ? sides[0] : sides[1];
    minority.forEach((id) => (totals = add(totals, id, 1)));
  }
  return { ...s, phase: "result", done: [], sides, totals };
};

export const wyr: Game = {
  id: "wyr",
  title: "Cursed Would You Rather",
  emoji: "😈",
  blurb: "Two terrible options. Pick one. The minority gets exposed.",
  min: 3,
  solo: true,
  prepare: (_p, theme) => aiPairs(TOTAL, theme),
  recap(s) {
    if (s.phase !== "result") return null;
    const names = (ids: string[]) => ids.map((id) => nameOf(s, id)).join(", ") || "nobody";
    return { key: "r" + s.round, facts: `Would you rather "${s.pair[0]}" or "${s.pair[1]}"? First option: ${names(s.sides[0])}. Second option: ${names(s.sides[1])}.` };
  },
  start(players, extra) {
    const pairs = [...((extra as [string, string][] | null) ?? []), ...shuffle(PAIRS)].slice(0, TOTAL);
    return { players, phase: "vote", done: [], round: 0, pairs, pair: pairs[0], totals: {}, sides: [[], []], hidden: { votes: {} } };
  },
  reduce(s, who, type, v) {
    if (s.phase === "vote") {
      if (type === "vote" && who !== "host" && (v === 0 || v === 1)) {
        const votes = { ...s.hidden.votes, [who]: v };
        const n = { ...s, hidden: { votes }, done: Object.keys(votes) };
        return allIn(s.players.map((p) => p.id), n.done) ? result(n) : n;
      }
      if (type === "force") return result(s);
    }
    if (s.phase === "result" && type === "next") {
      if (s.round + 1 >= TOTAL) return { ...s, phase: "end" };
      const round = s.round + 1;
      return { ...s, phase: "vote", done: [], round, pair: s.pairs[round], sides: [[], []], hidden: { votes: {} } };
    }
    return s;
  },
  Host({ s, dispatch }) {
    const names = (ids: string[]) => ids.map((id) => nameOf(s, id)).join(", ");
    if (s.phase === "vote")
      return (
        <>
          <p className="muted">Round {s.round + 1}/{TOTAL} — would you rather…</p>
          <div className="opt">🅰️ {s.pair[0]}</div>
          <div className="mid">OR</div>
          <div className="opt">🅱️ {s.pair[1]}</div>
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    if (s.phase === "result")
      return (
        <>
          {[0, 1].map((i) => (
            <div className="opt" key={i}>
              {i === 0 ? "🅰️" : "🅱️"} {s.pair[i]}
              <div className="muted" style={{ fontSize: "1.1rem" }}>
                {s.sides[i].length} · {names(s.sides[i]) || "nobody"}
                {s.sides[i].length < s.sides[1 - i].length && " 😈 minority"}
              </div>
            </div>
          ))}
          <button onClick={() => dispatch("next")}>{s.round + 1 >= TOTAL ? "Final results" : "Next"}</button>
        </>
      );
    return (
      <>
        <Big>Most unhinged</Big>
        <Rank scores={s.totals} s={s} title="Times in the minority" />
      </>
    );
  },
  Phone({ s, me, send }) {
    if (s.phase === "vote") {
      const locked = s.done.includes(me);
      return (
        <>
          <h1>Would you rather…</h1>
          <button className="vote" disabled={locked} onClick={() => send("vote", 0)}>🅰️ {s.pair[0]}</button>
          <button className="vote" disabled={locked} onClick={() => send("vote", 1)}>🅱️ {s.pair[1]}</button>
          {locked && <p className="muted">Locked in ✔ no take-backs</p>}
        </>
      );
    }
    return <Big>Look at the big screen 👀</Big>;
  },
};
