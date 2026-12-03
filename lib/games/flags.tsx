import type { Game, S } from "../types";
import { add, allIn, nameOf, pick, secsLeft, shuffle } from "../util";
import { Big, Progress, Rank } from "../ui";
import { aiPrompts } from "../ai";

const TRAITS = [
  "Still follows all their exes on Instagram", "Texts back instantly, every single time", "Has a Bumble bio that's just their star sign",
  "Calls their mum every day", "Has never been single for more than a month", "Wants to split the bill down to the penny",
  "Owns a gaming chair worth more than their bed", "Still has their ex's name tattooed", "Shares their location with you on day one",
  "Watches your Instagram stories but never likes posts", "Says 'I'm not like other girls/guys'", "Has a strict 10pm bedtime",
  "Says they're best friends with their ex", "Plans a holiday together after two dates", "Uses a voice note for everything",
  "Doesn't drink at all", "Asks for your phone password", "Has a 5-year plan written down",
];
const ROUNDS = 6;
const DEFEND_SECS = 40;
type Side = "red" | "green";

const setRound = (s: S, round: number): S => ({
  ...s, phase: "vote", done: [], round, trait: s.hidden.traits[round], counts: null, defender: "", side: "", flipped: [],
  deadline: undefined, hidden: { ...s.hidden, v1: {}, v2: {} },
});
const counts = (v: Record<string, Side>) => ({ red: Object.values(v).filter((x) => x === "red").length, green: Object.values(v).filter((x) => x === "green").length });

// first vote in: majority voters score, someone from the minority must defend their side
const toDefend = (s: S): S => {
  const v1 = s.hidden.v1 as Record<string, Side>;
  const c = counts(v1);
  let totals = s.totals as Record<string, number>;
  const major: Side | "" = c.red > c.green ? "red" : c.green > c.red ? "green" : "";
  if (major) Object.entries(v1).forEach(([id, v]) => v === major && (totals = add(totals, id, 50)));
  const side: Side = major ? (major === "red" ? "green" : "red") : pick<Side>(["red", "green"]);
  const pool = Object.keys(v1).filter((id) => v1[id] === side);
  const defender = pool.length ? pick(pool) : pick(s.players).id;
  const v2 = Object.fromEntries(Object.entries(v1).filter(([id]) => id !== defender));
  return { ...s, phase: "defend", done: [], counts: c, totals, side, defender, deadline: Date.now() + DEFEND_SECS * 1000, hidden: { ...s.hidden, v2 } };
};
const final = (s: S): S => {
  const v1 = s.hidden.v1 as Record<string, Side>;
  const v2 = s.hidden.v2 as Record<string, Side>;
  const flipped = Object.keys(v2).filter((id) => v2[id] === s.side && v1[id] !== s.side);
  return { ...s, phase: "final", deadline: undefined, flipped, counts2: counts(v2), totals: add(s.totals, s.defender, flipped.length * 100) };
};

