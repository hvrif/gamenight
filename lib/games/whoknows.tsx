import type { Game, S } from "../types";
import { add, allIn, interleave, nameOf, shuffle } from "../util";
import { Big, Progress, Rank } from "../ui";
import { aiList } from "../ai";

type Q = { q: string; options: string[] };
const QS: Q[] = [
  { q: "What's my worst habit?", options: ["Always late", "Glued to my phone", "Spending money I don't have", "Ghosting people"] },
  { q: "What would I do with £1 million tomorrow?", options: ["Quit my job that day", "Buy a stupid car", "Invest it sensibly", "Blow it in Vegas"] },
  { q: "How would I die in a horror film?", options: ["First, investigating a noise", "Tripping while running", "Splitting up the group", "Survive, then die in the sequel"] },
  { q: "What's my go-to drunk food?", options: ["Kebab", "Chicken and chips", "McDonald's", "Whatever's in the fridge"] },
  { q: "What's my biggest red flag?", options: ["Jealous", "Never replies", "Talks about my ex", "Can't commit"] },
  { q: "What would I be famous for?", options: ["A viral fail video", "Reality TV", "A crime documentary", "Something actually talented"] },
  { q: "What do I do on a night in?", options: ["Netflix and snacks", "Gaming till 3am", "Scrolling TikTok for hours", "Early night"] },
  { q: "Who would I call from prison?", options: ["My mum", "My best mate", "My ex", "A lawyer, obviously"] },
  { q: "What's my most used emoji?", options: ["😂", "💀", "❤️", "👍"] },
  { q: "What's my dream holiday?", options: ["Beach and cocktails", "Party island", "City break", "Cabin in the woods"] },
  { q: "How long would I last in the jungle?", options: ["One night", "A week", "A month", "I'd become the king"] },
  { q: "What's my toxic trait?", options: ["Overthinking", "Always right", "Holding grudges", "Being dramatic"] },
];
const MAX_TURNS = 8;

const setTurn = (s: S, turn: number): S => {
  const q = s.hidden.qs[turn % s.hidden.qs.length] as Q;
  return { ...s, phase: "answer", done: [], turn, who: s.hidden.order[turn], q: q.q, options: q.options, answer: -1, guesses: {}, hidden: { ...s.hidden, pick: -1, guesses: {} } };
};
const ready = (s: S) => s.hidden.pick >= 0 && allIn(s.players.map((p) => p.id).filter((id) => id !== s.who), Object.keys(s.hidden.guesses));
const reveal = (s: S): S => {
  const answer = s.hidden.pick as number;
  const guesses = s.hidden.guesses as Record<string, number>;
  let totals = s.totals as Record<string, number>;
  const right = Object.keys(guesses).filter((id) => guesses[id] === answer);
  right.forEach((id) => (totals = add(totals, id, 100)));
  totals = add(totals, s.who, right.length * 50);
  return { ...s, phase: "reveal", answer, guesses, right, totals };
};

export const whoknows: Game = {
  id: "whoknows",
  title: "Who Knows Who Best",
  emoji: "💑",
  blurb: "One player secretly answers a question about themselves. Everyone else guesses what they picked.",
  min: 3,
  prepare: async (players, theme) => {
    const d = await aiList("whoknows", theme, Math.min(players.length + 4, 10));
    return d && d.length >= 3 ? d : null;
  },
  recap(s) {
    if (s.phase !== "reveal") return null;
    return { key: "t" + s.turn, facts: `Who Knows Who Best. ${nameOf(s, s.who)} answered "${s.q}" with "${s.options[s.answer]}". ${s.right.length ? `${s.right.map((id: string) => nameOf(s, id)).join(", ")} knew it` : "Nobody guessed it"}.` };
  },
  start(players, extra, teams) {
    let order = interleave(players.map((p) => p.id), teams);
    while (order.length < 4) order = [...order, ...order];
    const qs = shuffle([...((extra as Q[] | null) ?? []), ...shuffle(QS)]);
    return setTurn({ players, teams: teams ?? null, phase: "answer", done: [], totals: {}, total: Math.min(order.length, MAX_TURNS), hidden: { order, qs } } as S, 0);
  },
  reduce(s, who, type, v) {
    if (s.phase === "answer") {
      if (type === "pick" && who === s.who && Number.isInteger(v) && v >= 0 && v < 4) {
        const n = { ...s, done: [...new Set([...s.done, who])], hidden: { ...s.hidden, pick: v } };
        return ready(n) ? reveal(n) : n;
      }
      if (type === "guess" && who !== "host" && who !== s.who && Number.isInteger(v) && v >= 0 && v < 4) {
        const n = { ...s, done: [...new Set([...s.done, who])], hidden: { ...s.hidden, guesses: { ...s.hidden.guesses, [who]: v } } };
        return ready(n) ? reveal(n) : n;
      }
      if (type === "force" && s.hidden.pick >= 0) return reveal(s);
    }
    if (s.phase === "reveal" && type === "next") return s.turn + 1 >= s.total ? { ...s, phase: "end" } : setTurn(s, s.turn + 1);
    return s;
  },
  Host({ s, dispatch }) {
    const who = nameOf(s, s.who);
    if (s.phase === "answer")
      return (
        <>
          <p className="muted">Turn {s.turn + 1}/{s.total} · 🔥 Hot seat: {who}</p>
          <Big>{s.q.replace(/\bmy\b/gi, `${who}'s`).replace(/\bI\b/g, who).replace(/\bme\b/gi, who)}</Big>
          {s.options.map((o: string, i: number) => <div key={i} className="opt">{"ABCD"[i]}. {o}</div>)}
          <p className="muted">{s.done.includes(s.who) ? `${who} has answered ✔` : `${who} is answering in secret…`}</p>
          <Progress s={s} />
          {s.done.includes(s.who) && <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>}
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <Big>{who}: &ldquo;{s.options[s.answer]}&rdquo;</Big>
          {s.options.map((o: string, i: number) => {
            const ids = Object.keys(s.guesses).filter((id) => s.guesses[id] === i);
            return (
              <div key={i} className={"opt" + (i === s.answer ? " truth" : "")}>
                {"ABCD"[i]}. {o} {ids.length > 0 && <small className="muted">· {ids.map((id) => nameOf(s, id)).join(", ")}</small>}
              </div>
            );
          })}
          <p className="muted">Right guess +100 · {who} gets +50 for each person who knew</p>
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.turn + 1 >= s.total ? "Final results" : "Next hot seat"}</button>
        </>
      );
    return (
      <>
        <Big>Who knows who best?</Big>
        <Rank scores={s.totals} s={s} />
      </>
    );
  },
  Phone({ s, me, send }) {
    if (s.phase !== "answer") return <Big>Look at the big screen 👀</Big>;
    if (s.done.includes(me)) return <Big>Locked in ✔</Big>;
    const hot = s.who === me;
    return (
      <>
        <p className="muted">{hot ? "🔥 You're in the hot seat. Answer honestly (in secret)" : `What did ${nameOf(s, s.who)} pick?`}</p>
        <h1>{s.q}</h1>
        {s.options.map((o: string, i: number) => (
          <button key={i} className="vote" onClick={() => send(hot ? "pick" : "guess", i)}>{o}</button>
        ))}
      </>
    );
  },
};
