import type { Game, S } from "../types";
import { add, allIn, nameOf, sameTeam, shuffle } from "../util";
import { Big, Progress, Rank } from "../ui";
import { aiPrompts } from "../ai";
import { WriteBox } from "./fake";

const PROMPTS = [
  "The worst thing to hear from your surgeon: ___",
  "The real reason grandma's funeral got cancelled: ___",
  "Your last words, but make them awkward: ___",
  "What the detective found in the suspect's search history: ___",
  "The cult's surprisingly strict rule: ___",
  "The worst thing to yell during a hostage situation: ___",
  "Why the airline banned you for life: ___",
  "The headline that ends your career: ___",
  "What you whisper to the guy in the next prison cell: ___",
  "The worst thing to say when the priest asks if anyone objects: ___",
  "What the ghost really wants: ___",
  "The unsettling thing the dentist said before the anaesthetic: ___",
  "What was actually in the basement: ___",
  "The worst possible thing to put on a gravestone: ___",
];
const TOTAL = 5;

const fix = (p: string) => (p.includes("___") ? p : p + " ___");

const toVote = (s: S): S => {
  const entries = shuffle(Object.entries(s.hidden.answers as Record<string, string>));
  const owners = entries.map(([id]) => id);
  const blocked = (id: string) => owners.map((o, i) => (o === id || sameTeam(s, o, id) ? i : -1)).filter((i) => i >= 0);
  const needed = s.players.map((p) => p.id).filter((id) => blocked(id).length < owners.length);
  if (entries.length < 2 || !needed.length) return toReveal({ ...s, options: entries.map(([, t]) => t), hidden: { ...s.hidden, owners, votes: {} } });
  return {
    ...s, phase: "vote", done: [], options: entries.map(([, t]) => t),
    hidden: { ...s.hidden, owners, needed, votes: {} },
    priv: Object.fromEntries(s.players.map((p) => [p.id, blocked(p.id)])),
  };
};
const toReveal = (s: S): S => {
  const { owners, votes } = s.hidden as { owners: string[]; votes: Record<string, number> };
  let totals = s.totals as Record<string, number>;
  const reveal = (s.options as string[])
    .map((text, i) => {
      const voters = Object.entries(votes).filter(([, v]) => v === i).map(([id]) => id);
      totals = add(totals, owners[i], 100 * voters.length);
      return { text, owner: owners[i], voters };
    })
    .sort((a, b) => b.voters.length - a.voters.length);
  return { ...s, phase: "reveal", done: [], reveal, totals, priv: {} };
};

export const fillin: Game = {
  id: "fillin",
  title: "Sick Fill-in",
  emoji: "💀",
  blurb: "Complete the sentence with the darkest, funniest thing you can. Everyone votes for the sickest answer.",
  min: 3,
  prepare: (_p, theme) => aiPrompts("fillin", theme, TOTAL),
  recap(s) {
    if (s.phase !== "reveal" || !s.reveal?.length) return null;
    const w = s.reveal[0];
    return { key: "r" + s.round, facts: `Prompt: "${s.prompt}" Winning answer by ${nameOf(s, w.owner)}: "${w.text}" with ${w.voters.length} votes.` };
  },
  start(players, extra) {
    const prompts = [...((extra as string[] | null) ?? []).map(fix), ...shuffle(PROMPTS)].slice(0, TOTAL);
    return { players, phase: "write", done: [], round: 0, prompt: prompts[0], totals: {}, hidden: { prompts, answers: {}, owners: [], votes: {} } };
  },
  reduce(s, who, type, v) {
    const ids = s.players.map((p) => p.id);
    if (s.phase === "write") {
      if (type === "answer" && who !== "host" && typeof v === "string" && v.trim()) {
        const answers = { ...s.hidden.answers, [who]: v.trim().slice(0, 60) };
        const n = { ...s, hidden: { ...s.hidden, answers }, done: Object.keys(answers) };
        return allIn(ids, n.done) ? toVote(n) : n;
      }
      if (type === "force") return toVote(s);
    }
    if (s.phase === "vote") {
      if (type === "vote" && who !== "host" && Number.isInteger(v) && v >= 0 && v < s.options.length && s.hidden.owners[v] !== who && !sameTeam(s, s.hidden.owners[v], who)) {
        const votes = { ...s.hidden.votes, [who]: v };
        const n = { ...s, hidden: { ...s.hidden, votes }, done: Object.keys(votes) };
        return allIn(s.hidden.needed ?? ids, n.done) ? toReveal(n) : n;
      }
      if (type === "force") return toReveal(s);
    }
    if (s.phase === "reveal" && type === "next") {
      if (s.round + 1 >= TOTAL) return { ...s, phase: "end" };
      const round = s.round + 1;
      return { ...s, phase: "write", done: [], round, prompt: s.hidden.prompts[round], hidden: { ...s.hidden, answers: {}, owners: [], votes: {} } };
    }
    return s;
  },
  Host({ s, dispatch }) {
    if (s.phase === "write")
      return (
        <>
          <p className="muted">Round {s.round + 1}/{TOTAL} — write on your phone</p>
          <Big>{s.prompt}</Big>
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Continue anyway</button>
        </>
      );
    if (s.phase === "vote")
      return (
        <>
          <p className="muted">Vote for the sickest answer (not your own{s.teams ? " or your team's" : ""})</p>
          <div className="mid">{s.prompt}</div>
          {(s.options as string[]).map((o, i) => <div className="opt" key={i}>{o}</div>)}
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <div className="mid">{s.prompt}</div>
          {(s.reveal as { text: string; owner: string; voters: string[] }[]).map((r, i) => (
            <div className={"opt" + (i === 0 && r.voters.length ? " truth" : "")} key={i}>
              {r.text}
              <div className="muted" style={{ fontSize: "1rem" }}>
                by {nameOf(s, r.owner)} · {r.voters.length} vote{r.voters.length === 1 ? "" : "s"}
                {r.voters.length > 0 && ` (${r.voters.map((id) => nameOf(s, id)).join(", ")})`}
              </div>
            </div>
          ))}
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.round + 1 >= TOTAL ? "Final results" : "Next"}</button>
        </>
      );
    return (
      <>
        <Big>Sickest minds</Big>
        <Rank scores={s.totals} s={s} />
      </>
    );
  },
  Phone({ s, me, mine, send }) {
    if (s.phase === "write")
      return (
        <>
          <h1>{s.prompt}</h1>
          {s.done.includes(me) ? <p className="muted">Submitted ✔ waiting for others…</p> : <WriteBox send={send} placeholder="Be sick about it" />}
        </>
      );
    if (s.phase === "vote")
      return (
        <>
          <h1>Sickest answer?</h1>
          {(s.options as string[]).map((o, i) => (
            <button key={i} className="vote" disabled={s.done.includes(me) || (Array.isArray(mine) && mine.includes(i))} onClick={() => send("vote", i)}>
              {o}{Array.isArray(mine) && mine.includes(i) ? " 🔒" : ""}
            </button>
          ))}
          {s.done.includes(me) && <p className="muted">Locked in ✔</p>}
        </>
      );
    return <Big>Look at the big screen 👀</Big>;
  },
};
