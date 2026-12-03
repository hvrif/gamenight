import type { Game, S } from "../types";
import { add, nameOf, secsLeft, shuffle } from "../util";
import { Big, Rank } from "../ui";
import { aiPrompts } from "../ai";

const IDS = [
  "Darth Vader", "Shrek", "Gordon Ramsay", "Dracula", "The Joker", "Mr Bean", "Harry Potter", "Voldemort", "SpongeBob",
  "Hannibal Lecter", "Batman", "Pennywise", "Gollum", "Simon Cowell", "Jack Sparrow", "The Grinch", "Michael Myers",
  "Homer Simpson", "James Bond", "Freddy Krueger", "Elsa", "Dexter Morgan", "Tony Soprano", "Walter White",
];
const SECONDS = 240;
const POINTS = [300, 200, 150, 100];

// each player's phone gets everyone else's identity, never their own
const withPriv = (s: S): S => {
  const ids = s.hidden.ids as Record<string, string>;
  const priv: Record<string, unknown> = {};
  for (const p of s.players) {
    const known = s.done.includes(p.id) || s.out.includes(p.id) || s.phase !== "play";
    priv[p.id] = {
      self: known ? ids[p.id] ?? null : null,
      others: s.players.filter((q) => q.id !== p.id).map((q) => ({ id: q.id, who: ids[q.id] ?? "?" })),
    };
  }
  return { ...s, priv };
};
const finish = (s: S): S => withPriv({ ...s, phase: "reveal", deadline: undefined, reveal: s.hidden.ids });

export const whoami: Game = {
  id: "whoami",
  title: "Who Am I?",
  emoji: "🤔",
  blurb: "Everyone has a secret identity. Your phone shows everyone's except yours. Ask yes/no questions to work it out.",
  min: 3,
  prepare: (players, theme) => aiPrompts("whoami", theme, Math.min(players.length + 4, 20)),
  recap(s) {
    if (s.phase !== "reveal") return null;
    const ids = s.hidden.ids as Record<string, string>;
    const stuck = s.players.filter((p) => !s.done.includes(p.id)).map((p) => `${p.name} (was ${ids[p.id]})`);
    return { key: "end", facts: `Who Am I: ${s.done.map((id: string) => `${nameOf(s, id)} worked out they were ${ids[id]}`).join(", ") || "nobody worked theirs out"}. ${stuck.length ? `Never figured it out: ${stuck.join(", ")}.` : ""}` };
  },
  start(players, extra, teams) {
    const pool = shuffle([...((extra as string[] | null) ?? []), ...shuffle(IDS)].filter((x, i, a) => a.indexOf(x) === i));
    const ids = Object.fromEntries(players.map((p, i) => [p.id, pool[i % pool.length]]));
    return withPriv({ players, teams: teams ?? null, phase: "play", done: [], out: [], totals: {}, deadline: Date.now() + SECONDS * 1000, hidden: { ids } } as S);
  },
  reduce(s, who, type, v) {
    if (s.phase === "play") {
      const ids = s.hidden.ids as Record<string, string>;
      // a player who isn't the target confirms the target said their identity out loud
      if (type === "confirm" && who !== v && typeof v === "string" && ids[v] && !s.done.includes(v) && !s.out.includes(v)) {
        const totals = add(s.totals, v, POINTS[s.done.length] ?? 50);
        const n = withPriv({ ...s, done: [...s.done, v], totals });
        return n.done.length + n.out.length >= s.players.length ? finish(n) : n;
      }
      if (type === "giveup" && who !== "host" && !s.done.includes(who) && !s.out.includes(who)) {
        const n = withPriv({ ...s, out: [...s.out, who] });
        return n.done.length + n.out.length >= s.players.length ? finish(n) : n;
      }
      if (type === "force") return finish(s);
    }
    if (s.phase === "reveal" && type === "next") return { ...s, phase: "end" };
    return s;
  },
  tick: (s, now) => (s.phase === "play" && s.deadline && now > s.deadline ? finish(s) : s),
  Host({ s, now, dispatch }) {
    if (s.phase === "play")
      return (
        <>
          <div className="code">{Math.floor(secsLeft(s.deadline, now) / 60)}:{String(secsLeft(s.deadline, now) % 60).padStart(2, "0")}</div>
          <Big>Ask yes/no questions about yourself 🤔</Big>
          <p className="mid">Your phone shows everyone else&apos;s identity. When someone says theirs, tap ✅ next to their name.</p>
          {s.done.map((id: string, i: number) => (
            <div key={id} className="opt truth">#{i + 1} ✅ {nameOf(s, id)} was {s.hidden?.ids?.[id]}</div>
          ))}
          <button className="ghost" onClick={() => dispatch("force")}>End round & reveal</button>
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <Big>The big reveal</Big>
          {s.players.map((p) => (
            <div key={p.id} className={"opt" + (s.done.includes(p.id) ? " truth" : "")}>
              {s.done.includes(p.id) ? "✅" : "❌"} {p.name} was <b>{s.reveal[p.id]}</b>
            </div>
          ))}
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>Finish</button>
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
    const m = mine as { self: string | null; others: { id: string; who: string }[] } | null;
    if (s.phase !== "play") return <Big>{m?.self ? `You were ${m.self}` : "Look at the big screen 👀"}</Big>;
    return (
      <>
        <div className="card" style={{ padding: 16 }}>
          <p className="muted" style={{ margin: 0 }}>You are…</p>
          <div className="big" style={{ margin: "6px 0", color: m?.self ? "var(--lime)" : "var(--gold)" }}>{m?.self ?? "❓❓❓"}</div>
          {!m?.self && <button className="ghost" style={{ marginTop: 4 }} onClick={() => send("giveup")}>I give up, tell me</button>}
        </div>
        <p className="muted">Everyone else (don&apos;t show them!):</p>
        {m?.others.map((o) => {
          const solved = s.done.includes(o.id);
          return (
            <div key={o.id} className="opt" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: "1.1rem" }}>
              <span>{nameOf(s, o.id)}: <b>{o.who}</b></span>
              {solved ? <span>✅</span> : s.out.includes(o.id) ? <span>🏳️</span> : (
                <button className="yes" style={{ padding: "8px 12px", fontSize: ".8rem" }} onClick={() => send("confirm", o.id)}>They got it</button>
              )}
            </div>
          );
        })}
      </>
    );
  },
};
