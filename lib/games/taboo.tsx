import type { Game, S } from "../types";
import { add, interleave, nameOf, pick, secsLeft, shuffle } from "../util";
import { Big, Rank } from "../ui";
import { call } from "../ai";

type Card = { word: string; taboo: string[] };
const CARDS: Card[] = [
  { word: "Hangover", taboo: ["Drink", "Headache", "Morning"] }, { word: "Funeral", taboo: ["Dead", "Coffin", "Burial"] },
  { word: "Prison", taboo: ["Jail", "Crime", "Bars"] }, { word: "Divorce", taboo: ["Marriage", "Split", "Lawyer"] },
  { word: "Tinder", taboo: ["Dating", "App", "Swipe"] }, { word: "Vampire", taboo: ["Blood", "Bite", "Dracula"] },
  { word: "Kebab", taboo: ["Meat", "Takeaway", "Drunk"] }, { word: "Zombie", taboo: ["Dead", "Brains", "Walking"] },
  { word: "Casino", taboo: ["Gamble", "Money", "Vegas"] }, { word: "Ghost", taboo: ["Spirit", "Haunted", "Boo"] },
  { word: "Pub", taboo: ["Beer", "Drink", "Bar"] }, { word: "Ex", taboo: ["Boyfriend", "Girlfriend", "Former"] },
  { word: "Speed camera", taboo: ["Fast", "Ticket", "Police"] }, { word: "Murder", taboo: ["Kill", "Death", "Crime"] },
  { word: "Hospital", taboo: ["Doctor", "Nurse", "Sick"] }, { word: "Wedding", taboo: ["Marriage", "Bride", "Ring"] },
  { word: "Tattoo", taboo: ["Ink", "Skin", "Needle"] }, { word: "Lottery", taboo: ["Ticket", "Win", "Money"] },
  { word: "Hitman", taboo: ["Kill", "Paid", "Assassin"] }, { word: "Mugshot", taboo: ["Police", "Photo", "Arrest"] },
  { word: "Nightclub", taboo: ["Dance", "Music", "Bouncer"] }, { word: "Skeleton", taboo: ["Bones", "Skull", "Dead"] },
  { word: "Shark", taboo: ["Fish", "Teeth", "Jaws"] }, { word: "Therapist", taboo: ["Mental", "Talk", "Counsellor"] },
  { word: "Landlord", taboo: ["Rent", "Flat", "House"] },
];
const SECONDS = 60;
// "Tell Me Without Telling Me" rule die
const RULES = [
  "🤐 Silent: act it out, no talking", "1️⃣ One-syllable words only", "🙅 No hands or gestures", "🎤 Sing every clue",
  "🔢 Max 3 words per clue", "🤖 Robot voice only", "🎲 Normal rules", "🎲 Normal rules",
];

const setTurn = (s: S, turn: number): S => {
  const order = s.hidden.order as string[];
  const who = order[turn];
  let buzzer = order[(turn + 1) % order.length];
  const of = s.teams?.of as Record<string, number> | undefined;
  if (of)
    for (let k = 1; k < order.length; k++) {
      const c = order[(turn + k) % order.length];
      if (of[c] !== of[who]) { buzzer = c; break; }
    }
  return { ...s, phase: "ready", done: [], turn, who, buzzer, got: 0, log: [], rule: pick(RULES), deadline: undefined, priv: {} };
};
const show = (s: S, cur: number): S => {
  const pool = s.hidden.pool as Card[];
  const card = pool[cur % pool.length];
  return { ...s, hidden: { ...s.hidden, cur }, priv: { [s.who]: card, [s.buzzer]: card } };
};
const step = (s: S, result: "got" | "skip" | "buzz"): S => {
  const card = (s.hidden.pool as Card[])[s.hidden.cur % s.hidden.pool.length];
  const pts = result === "got" ? 1 : result === "buzz" ? -1 : 0;
  return show({ ...s, got: s.got + pts, totals: pts ? add(s.totals, s.who, pts) : s.totals, log: [...s.log, { w: card.word, r: result }] }, s.hidden.cur + 1);
};

