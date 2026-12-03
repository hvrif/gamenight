import type { Game, S } from "../types";
import { add, nameOf, pick, shuffle } from "../util";
import { Big, Rank } from "../ui";
import { aiPrompts } from "../ai";

const PROMPTS = [
  "who would survive prison", "with the worst search history", "most likely to get arrested tonight", "who owes you money",
  "who'd sell you out for 50 quid", "with the worst ex", "who'd cry first in a horror film", "who'd die first in a zombie apocalypse",
  "who sends the riskiest texts", "who'd fake their own death", "who's had the most questionable night out", "who lies the most",
  "who'd join a cult", "who's secretly the most unhinged", "you'd trust to hide a body", "with the worst taste in partners",
];
const FORFEITS = [
  "Finish your drink 🍻", "Read your last text out loud", "Show the last photo in your camera roll", "Do your best impression of someone in the room",
  "Speak in an accent until the next round", "Tell the group your most embarrassing story", "Let the group scroll your Spotify history",
  "Do 10 push-ups", "Swap an item of clothing with the person on your right", "Let the group pick your next drink",
];
const ROUNDS = 5;
const fuse = () => Date.now() + 18000 + Math.floor(Math.random() * 27000); // 18-45s, secret

const newRound = (s: S, round: number, holder: string): S => ({
  ...s, phase: "play", done: [], round, holder, from: "", passes: 0, prompt: pick(s.hidden.prompts as string[]), loser: "", forfeit: "",
  hidden: { ...s.hidden, boom: fuse() },
});

export const bomb: Game = {
  id: "bomb",
  title: "Pass the Phone",
  emoji: "💣",
  blurb: "A bomb lands on your phone with a prompt. Pass it to whoever fits, fast. Holding it when it blows = forfeit.",
  min: 3,
  solo: true,
  prepare: async (_p, theme) => {
    const [prompts, forfeits] = await Promise.all([aiPrompts("passphone", theme, 12), aiPrompts("forfeits", theme, 8)]);
    return prompts || forfeits ? { prompts, forfeits } : null;
  },
  recap(s) {
    if (s.phase !== "boom") return null;
    return { key: "r" + s.round, facts: `Pass the Phone: the bomb blew up on ${nameOf(s, s.loser)} after ${s.passes} passes${s.from ? `, ${nameOf(s, s.from)} passed it to them for being someone ${s.prompt}` : ""}. Their forfeit: ${s.forfeit}.` };
  },
  start(players, extra) {
    const prompts = [...(extra?.prompts ?? []), ...PROMPTS];
    const forfeits = [...(extra?.forfeits ?? []), ...shuffle(FORFEITS)];
    return newRound({ players, phase: "play", done: [], totals: {}, hidden: { prompts, forfeits } } as S, 0, pick(players).id);
  },
  reduce(s, who, type, v) {
    if (s.phase === "play" && type === "pass" && who === s.holder && typeof v === "string" && v !== who && s.players.some((p) => p.id === v)) {
      let prompt = pick(s.hidden.prompts as string[]);
      if (prompt === s.prompt) prompt = pick(s.hidden.prompts as string[]);
      return { ...s, holder: v, from: who, passes: s.passes + 1, prompt };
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
          <div style={{ fontSize: "8rem", animation: "pulse .35s ease-in-out infinite alternate" }}>💣</div>
          <Big>{nameOf(s, s.holder)} has the bomb</Big>
          <p className="mid">Pass it to someone {s.prompt}</p>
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
      if (s.holder !== me) return <Big>💣 {nameOf(s, s.holder)} has the bomb… pray it&apos;s not you</Big>;
      return (
        <>
          <div style={{ fontSize: "5rem", animation: "pulse .3s ease-in-out infinite alternate" }}>💣</div>
          <h1>Pass it to someone {s.prompt}</h1>
          {s.players.filter((p) => p.id !== me).map((p) => (
            <button key={p.id} className="vote" onClick={() => send("pass", p.id)}>{p.name}</button>
          ))}
        </>
      );
    }
    if (s.phase === "boom") return <Big>{s.loser === me ? `💥 You blew up! ${s.forfeit}` : "😮‍💨 Survived"}</Big>;
    return <Big>Look at the big screen 👀</Big>;
  },
};
