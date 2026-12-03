import type { Game, S } from "../types";
import { allIn, nameOf, pick, secsLeft, tallyOf } from "../util";
import { Big, PickPlayer, Progress } from "../ui";
import { aiPrompts } from "../ai";

const WORDS = [
  "Funeral", "Morgue", "Crime scene", "Plane crash", "Prison riot", "Haunted house", "Hostage situation",
  "Cult meeting", "Divorce court", "Dentist", "Zombie outbreak", "Shipwreck", "Graveyard", "Witness protection",
  "Bank heist", "Doomsday bunker", "Electric chair", "Serial killer's basement", "Interrogation room", "Underground fight club",
];

const toVote = (s: S): S => ({ ...s, phase: "vote", done: [], deadline: undefined, hidden: { ...s.hidden, votes: {} } });
const finish = (s: S): S => {
  const tally = tallyOf(s.hidden.votes);
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  const caught = !!top[0] && top[0][0] === s.hidden.imp && (!top[1] || top[1][1] < top[0][1]);
  return { ...s, phase: "result", done: [], result: { imposter: s.hidden.imp, word: s.hidden.word, tally, caught } };
};

export const imposter: Game = {
  id: "imposter",
  title: "Imposter",
  emoji: "🕵️",
  blurb: "Everyone gets the secret word except one. Talk, then vote them out.",
  min: 3,
  solo: true,
  prepare: (_p, theme) => aiPrompts("imposter", theme, 8),
  recap(s) {
    if (s.phase !== "result") return null;
    const r = s.result;
    return { key: "res", facts: `In Imposter, the imposter was ${nameOf(s, r.imposter)} and the word was ${r.word}. The group ${r.caught ? "caught them" : "failed to catch them"}. Votes: ${Object.entries(r.tally).map(([id, n]) => `${nameOf(s, id)} ${n}`).join(", ")}.` };
  },
  start(players, extra) {
    const imp = pick(players).id;
    const word = pick((extra as string[] | null) ?? WORDS);
    return {
      players, phase: "discuss", done: [], deadline: Date.now() + 120000,
      hidden: { votes: {}, imp, word },
      priv: Object.fromEntries(players.map((p) => [p.id, p.id === imp ? "IMPOSTER" : word])),
    };
  },
  reduce(s, who, type, v) {
    if (s.phase === "discuss" && type === "skip") return toVote(s);
    if (s.phase === "vote") {
      if (type === "vote" && who !== "host" && v !== who) {
        const votes = { ...s.hidden.votes, [who]: v };
        const n = { ...s, hidden: { ...s.hidden, votes }, done: Object.keys(votes) };
        return allIn(s.players.map((p) => p.id), n.done) ? finish(n) : n;
      }
      if (type === "force") return finish(s);
    }
    return s;
  },
  tick: (s, now) => (s.phase === "discuss" && s.deadline && now > s.deadline ? toVote(s) : s),
  Host({ s, now, dispatch }) {
    if (s.phase === "discuss")
      return (
        <>
          <Big>Discuss! ⏱ {secsLeft(s.deadline, now)}s</Big>
          <p className="muted">Check your phone for the word. Take turns giving one-word hints.</p>
          <button onClick={() => dispatch("skip")}>Skip to voting</button>
        </>
      );
    if (s.phase === "vote")
      return (
        <>
          <Big>Vote on your phone!</Big>
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    const r = s.result;
    return (
      <>
        <Big>{r.caught ? "✅ Imposter caught!" : "😈 Imposter wins!"}</Big>
        <div className="card">
          The imposter was <b>{nameOf(s, r.imposter)}</b>. The word was <b>{r.word}</b>.
          <div className="row">
            {Object.entries(r.tally).map(([id, n]) => (
              <span className="chip" key={id}>{nameOf(s, id)}: {String(n)}</span>
            ))}
          </div>
        </div>
      </>
    );
  },
  Phone({ s, me, mine, send }) {
    const imp = mine === "IMPOSTER";
    if (s.phase === "discuss")
      return (
        <div className="card">
          <p className="muted">{imp ? "You are the" : "The secret word is"}</p>
          <div className="big" style={{ color: imp ? "#ff6b6b" : "#ffd84d" }}>{mine || "…"}</div>
          <p className="muted">{imp ? "Blend in. Do not get caught." : "Give a hint without saying it."}</p>
        </div>
      );
    if (s.phase === "vote")
      return (
        <>
          <h1>Who is the imposter?</h1>
          <PickPlayer s={s} me={me} send={send} />
        </>
      );
    return <Big>Look at the big screen 👀</Big>;
  },
};
