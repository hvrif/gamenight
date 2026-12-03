import { useEffect, useState } from "react";
import type { Game, S } from "../types";
import { add, nameOf, pick, shuffle } from "../util";
import { Big, Rank } from "../ui";
import { aiList, aiPrompts } from "../ai";

type Q = { q: string; options: string[]; answer: number };
const QS: Q[] = [
  { q: "How many legs does a spider have?", options: ["6", "8", "10", "12"], answer: 1 },
  { q: "What's the capital of Australia?", options: ["Sydney", "Melbourne", "Canberra", "Perth"], answer: 2 },
  { q: "Which planet is known as the Red Planet?", options: ["Venus", "Mars", "Jupiter", "Mercury"], answer: 1 },
  { q: "How many minutes are in a football match (no extra time)?", options: ["80", "90", "100", "120"], answer: 1 },
  { q: "What is the main ingredient in guacamole?", options: ["Avocado", "Pea", "Cucumber", "Lime"], answer: 0 },
  { q: "Which country gave us tequila?", options: ["Spain", "Brazil", "Mexico", "Cuba"], answer: 2 },
  { q: "How many sides does a hexagon have?", options: ["5", "6", "7", "8"], answer: 1 },
  { q: "What's the chemical symbol for gold?", options: ["Go", "Gd", "Au", "Ag"], answer: 2 },
  { q: "Which animal is the largest mammal?", options: ["Elephant", "Blue whale", "Giraffe", "Hippo"], answer: 1 },
  { q: "How many players are on a football team on the pitch?", options: ["9", "10", "11", "12"], answer: 2 },
  { q: "What do bees make?", options: ["Milk", "Wax only", "Honey", "Silk"], answer: 2 },
  { q: "Which is the longest river in the world (commonly cited)?", options: ["Amazon", "Nile", "Thames", "Mississippi"], answer: 1 },
  { q: "What's 9 x 7?", options: ["56", "63", "72", "49"], answer: 1 },
  { q: "Which drink is made from fermented grapes?", options: ["Cider", "Beer", "Wine", "Vodka"], answer: 2 },
  { q: "What colour is a ripe banana?", options: ["Green", "Yellow", "Red", "Blue"], answer: 1 },
  { q: "How many hours are in two days?", options: ["24", "36", "48", "72"], answer: 2 },
  { q: "Which city is home to the Eiffel Tower?", options: ["Rome", "Paris", "Madrid", "Berlin"], answer: 1 },
  { q: "What's the freezing point of water in Celsius?", options: ["0", "10", "-10", "32"], answer: 0 },
  { q: "Which instrument has 88 keys?", options: ["Guitar", "Piano", "Violin", "Drum"], answer: 1 },
  { q: "What's 15% of 200?", options: ["15", "20", "30", "45"], answer: 2 },
  { q: "Which ocean is the biggest?", options: ["Atlantic", "Indian", "Arctic", "Pacific"], answer: 3 },
  { q: "How many days are in a leap year?", options: ["364", "365", "366", "367"], answer: 2 },
  { q: "What gas do plants breathe in?", options: ["Oxygen", "Carbon dioxide", "Helium", "Nitrogen"], answer: 1 },
  { q: "Which country has the city of Tokyo?", options: ["China", "Korea", "Japan", "Thailand"], answer: 2 },
];
const FORFEITS = [
  "Finish your drink 🍻", "Read your last text out loud", "Show the last photo in your camera roll", "Do your best impression of someone in the room",
  "Speak in an accent until the next round", "Tell the group your most embarrassing story", "Let the group scroll your Spotify history",
  "Do 10 push-ups", "Swap an item of clothing with the person on your right", "Let the group pick your next drink",
];
const ROUNDS = 5;
const LOCK_MS = 3000;
const fuse = () => Date.now() + 25000 + Math.floor(Math.random() * 35000); // 25-60s, secret

// next question for whoever holds the bomb (options shuffled, answer kept host-only)
const ask = (s: S): S => {
  const qs = s.hidden.qs as Q[];
  const qi = (s.hidden.qi + 1) % qs.length;
  const q = qs[qi];
  const order = shuffle([0, 1, 2, 3]);
  return { ...s, stage: "answer", lock: 0, q: q.q, options: order.map((i) => q.options[i]), hidden: { ...s.hidden, qi, answer: order.indexOf(q.answer) } };
};
const newRound = (s: S, round: number, holder: string): S =>
  ask({ ...s, phase: "play", done: [], round, holder, from: "", passes: 0, loser: "", forfeit: "", wrong: 0, hidden: { ...s.hidden, boom: fuse() } });

// phone-side lockout (uses the phone's own clock, so device clock differences don't matter)
function Answer({ s, send }: { s: S; send: (t: string, v?: unknown) => void }) {
  const [until, setUntil] = useState(0);
  const [, setT] = useState(0);
  useEffect(() => {
    if (s.lock) setUntil(Date.now() + LOCK_MS);
  }, [s.lock]);
  useEffect(() => {
    const t = setInterval(() => setT((x) => x + 1), 200);
    return () => clearInterval(t);
  }, []);
  const left = Math.ceil((until - Date.now()) / 1000);
  return (
    <>
      <div style={{ fontSize: "4rem", animation: "pulse .3s ease-in-out infinite alternate" }}>💣</div>
      <p className="muted">You have the bomb! Answer right to pass it on.</p>
      <h1>{s.q}</h1>
      {left > 0 && <p className="mid">❌ Wrong! Locked for {left}s…</p>}
      {s.options.map((o: string, i: number) => (
        <button key={i} className="vote" disabled={left > 0} onClick={() => send("answer", i)}>{o}</button>
      ))}
    </>
  );
}

