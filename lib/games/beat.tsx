import type { Game, S } from "../types";
import { add, interleave, nameOf, secsLeft, shuffle } from "../util";
import { Big, Rank } from "../ui";
import { aiList } from "../ai";

type QA = { q: string; a: string };
const QS: QA[] = [
  { q: "Capital of Japan?", a: "Tokyo" }, { q: "How many legs does a spider have?", a: "8" },
  { q: "Which planet is the Red Planet?", a: "Mars" }, { q: "Largest ocean on Earth?", a: "Pacific" },
  { q: "Who painted the Mona Lisa?", a: "Leonardo da Vinci" }, { q: "Chemical symbol for gold?", a: "Au" },
  { q: "How many minutes in a day?", a: "1440" }, { q: "Fastest land animal?", a: "Cheetah" },
  { q: "Capital of Australia?", a: "Canberra" }, { q: "Square root of 144?", a: "12" },
  { q: "Hardest natural substance?", a: "Diamond" }, { q: "How many players per team on a football pitch?", a: "11" },
  { q: "Largest planet in the solar system?", a: "Jupiter" }, { q: "Who wrote Romeo and Juliet?", a: "Shakespeare" },
  { q: "Smallest prime number?", a: "2" }, { q: "Capital of Canada?", a: "Ottawa" },
  { q: "What gas do plants absorb?", a: "Carbon dioxide" }, { q: "How many continents are there?", a: "7" },
  { q: "Main ingredient in guacamole?", a: "Avocado" }, { q: "Currency of Japan?", a: "Yen" },
  { q: "First man on the Moon?", a: "Neil Armstrong" }, { q: "How many sides does a hexagon have?", a: "6" },
  { q: "Which spirit is made from agave?", a: "Tequila" }, { q: "Which spirit is in a mojito?", a: "Rum" },
  { q: "Legal drinking age in the USA?", a: "21" }, { q: "Year World War 2 ended?", a: "1945" },
  { q: "Year the Titanic sank?", a: "1912" }, { q: "Capital of Spain?", a: "Madrid" },
  { q: "Which planet has the most famous rings?", a: "Saturn" }, { q: "What is frozen water called?", a: "Ice" },
  { q: "Which animal kills the most humans?", a: "Mosquito" }, { q: "How many hearts does an octopus have?", a: "3" },
];
const SECONDS = 45;

const setTurn = (s: S, turn: number): S => {
  const order = s.hidden.order as string[];
  const who = order[turn];
  let judge = order[(turn + 1) % order.length];
  const of = s.teams?.of as Record<string, number> | undefined;
  if (of)
    for (let k = 1; k < order.length; k++) {
      const c = order[(turn + k) % order.length];
      if (of[c] !== of[who]) { judge = c; break; }
    }
  return { ...s, phase: "ready", done: [], turn, who, judge, got: 0, q: "", deadline: undefined, priv: {} };
};
const showQ = (s: S, cur: number): S => {
  const pool = s.hidden.pool as QA[];
  const qa = pool[cur % pool.length];
  return { ...s, q: qa.q, hidden: { ...s.hidden, cur }, priv: { [s.judge]: qa.a } };
};

export const beat: Game = {
  id: "beat",
  title: "Beat the Clock",
  emoji: "⏰",
  blurb: "Hot seat: answer as many quick-fire questions as you can in 45 seconds. The next player judges.",
  min: 2,
  prepare: (_p, theme) => aiList("beat", theme, 40),
  recap(s) {
    if (s.phase !== "result") return null;
    return { key: "t" + s.turn, facts: `${nameOf(s, s.who)} got ${s.got} quick-fire questions right in ${SECONDS} seconds on Beat the Clock.` };
  },
  start(players, extra, teams) {
    const pool = [...((extra as QA[] | null) ?? []), ...shuffle(QS)];
    const order = interleave(players.map((p) => p.id), teams);
    return setTurn({ players, teams: teams ?? null, phase: "ready", done: [], totals: {}, total: order.length, hidden: { order, pool, cur: 0 } } as S, 0);
  },
  reduce(s, who, type) {
    if (s.phase === "ready" && type === "go" && (who === s.who || who === "host"))
      return showQ({ ...s, phase: "play", deadline: Date.now() + SECONDS * 1000 }, s.hidden.cur);
    if (s.phase === "play" && (who === s.judge || who === "host")) {
      if (type === "correct") return showQ({ ...s, got: s.got + 1, totals: add(s.totals, s.who, 1) }, s.hidden.cur + 1);
      if (type === "pass") return showQ(s, s.hidden.cur + 1);
    }
    if (s.phase === "result" && type === "next") return s.turn + 1 >= s.total ? { ...s, phase: "end", priv: {} } : setTurn(s, s.turn + 1);
    return s;
  },
  tick: (s, now) => (s.phase === "play" && s.deadline && now > s.deadline ? { ...s, phase: "result", deadline: undefined, priv: {} } : s),
  Host({ s, now, dispatch }) {
    const who = nameOf(s, s.who);
    if (s.phase === "ready")
      return (
        <>
          <p className="muted">Turn {s.turn + 1}/{s.total}</p>
          <Big>🔥 {who} is in the hot seat</Big>
          <p className="mid">{nameOf(s, s.judge)} is the judge (sees the answers)</p>
          <button onClick={() => dispatch("go")}>Start the clock</button>
        </>
      );
    if (s.phase === "play")
      return (
        <>
          <div className="code">{secsLeft(s.deadline, now)}</div>
          <Big>{s.q}</Big>
          <p className="mid">{who}: {s.got} correct</p>
        </>
      );
    if (s.phase === "result")
      return (
        <>
          <Big>⏰ Time! {who} got {s.got}</Big>
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.turn + 1 >= s.total ? "Final results" : "Next player"}</button>
        </>
      );
    return (
      <>
        <Big>Final scores</Big>
        <Rank scores={s.totals} s={s} />
      </>
    );
  },
  Phone({ s, me, mine, send }) {
    const hot = s.who === me, judge = s.judge === me;
    if (s.phase === "ready") {
      if (hot) return (<><Big>You are in the hot seat 🔥</Big><button className="vote yes" onClick={() => send("go")}>START</button></>);
      if (judge) return <Big>You are the judge 🧑‍⚖️ Get ready</Big>;
      return <Big>{nameOf(s, s.who)} is up…</Big>;
    }
    if (s.phase === "play") {
      if (judge)
        return (
          <>
            <p className="muted">{s.q}</p>
            <h1>Answer: {mine ?? "…"}</h1>
            <button className="vote yes" onClick={() => send("correct")}>✅ Correct</button>
            <button className="vote no" onClick={() => send("pass")}>⏭ Wrong / Pass</button>
          </>
        );
      return hot ? <Big>Answer out loud! 🗣️</Big> : <Big>{s.q}</Big>;
    }
    return <Big>Look at the big screen 👀</Big>;
  },
};