export const taboo: Game = {
  id: "taboo",
  title: "Guess the Word",
  emoji: "🗣️",
  blurb: "Describe the word without saying it or the banned words. Everyone shouts guesses. 60 seconds.",
  min: 3,
  prepare: async (_p, theme) => {
    const d = await call({ task: "taboo", theme, n: 30 });
    return Array.isArray(d?.items) && d.items.length >= 5 ? d.items : null;
  },
  recap(s) {
    if (s.phase !== "result") return null;
    const buzzed = s.log.filter((x: { r: string }) => x.r === "buzz").length;
    return { key: "t" + s.turn, facts: `Guess the Word: ${nameOf(s, s.who)} described words for 60 seconds and scored ${s.got}${buzzed ? `, getting buzzed ${buzzed} times for saying banned words` : ""}.` };
  },
  start(players, extra, teams) {
    const pool = [...((extra as Card[] | null) ?? []), ...shuffle(CARDS)];
    const order = interleave(players.map((p) => p.id), teams);
    return setTurn({ players, teams: teams ?? null, phase: "ready", done: [], totals: {}, total: order.length, hidden: { order, pool, cur: 0 } } as S, 0);
  },
  reduce(s, who, type) {
    if (s.phase === "ready" && type === "go" && (who === s.who || who === "host"))
      return show({ ...s, phase: "play", deadline: Date.now() + SECONDS * 1000 }, s.hidden.cur);
    if (s.phase === "play") {
      if ((type === "got" || type === "skip") && who === s.who) return step(s, type);
      if (type === "buzz" && (who === s.buzzer || who === "host")) return step(s, "buzz");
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
          <Big>🗣️ {who} is describing</Big>
          <div className="card"><p className="muted" style={{ margin: 0 }}>🎲 Rule this turn</p><div className="mid">{s.rule}</div></div>
          <p className="mid">{nameOf(s, s.buzzer)} has the buzzer 🚨 (sees the banned words, and buzzes rule breaks too)</p>
          <button onClick={() => dispatch("go")}>Start the clock</button>
        </>
      );
    if (s.phase === "play")
      return (
        <>
          <div className="code">{secsLeft(s.deadline, now)}</div>
          <Big>{who}: {s.got} {s.got === 1 ? "point" : "points"}</Big>
          <p className="mid">Shout your guesses! 🗣️ · {s.rule}</p>
          <div className="row">
            {(s.log as { w: string; r: string }[]).slice(-6).map((x, i) => (
              <span key={i} className="chip">{x.r === "got" ? "✅" : x.r === "buzz" ? "🚨" : "⏭"}</span>
            ))}
          </div>
        </>
      );
    if (s.phase === "result")
      return (
        <>
          <Big>⏰ Time! {who} scored {s.got}</Big>
          <div className="row">
            {(s.log as { w: string; r: string }[]).map((x, i) => (
              <span key={i} className={"chip" + (x.r === "got" ? " done" : "")}>{x.r === "got" ? "✅" : x.r === "buzz" ? "🚨" : "⏭"} {x.w}</span>
            ))}
          </div>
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
    const card = mine as Card | null;
    const describer = s.who === me, buzzer = s.buzzer === me;
    if (s.phase === "ready") {
      if (describer) return (<><Big>You are describing 🗣️</Big><p className="muted">Don&apos;t say the word or the banned words. No rhymes, no &quot;sounds like&quot;.</p><button className="vote yes" onClick={() => send("go")}>START</button></>);
      if (buzzer) return <Big>You have the buzzer 🚨 Catch them saying a banned word</Big>;
      return <Big>{nameOf(s, s.who)} is up. Get ready to shout!</Big>;
    }
    if (s.phase === "play" && card && (describer || buzzer))
      return (
        <>
          <p className="mid" style={{ margin: "4px 0" }}>{s.rule}</p>
          <div className="card" style={{ padding: 18 }}>
            <div className="big" style={{ margin: "6px 0", color: "var(--gold)" }}>{card.word}</div>
            <p className="muted" style={{ margin: "8px 0 4px" }}>Banned words:</p>
            {card.taboo.map((t) => <div key={t} className="mid" style={{ margin: 4, color: "#ff7a7a" }}>🚫 {t}</div>)}
          </div>
          {describer ? (
            <>
              <button className="vote yes" onClick={() => send("got")}>✅ Got it</button>
              <button className="vote" onClick={() => send("skip")}>⏭ Skip</button>
            </>
          ) : (
            <button className="vote no" onClick={() => send("buzz")}>🚨 BUZZ! They said a banned word</button>
          )}
        </>
      );
    if (s.phase === "play") return <Big>Shout your guesses! 🗣️</Big>;
    return <Big>Look at the big screen 👀</Big>;
  },
};
