import { useState } from "react";
import type { Game, S } from "../types";
import { add, interleave, nameOf, shuffle } from "../util";
import { Big, Rank } from "../ui";
import { aiPrompts } from "../ai";

const TOPICS = [
  "How you'd react if your ex texted 'u up?'", "How drunk you'd get at your own wedding", "How much you'd pay to delete your search history",
  "How well you'd survive a night in prison", "How fast you'd snitch on your friends", "How bad your worst night out was",
  "How you'd react if your mum read your texts", "How unhinged you'd be in a zombie apocalypse", "How much you'd lie on a first date",
  "How you'd react to finding a body in your garden", "How likely you are to cry at a funeral", "How messy you get at Christmas",
];
const MAX_ROUNDS = 6;

function Detective({ s, send }: { s: S; send: (t: string, v?: unknown) => void }) {
  const others = s.players.filter((p) => p.id !== s.who);
  const [g, setG] = useState<Record<string, number>>({});
  return (
    <>
      <h1>You&apos;re the detective 🕵️</h1>
      <p className="muted">Grill them about: {s.topic}. Then guess each number.</p>
      {others.map((p) => (
        <div key={p.id} className="opt" style={{ fontSize: "1rem" }}>
          {p.name}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <span key={n} onClick={() => setG({ ...g, [p.id]: n })} style={{ width: 34, height: 34, borderRadius: 10, display: "grid", placeItems: "center", cursor: "pointer", fontWeight: 800, background: g[p.id] === n ? "var(--pink)" : "#ffffff15" }}>{n}</span>
            ))}
          </div>
        </div>
      ))}
      <button className="vote yes" disabled={others.some((p) => !g[p.id])} onClick={() => send("guesses", g)}>🔒 Lock in my guesses</button>
    </>
  );
}

const setRound = (s: S, round: number): S => {
  const who = s.hidden.order[round] as string;
  const nums = Object.fromEntries(s.players.filter((p) => p.id !== who).map((p) => [p.id, 1 + Math.floor(Math.random() * 10)]));
  return {
    ...s, phase: "ask", done: [], round, who, topic: s.hidden.topics[round % s.hidden.topics.length], results: [],
    hidden: { ...s.hidden, nums }, priv: Object.fromEntries(Object.entries(nums).map(([id, n]) => [id, { n }])),
  };
};

export const qgame: Game = {
  id: "qgame",
  title: "The Question Game",
  emoji: "🕵️‍♂️",
  blurb: "Everyone gets a secret number 1-10. The detective grills them with questions and guesses each number.",
  min: 3,
  prepare: (_p, theme) => aiPrompts("qgame", theme, MAX_ROUNDS),
  recap(s) {
    if (s.phase !== "reveal") return null;
    const r = s.results as { id: string; n: number; g: number }[];
    return { key: "r" + s.round, facts: `Question Game. Detective ${nameOf(s, s.who)} interrogated about "${s.topic}". ${r.map((x) => `${nameOf(s, x.id)} was a ${x.n}, guessed ${x.g}`).join("; ")}.` };
  },
  start(players, extra, teams) {
    const order = interleave(players.map((p) => p.id), teams).slice(0, MAX_ROUNDS);
    const topics = [...((extra as string[] | null) ?? []), ...shuffle(TOPICS)];
    return setRound({ players, teams: teams ?? null, phase: "ask", done: [], totals: {}, total: order.length, hidden: { order, topics } } as S, 0);
  },
  reduce(s, who, type, v) {
    if (s.phase === "ask" && type === "guesses" && who === s.who && v && typeof v === "object") {
      const nums = s.hidden.nums as Record<string, number>;
      let totals = s.totals as Record<string, number>;
      const results = Object.entries(nums).map(([id, n]) => {
        const g = Number((v as Record<string, number>)[id]) || 0;
        const pts = g === n ? 300 : Math.abs(g - n) === 1 ? 100 : 0;
        totals = add(totals, s.who, pts);
        return { id, n, g, pts };
      });
      return { ...s, phase: "reveal", results, totals, priv: {} };
    }
    if (s.phase === "reveal" && type === "next") return s.round + 1 >= s.total ? { ...s, phase: "end" } : setRound(s, s.round + 1);
    return s;
  },
  Host({ s, dispatch }) {
    if (s.phase === "ask")
      return (
        <>
          <p className="muted">Round {s.round + 1}/{s.total} · Detective: {nameOf(s, s.who)}</p>
          <Big>{s.topic}</Big>
          <p className="mid">Everyone has a secret number from 1 to 10. Answer the detective&apos;s questions like your number. 1 = barely, 10 = absolutely feral.</p>
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <div className="mid">{s.topic}</div>
          {(s.results as { id: string; n: number; g: number; pts: number }[]).map((r) => (
            <div key={r.id} className={"opt" + (r.pts === 300 ? " truth" : "")}>
              {nameOf(s, r.id)} was a <b>{r.n}</b> · guessed {r.g} {r.pts ? `(+${r.pts})` : "❌"}
            </div>
          ))}
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.round + 1 >= s.total ? "Final results" : "Next detective"}</button>
        </>
      );
    return (
      <>
        <Big>Best detectives</Big>
        <Rank scores={s.totals} s={s} />
      </>
    );
  },
  Phone({ s, me, mine, send }) {
    if (s.phase === "ask") {
      if (s.who === me) return <Detective s={s} send={send} />;
      return (
        <>
          <p className="muted">Your secret number</p>
          <div className="code">{mine?.n ?? "…"}</div>
          <p className="mid">Answer {nameOf(s, s.who)}&apos;s questions like a {mine?.n ?? "?"} out of 10 on: {s.topic}</p>
        </>
      );
    }
    return <Big>Look at the big screen 👀</Big>;
  },
};
