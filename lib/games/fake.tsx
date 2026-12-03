import { useState } from "react";
import type { Game, S } from "../types";
import { add, allIn, nameOf, shuffle } from "../util";
import { Big, Progress, Rank } from "../ui";
import { aiFakes } from "../ai";

const QS = [
  { q: "The Great Emu War of 1932 was fought by the Australian army against ______.", a: "Emus" },
  { q: "Which animal kills the most humans every year?", a: "Mosquito" },
  { q: "In Victorian times, people took photos of ______ as keepsakes.", a: "Their dead relatives" },
  { q: "Which US president kept a pet alligator in the White House?", a: "John Quincy Adams" },
  { q: "How many people died in the Great Molasses Flood of 1919?", a: "21" },
  { q: "Cleopatra lived closer in time to the ______ than to the building of the Great Pyramid.", a: "Moon landing" },
  { q: "The Dancing Plague of 1518 happened in which city?", a: "Strasbourg" },
  { q: "Napoleon was once attacked by a huge swarm of ______.", a: "Rabbits" },
  { q: "Mummy powder was once sold in Europe as ______.", a: "Medicine" },
  { q: "A group of flamingos is called a ______.", a: "Flamboyance" },
  { q: "What is the national animal of Scotland?", a: "Unicorn" },
  { q: "What colour is a polar bear's skin?", a: "Black" },
  { q: "How many hearts does an octopus have?", a: "Three" },
  { q: "A group of crows is called a ______.", a: "Murder" },
  { q: "Which country has the most pyramids in the world?", a: "Sudan" },
  { q: "What is the only food that never spoils?", a: "Honey" },
  { q: "What was the first toy ever advertised on TV?", a: "Mr. Potato Head" },
  { q: "How many noses does a slug have?", a: "Four" },
  { q: "A group of owls is called a ______.", a: "Parliament" },
  { q: "What is the only letter that does not appear in any US state name?", a: "Q" },
  { q: "The study of fungi is called ______.", a: "Mycology" },
];
const TOTAL = 5;

const toPick = (s: S): S => {
  const truth = s.hidden.qs[s.round].a as string;
  const fakes = Object.entries(s.hidden.answers as Record<string, string>).filter(
    ([, t]) => t.toLowerCase() !== truth.toLowerCase()
  );
  const taken = new Set([truth.toLowerCase(), ...fakes.map(([, t]) => t.toLowerCase())]);
  const decoys = ((s.hidden.aiFakes?.[s.round] ?? []) as string[]).filter((t) => t && !taken.has(t.toLowerCase())).map((t) => ({ t, o: "ai" }));
  const opts = shuffle([{ t: truth, o: "truth" }, ...fakes.map(([id, t]) => ({ t, o: id })), ...decoys]);
  const owners = opts.map((x) => x.o);
  return {
    ...s, phase: "pick", done: [], options: opts.map((x) => x.t),
    hidden: { ...s.hidden, owners, picks: {} },
    priv: Object.fromEntries(s.players.map((p) => [p.id, owners.indexOf(p.id)])),
  };
};
const toReveal = (s: S): S => {
  const { owners, picks } = s.hidden as { owners: string[]; picks: Record<string, number> };
  let totals = s.totals as Record<string, number>;
  const reveal = (s.options as string[]).map((text, i) => {
    const pickers = Object.entries(picks).filter(([, v]) => v === i).map(([id]) => id);
    if (owners[i] === "truth") pickers.forEach((id) => (totals = add(totals, id, 1000)));
    else if (owners[i] !== "ai") totals = add(totals, owners[i], 500 * pickers.length);
    return { text, owner: owners[i] === "truth" ? null : owners[i], pickers };
  });
  return { ...s, phase: "reveal", done: [], reveal, totals, priv: {} };
};

export function WriteBox({ send, placeholder = "Type a believable fake answer" }: { send: (t: string, v?: any) => void; placeholder?: string }) {
  const [t, setT] = useState("");
  return (
    <div className="row">
      <input value={t} maxLength={40} placeholder={placeholder} onChange={(e) => setT(e.target.value)} />
      <button disabled={!t.trim()} onClick={() => send("answer", t.trim())}>Submit</button>
    </div>
  );
}

