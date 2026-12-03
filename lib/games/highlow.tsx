import type { Game, S } from "../types";
import { allIn, nameOf, pick, shuffle } from "../util";
import { Big, Rank } from "../ui";

type Item = { n: string; v: number };
const LISTS: { title: string; unit: string; items: Item[] }[] = [
  {
    title: "Country population (approx.)", unit: "M",
    items: [
      { n: "India", v: 1429 }, { n: "USA", v: 335 }, { n: "Indonesia", v: 277 }, { n: "Pakistan", v: 240 },
      { n: "Nigeria", v: 224 }, { n: "Brazil", v: 216 }, { n: "Bangladesh", v: 173 }, { n: "Russia", v: 144 },
      { n: "Mexico", v: 128 }, { n: "Japan", v: 124 }, { n: "Ethiopia", v: 126 }, { n: "Philippines", v: 117 },
      { n: "Egypt", v: 112 }, { n: "Vietnam", v: 99 }, { n: "UK", v: 67 }, { n: "France", v: 68 },
      { n: "Germany", v: 84 }, { n: "Italy", v: 59 }, { n: "Spain", v: 48 }, { n: "Canada", v: 40 },
      { n: "Australia", v: 26 }, { n: "Turkey", v: 85 }, { n: "South Korea", v: 52 }, { n: "Argentina", v: 46 },
    ],
  },
  {
    title: "Height of famous landmarks", unit: " m",
    items: [
      { n: "Burj Khalifa", v: 828 }, { n: "Eiffel Tower", v: 330 }, { n: "Empire State Building", v: 443 },
      { n: "Big Ben", v: 96 }, { n: "Statue of Liberty", v: 93 }, { n: "Great Pyramid of Giza", v: 139 },
      { n: "The Shard", v: 310 }, { n: "Tokyo Skytree", v: 634 }, { n: "CN Tower", v: 553 },
      { n: "Space Needle", v: 184 }, { n: "Leaning Tower of Pisa", v: 56 }, { n: "Christ the Redeemer", v: 38 },
      { n: "Sydney Opera House", v: 65 }, { n: "Taipei 101", v: 508 }, { n: "London Eye", v: 135 },
      { n: "The Gherkin", v: 180 }, { n: "One World Trade Center", v: 541 }, { n: "Washington Monument", v: 169 },
    ],
  },
];

const toReveal = (s: S): S => {
  const items = s.hidden.items as Item[];
  const bv = items[s.hidden.i + 1].v;
  const higher = bv > s.a.v;
  const right = (s.alive as string[]).filter((id) => s.hidden.guesses[id] === (higher ? "higher" : "lower"));
  const wrong = (s.alive as string[]).filter((id) => !right.includes(id));
  return { ...s, phase: "reveal", done: [], bv, wrong: wrong.length === s.alive.length ? [] : wrong, right, deadline: Date.now() + 4500 };
};
const advance = (s: S): S => {
  const alive = (s.alive as string[]).filter((id) => !s.wrong.includes(id));
  const items = s.hidden.items as Item[];
  const i = s.hidden.i + 1;
  if (alive.length <= 1 || i + 1 >= items.length) return { ...s, phase: "end", alive, totals: Object.fromEntries(alive.map((id) => [id, 1])), deadline: undefined };
  return { ...s, phase: "guess", done: [], alive, a: items[i], b: items[i + 1].n, wrong: [], right: [], deadline: undefined, hidden: { ...s.hidden, i, guesses: {} } };
};

export const highlow: Game = {
  id: "highlow",
  title: "Higher or Lower",
  emoji: "📈",
  blurb: "Is the next one higher or lower? Get it wrong and you are out. Last one standing wins.",
  min: 2,
  recap(s) {
    if (s.phase !== "reveal" || !s.wrong.length) return null;
    return { key: "i" + s.hidden.i, facts: `Higher or Lower: ${s.a.n} is ${s.a.v}${s.unit}, ${s.b} is ${s.bv}${s.unit}. ${s.wrong.map((id: string) => nameOf(s, id)).join(" and ")} guessed wrong and got knocked out.` };
  },
  start(players) {
    const list = pick(LISTS);
    const items = shuffle(list.items).slice(0, 15);
    return {
      players, phase: "guess", done: [], title: list.title, unit: list.unit,
      totals: {}, alive: players.map((p) => p.id), a: items[0], b: items[1].n, wrong: [], right: [],
      hidden: { items, i: 0, guesses: {} },
    };
  },
  reduce(s, who, type, v) {
    if (s.phase === "guess") {
      if (type === "guess" && s.alive.includes(who) && (v === "higher" || v === "lower")) {
        const guesses = { ...s.hidden.guesses, [who]: v };
        const n = { ...s, hidden: { ...s.hidden, guesses }, done: Object.keys(guesses) };
        return allIn(s.alive, n.done) ? toReveal(n) : n;
      }
      if (type === "force") return toReveal(s);
    }
    if (s.phase === "reveal" && type === "next") return advance(s);
    return s;
  },
  tick: (s, now) => (s.phase === "reveal" && s.deadline && now > s.deadline ? advance(s) : s),
  Host({ s, dispatch }) {
    const names = (ids: string[]) => ids.map((id) => nameOf(s, id)).join(", ");
    if (s.phase === "guess")
      return (
        <>
          <p className="muted">{s.title}</p>
          <div className="card"><div className="mid">{s.a.n}</div><Big>{s.a.v}{s.unit}</Big></div>
          <div className="mid">Is <b>{s.b}</b> higher or lower?</div>
          <p className="muted">Still in: {names(s.alive)} · {s.done.length}/{s.alive.length} answered</p>
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <p className="muted">{s.b}</p>
          <Big>{s.bv}{s.unit}</Big>
          <div className="mid">{s.bv > s.a.v ? "⬆️ Higher" : "⬇️ Lower"}</div>
          {s.wrong.length > 0 ? <p className="mid">❌ Out: {names(s.wrong)}</p> : <p className="mid">Nobody out this round!</p>}
          <button onClick={() => dispatch("next")}>Next</button>
        </>
      );
    return (
      <>
        <Big>🏆 {s.alive.length ? names(s.alive) : "Nobody"} wins!</Big>
        {s.teams && <Rank scores={s.totals} s={s} title="Share of each team still standing (×1)" />}
      </>
    );
  },
  Phone({ s, me, send }) {
    if (s.phase === "end") return <Big>{s.alive.includes(me) ? "🏆 You won!" : "Game over"}</Big>;
    if (!s.alive.includes(me)) return <Big>You are out 😅 Watch the screen</Big>;
    if (s.phase === "guess") {
      const locked = s.done.includes(me);
      return (
        <>
          <p className="muted">{s.a.n} is {s.a.v}{s.unit}</p>
          <h1>Is {s.b} …</h1>
          <button className="vote yes" disabled={locked} onClick={() => send("guess", "higher")}>⬆️ Higher</button>
          <button className="vote no" disabled={locked} onClick={() => send("guess", "lower")}>⬇️ Lower</button>
          {locked && <p className="muted">Locked in ✔</p>}
        </>
      );
    }
    return <Big>{s.right.includes(me) ? "✅ Correct!" : s.wrong.includes(me) ? "❌ Wrong — you are out" : "…"}</Big>;
  },
};
