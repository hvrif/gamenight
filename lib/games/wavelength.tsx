import { useState } from "react";
import type { Game, S } from "../types";
import { add, allIn, interleave, nameOf, secsLeft, shuffle } from "../util";
import { Big, Progress, Rank } from "../ui";
import { call } from "../ai";
import { WriteBox } from "./fake";

const SCALES: [string, string][] = [
  ["Harmless", "Unforgivable"], ["Red flag", "Green flag"], ["Cringe", "Iconic"], ["Survivable", "Instant death"],
  ["Overrated", "Underrated"], ["Cheap date", "Expensive date"], ["Sober activity", "Drunk activity"],
  ["Mildly illegal", "Life sentence"], ["Fine at a funeral", "Thrown out of a funeral"], ["Worst tattoo", "Best tattoo"],
  ["Smells amazing", "Smells like death"], ["Reply to your ex", "Block immediately"], ["Useless superpower", "Best superpower"],
  ["Healthy", "Will kill you"], ["Weak insult", "Devastating insult"], ["Turn-off", "Turn-on"],
];
const SECONDS = 40;
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const pointsFor = (d: number): number => (d <= 4 ? 400 : d <= 10 ? 300 : d <= 17 ? 200 : d <= 25 ? 100 : 0);

function Dial({ l, r, target, marks }: { l: string; r: string; target?: number; marks?: { n: string; v: number }[] }) {
  return (
    <div style={{ maxWidth: 900, margin: "40px auto 20px" }}>
      <div style={{ position: "relative", height: 64, borderRadius: 20, background: "linear-gradient(90deg,#22d3ee,#7c3aed,#ff2e88)", boxShadow: "0 0 30px #7c3aed88" }}>
        {target !== undefined &&
          ([[25, "#ffffff30"], [17, "#ffffff50"], [10, "#ffffff80"], [4, "#ffd84d"]] as [number, string][]).map(([w, c]) => (
            <div key={w} style={{ position: "absolute", top: 0, bottom: 0, left: `${clamp(target - w)}%`, width: `${clamp(target + w) - clamp(target - w)}%`, background: c, borderRadius: 6 }} />
          ))}
        {marks?.map((m, i) => (
          <div key={i} style={{ position: "absolute", left: `${m.v}%`, top: -30, transform: "translateX(-50%)", fontWeight: 800, fontSize: ".85rem", whiteSpace: "nowrap" }}>
            {m.n}
            <div style={{ width: 4, height: 84, background: "#fff", margin: "2px auto 0", borderRadius: 2, boxShadow: "0 0 8px #000" }} />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--display)", fontSize: "clamp(.9rem,2vw,1.3rem)", marginTop: 14 }}>
        <span>⬅ {l}</span>
        <span>{r} ➡</span>
      </div>
    </div>
  );
}

function Slider({ s, send }: { s: S; send: (t: string, v?: unknown) => void }) {
  const [v, setV] = useState(50);
  return (
    <>
      <Dial l={s.scale[0]} r={s.scale[1]} marks={[{ n: "You", v }]} />
      <input type="range" min={0} max={100} value={v} onChange={(e) => setV(Number(e.target.value))} style={{ width: "100%", accentColor: "#ff2e88", padding: 0, height: 40 }} />
      <button className="vote yes" onClick={() => send("guess", v)}>🔒 Lock it in</button>
    </>
  );
}

const setTurn = (s: S, turn: number): S => {
  const who = s.hidden.order[turn] as string;
  const scale = s.hidden.scales[turn % s.hidden.scales.length] as [string, string];
  const target = 5 + Math.floor(Math.random() * 91);
  return { ...s, phase: "clue", done: [], turn, who, scale, clue: "", target: undefined, guesses: {}, deadline: undefined, hidden: { ...s.hidden, target, guesses: {} }, priv: { [who]: { target } } };
};
const reveal = (s: S): S => {
  const target = s.hidden.target as number;
  const guesses = s.hidden.guesses as Record<string, number>;
  let totals = s.totals as Record<string, number>;
  const pts = Object.entries(guesses).map(([id, v]) => {
    const p = pointsFor(Math.abs(v - target));
    totals = add(totals, id, p);
    return p;
  });
  const avg = pts.length ? pts.reduce((a, b) => a + b, 0) / pts.length : 0;
  totals = add(totals, s.who, Math.round(avg / 2));
  return { ...s, phase: "reveal", done: [], target, guesses, totals, deadline: undefined, priv: {} };
};

export const wavelength: Game = {
  id: "wavelength",
  title: "Wavelength",
  emoji: "📡",
  blurb: "The psychic sees a secret spot on a scale and gives one clue. Everyone slides to where they think it is.",
  min: 3,
  prepare: async (players, theme) => {
    const d = await call({ task: "scales", theme, n: Math.min(players.length, 12) });
    return Array.isArray(d?.items) && d.items.length >= 3 ? d.items : null;
  },
  recap(s) {
    if (s.phase !== "reveal") return null;
    const far = Object.entries(s.guesses as Record<string, number>).sort((a, b) => Math.abs(b[1] - s.target) - Math.abs(a[1] - s.target))[0];
    return { key: "t" + s.turn, facts: `Wavelength: scale "${s.scale[0]}" to "${s.scale[1]}". ${nameOf(s, s.who)} gave the clue "${s.clue}". ${far ? `${nameOf(s, far[0])} was furthest off.` : ""}` };
  },
  start(players, extra, teams) {
    const order = interleave(players.map((p) => p.id), teams);
    const scales = [...((extra as [string, string][] | null) ?? []), ...shuffle(SCALES)];
    return setTurn({ players, teams: teams ?? null, phase: "clue", done: [], totals: {}, total: order.length, hidden: { order, scales } } as S, 0);
  },
  reduce(s, who, type, v) {
    if (s.phase === "clue" && type === "clue" && who === s.who && typeof v === "string" && v.trim())
      return { ...s, phase: "guess", clue: v.trim().slice(0, 60), deadline: Date.now() + SECONDS * 1000 };
    if (s.phase === "guess") {
      if (type === "guess" && who !== "host" && who !== s.who && typeof v === "number") {
        const guesses = { ...s.hidden.guesses, [who]: clamp(Math.round(v)) };
        const n = { ...s, hidden: { ...s.hidden, guesses }, done: Object.keys(guesses) };
        return allIn(s.players.map((p) => p.id).filter((id) => id !== s.who), n.done) ? reveal(n) : n;
      }
      if (type === "force") return reveal(s);
    }
    if (s.phase === "reveal" && type === "next") return s.turn + 1 >= s.total ? { ...s, phase: "end" } : setTurn(s, s.turn + 1);
    return s;
  },
  tick: (s, now) => (s.phase === "guess" && s.deadline && now > s.deadline ? reveal(s) : s),
  Host({ s, now, dispatch }) {
    const who = nameOf(s, s.who);
    if (s.phase === "clue")
      return (
        <>
          <p className="muted">Turn {s.turn + 1}/{s.total}</p>
          <Big>🔮 {who} is the psychic</Big>
          <Dial l={s.scale[0]} r={s.scale[1]} />
          <p className="mid">{who} is thinking of a clue…</p>
        </>
      );
    if (s.phase === "guess")
      return (
        <>
          <p className="muted">{who}&apos;s clue · ⏱ {secsLeft(s.deadline, now)}s</p>
          <Big>&ldquo;{s.clue}&rdquo;</Big>
          <Dial l={s.scale[0]} r={s.scale[1]} />
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <Big>&ldquo;{s.clue}&rdquo;</Big>
          <Dial l={s.scale[0]} r={s.scale[1]} target={s.target} marks={Object.entries(s.guesses as Record<string, number>).map(([id, v]) => ({ n: nameOf(s, id), v }))} />
          <p className="muted">🟨 bullseye 400 · then 300 / 200 / 100 · psychic gets half the average</p>
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.turn + 1 >= s.total ? "Final results" : "Next psychic"}</button>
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
    const psychic = s.who === me;
    if (s.phase === "clue") {
      if (!psychic) return <Big>🔮 {nameOf(s, s.who)} is thinking of a clue…</Big>;
      return (
        <>
          <h1>You&apos;re the psychic 🔮</h1>
          <p className="muted">The target is the yellow line. Give ONE clue that would sit there on this scale.</p>
          <Dial l={s.scale[0]} r={s.scale[1]} target={mine?.target} />
          <WriteBox send={(_t, v) => send("clue", v)} placeholder="Your clue (a thing, person, situation…)" />
        </>
      );
    }
    if (s.phase === "guess") {
      if (psychic) return <Big>Poker face 😐 They&apos;re guessing…</Big>;
      if (s.done.includes(me)) return <Big>Locked in ✔</Big>;
      return (
        <>
          <h1>&ldquo;{s.clue}&rdquo;</h1>
          <Slider s={s} send={send} />
        </>
      );
    }
    return <Big>Look at the big screen 👀</Big>;
  },
};