export const bomb: Game = {
  id: "bomb",
  title: "Pass the Bomb",
  emoji: "💣",
  blurb: "The bomb is on your phone. Answer a question right to pass it to whoever you want. Holding it when it blows = forfeit.",
  min: 3,
  solo: true,
  prepare: async (_p, theme) => {
    const [qs, forfeits] = await Promise.all([aiList("quiz", theme, 30), aiPrompts("forfeits", theme, 8)]);
    return qs || forfeits ? { qs, forfeits } : null;
  },
  recap(s) {
    if (s.phase !== "boom") return null;
    return { key: "r" + s.round, facts: `Pass the Bomb: the bomb blew up on ${nameOf(s, s.loser)} after ${s.passes} passes${s.from ? `; ${nameOf(s, s.from)} was the one who passed it to them` : ""}. ${s.wrong ? `They got ${s.wrong} questions wrong while holding it.` : ""} Their forfeit: ${s.forfeit}.` };
  },
  start(players, extra) {
    const qs = shuffle([...((extra?.qs as Q[] | null) ?? []), ...shuffle(QS)]);
    const forfeits = [...(extra?.forfeits ?? []), ...shuffle(FORFEITS)];
    return newRound({ players, phase: "play", done: [], totals: {}, hidden: { qs, qi: -1, forfeits } } as S, 0, pick(players).id);
  },
  reduce(s, who, type, v) {
    if (s.phase === "play" && who === s.holder) {
      if (type === "answer" && s.stage === "answer" && Date.now() >= s.lock && Number.isInteger(v)) {
        if (v === s.hidden.answer) return { ...s, stage: "pass" };
        return { ...ask(s), lock: Date.now() + LOCK_MS, wrong: s.wrong + 1 };
      }
      if (type === "pass" && s.stage === "pass" && typeof v === "string" && v !== who && s.players.some((p) => p.id === v))
        return ask({ ...s, holder: v, from: who, passes: s.passes + 1, wrong: 0 });
    }
    if (s.phase === "boom" && type === "next") return s.round + 1 >= ROUNDS ? { ...s, phase: "end" } : newRound(s, s.round + 1, s.loser);
    return s;
  },
  tick(s, now) {
    if (s.phase !== "play" || now < s.hidden.boom) return s;
    return { ...s, phase: "boom", loser: s.holder, forfeit: pick(s.hidden.forfeits as string[]), totals: add(s.totals, s.holder, -1) };
  },
  Host({ s, dispatch }) {
    if (s.phase === "play")
      return (
        <>
          <p className="muted">Round {s.round + 1}/{ROUNDS} · {s.passes} passes</p>
          <div style={{ fontSize: "7rem", animation: "pulse .35s ease-in-out infinite alternate" }}>💣</div>
          <Big>{nameOf(s, s.holder)} has the bomb</Big>
          {s.stage === "pass" ? (
            <p className="mid">✅ Correct! Choosing who gets it next…</p>
          ) : (
            <div className="card" style={{ maxWidth: 800 }}>
              <div className="mid">{s.q}</div>
              <p className="muted" style={{ marginBottom: 0 }}>{s.options.join("  ·  ")}</p>
            </div>
          )}
        </>
      );
    if (s.phase === "boom")
      return (
        <>
          <div style={{ fontSize: "8rem" }}>💥</div>
          <Big>BOOM! {nameOf(s, s.loser)} blew up</Big>
          <div className="card"><p className="muted">Forfeit</p><div className="mid">{s.forfeit}</div></div>
          <Rank scores={s.totals} s={s} title="Explosions (closest to 0 wins)" />
          <button onClick={() => dispatch("next")}>{s.round + 1 >= ROUNDS ? "Final results" : "Next bomb"}</button>
        </>
      );
    return (
      <>
        <Big>Survivors</Big>
        <Rank scores={s.totals} s={s} title="Explosions (closest to 0 wins)" />
      </>
    );
  },
  Phone({ s, me, send }) {
    if (s.phase === "play") {
      if (s.holder !== me) return <Big>💣 {nameOf(s, s.holder)} has the bomb… pray it&apos;s not coming to you</Big>;
      if (s.stage === "pass")
        return (
          <>
            <h1>✅ Correct! Pass the bomb to…</h1>
            {s.players.filter((p) => p.id !== me).map((p) => (
              <button key={p.id} className="vote" onClick={() => send("pass", p.id)}>💣 {p.name}</button>
            ))}
          </>
        );
      return <Answer s={s} send={send} />;
    }
    if (s.phase === "boom") return <Big>{s.loser === me ? `💥 You blew up! ${s.forfeit}` : "😮‍💨 Survived"}</Big>;
    return <Big>Look at the big screen 👀</Big>;
  },
};