export const fake: Game = {
  id: "fake",
  title: "Fake Answers",
  emoji: "🤥",
  blurb: "Write a believable fake answer, then spot the real one. Fool people to score.",
  min: 3,
  prepare: async () => {
    const qs = shuffle(QS).slice(0, TOTAL);
    return { qs, fakes: await aiFakes(qs) };
  },
  start(players, extra) {
    const qs = (extra?.qs as typeof QS) ?? shuffle(QS).slice(0, TOTAL);
    return { players, phase: "write", done: [], round: 0, q: qs[0].q, totals: {}, hidden: { qs, aiFakes: extra?.fakes ?? [], answers: {}, picks: {}, owners: [] } };
  },
  reduce(s, who, type, v) {
    const ids = s.players.map((p) => p.id);
    if (s.phase === "write") {
      if (type === "answer" && who !== "host" && typeof v === "string" && v.trim()) {
        const answers = { ...s.hidden.answers, [who]: v.trim().slice(0, 40) };
        const n = { ...s, hidden: { ...s.hidden, answers }, done: Object.keys(answers) };
        return allIn(ids, n.done) ? toPick(n) : n;
      }
      if (type === "force") return toPick(s);
    }
    if (s.phase === "pick") {
      if (type === "pick" && who !== "host" && Number.isInteger(v) && v >= 0 && v < s.options.length && s.hidden.owners[v] !== who) {
        const picks = { ...s.hidden.picks, [who]: v };
        const n = { ...s, hidden: { ...s.hidden, picks }, done: Object.keys(picks) };
        return allIn(ids, n.done) ? toReveal(n) : n;
      }
      if (type === "force") return toReveal(s);
    }
    if (s.phase === "reveal" && type === "next") {
      if (s.round + 1 >= TOTAL) return { ...s, phase: "end" };
      const round = s.round + 1;
      return { ...s, phase: "write", done: [], round, q: s.hidden.qs[round].q, hidden: { ...s.hidden, answers: {}, picks: {}, owners: [] } };
    }
    return s;
  },
  Host({ s, dispatch }) {
    if (s.phase === "write")
      return (
        <>
          <p className="muted">Round {s.round + 1}/{TOTAL} — write a fake answer on your phone</p>
          <Big>{s.q}</Big>
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Continue anyway</button>
        </>
      );
    if (s.phase === "pick")
      return (
        <>
          <p className="muted">Which one is the real answer?</p>
          <div className="mid">{s.q}</div>
          {(s.options as string[]).map((o, i) => <div className="opt" key={i}>{o}</div>)}
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <div className="mid">{s.q}</div>
          {(s.reveal as { text: string; owner: string | null; pickers: string[] }[]).map((r, i) => (
            <div className={"opt" + (r.owner === null ? " truth" : "")} key={i}>
              {r.text}
              <div className="muted" style={{ fontSize: "1rem" }}>
                {r.owner === null ? "✅ THE TRUTH" : r.owner === "ai" ? "🤖 AI decoy" : `🤥 written by ${nameOf(s, r.owner)}`}
                {r.pickers.length > 0 && ` · picked by ${r.pickers.map((id) => nameOf(s, id)).join(", ")}`}
              </div>
            </div>
          ))}
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.round + 1 >= TOTAL ? "Final results" : "Next question"}</button>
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
    if (s.phase === "write")
      return (
        <>
          <h1>{s.q}</h1>
          {s.done.includes(me) ? <p className="muted">Submitted ✔ waiting for others…</p> : <WriteBox send={send} />}
        </>
      );
    if (s.phase === "pick")
      return (
        <>
          <h1>Which is real?</h1>
          {(s.options as string[]).map((o, i) => (
            <button key={i} className="vote" disabled={s.done.includes(me) || mine === i} onClick={() => send("pick", i)}>
              {o}{mine === i ? " (yours)" : ""}
            </button>
          ))}
          {s.done.includes(me) && <p className="muted">Locked in ✔</p>}
        </>
      );
    return <Big>Look at the big screen 👀</Big>;
  },
};