export const flags: Game = {
  id: "flags",
  title: "Red Flag / Green Flag",
  emoji: "🚩",
  blurb: "Vote red or green on a dating trait. Then someone from the losing side has 40 seconds to change your minds.",
  min: 3,
  prepare: (_p, theme) => aiPrompts("flags", theme, ROUNDS),
  recap(s) {
    if (s.phase !== "final") return null;
    return { key: "r" + s.round, facts: `Red flag or green flag: "${s.trait}". First vote ${s.counts.red} red, ${s.counts.green} green. ${nameOf(s, s.defender)} defended it as a ${s.side} flag and flipped ${s.flipped.length} people${s.flipped.length ? ` (${s.flipped.map((id: string) => nameOf(s, id)).join(", ")})` : ""}.` };
  },
  start(players, extra, teams) {
    const traits = [...((extra as string[] | null) ?? []), ...shuffle(TRAITS)];
    return setRound({ players, teams: teams ?? null, phase: "vote", done: [], totals: {}, hidden: { traits } } as S, 0);
  },
  reduce(s, who, type, v) {
    if (s.phase === "vote") {
      if (type === "vote" && who !== "host" && (v === "red" || v === "green")) {
        const v1 = { ...s.hidden.v1, [who]: v };
        const n = { ...s, done: Object.keys(v1), hidden: { ...s.hidden, v1 } };
        return allIn(s.players.map((p) => p.id), n.done) ? toDefend(n) : n;
      }
      if (type === "force" && Object.keys(s.hidden.v1).length) return toDefend(s);
    }
    if (s.phase === "defend") {
      if (type === "revote" && who !== "host" && who !== s.defender && (v === "red" || v === "green") && !s.done.includes(who)) {
        const n = { ...s, done: [...s.done, who], hidden: { ...s.hidden, v2: { ...s.hidden.v2, [who]: v } } };
        return allIn(s.players.map((p) => p.id).filter((id) => id !== s.defender), n.done) ? final(n) : n;
      }
      if (type === "force") return final(s);
    }
    if (s.phase === "final" && type === "next") return s.round + 1 >= ROUNDS ? { ...s, phase: "end" } : setRound(s, s.round + 1);
    return s;
  },
  tick: (s, now) => (s.phase === "defend" && s.deadline && now > s.deadline ? final(s) : s),
  Host({ s, now, dispatch }) {
    const flag = (x: Side) => (x === "red" ? "🚩 RED" : "💚 GREEN");
    if (s.phase === "vote")
      return (
        <>
          <p className="muted">Round {s.round + 1}/{ROUNDS} · Red flag or green flag?</p>
          <Big>{s.trait}</Big>
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    if (s.phase === "defend")
      return (
        <>
          <Big>{s.trait}</Big>
          <div className="row" style={{ justifyContent: "center", fontSize: "2rem", fontFamily: "var(--display)" }}>
            <span style={{ color: "#ff4d6d" }}>🚩 {s.counts.red}</span>
            <span style={{ color: "#a3e635" }}>💚 {s.counts.green}</span>
          </div>
          <div className="card">
            <div className="mid">🎤 {nameOf(s, s.defender)}, convince them it&apos;s a {flag(s.side)} flag!</div>
            <div className="code" style={{ animation: "none" }}>{secsLeft(s.deadline, now)}</div>
          </div>
          <p className="muted">Everyone else votes again on their phone. Flip people to score.</p>
          <button className="ghost" onClick={() => dispatch("force")}>Final vote now</button>
        </>
      );
    if (s.phase === "final")
      return (
        <>
          <Big>{s.trait}</Big>
          <div className="mid">
            {nameOf(s, s.defender)} flipped {s.flipped.length} {s.flipped.length === 1 ? "person" : "people"} {s.flipped.length ? "🔥" : "💀"}
            {s.flipped.length > 0 && <> ({s.flipped.map((id: string) => nameOf(s, id)).join(", ")})</>}
          </div>
          <p className="muted">Read the room (majority first vote) +50 · each flip +100 for the defender</p>
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.round + 1 >= ROUNDS ? "Final results" : "Next flag"}</button>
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
    const buttons = (type: string) => (
      <>
        <button className="vote" style={{ background: "linear-gradient(180deg,#ff4d6d,#c9184a)" }} onClick={() => send(type, "red")}>🚩 Red flag</button>
        <button className="vote" style={{ background: "linear-gradient(180deg,#a3e635,#4d7c0f)", color: "#10200a" }} onClick={() => send(type, "green")}>💚 Green flag</button>
      </>
    );
    if (s.phase === "vote") {
      if (s.done.includes(me)) return <Big>Voted ✔</Big>;
      return (
        <>
          <h1>{s.trait}</h1>
          {buttons("vote")}
        </>
      );
    }
    if (s.phase === "defend") {
      if (s.defender === me) return <Big>🎤 You&apos;re up! Defend it as a {s.side === "red" ? "🚩 RED" : "💚 GREEN"} flag. Go!</Big>;
      if (s.done.includes(me)) return <Big>Final vote locked ✔</Big>;
      return (
        <>
          <p className="muted">Listen to {nameOf(s, s.defender)}, then vote again</p>
          <h1>{s.trait}</h1>
          {buttons("revote")}
        </>
      );
    }
    return <Big>Look at the big screen 👀</Big>;
  },
};
