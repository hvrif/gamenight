import type { Game, S } from "../types";
import { add, allIn, nameOf, shuffle } from "../util";
import { Big, Progress, Rank } from "../ui";
import { aiPrompts } from "../ai";

const SCENARIOS = [
  "You all got caught burying a body in the park. The detective splits you up.",
  "You all burned down the school gym. Police are questioning you separately.",
  "You all got caught running an illegal underground fight club.",
  "You all poisoned the office coffee machine as a prank. Someone is in hospital.",
  "You all got caught selling haunted antiques that turned out to be cursed for real.",
  "You all robbed a bank and the getaway driver crashed into a police station.",
  "You all faked the same person's death for insurance money. Now the insurer is asking questions.",
];
const TOTAL = 5;

const reveal = (s: S): S => {
  const choices = s.hidden.choices as Record<string, string>;
  const ids = s.players.map((p) => p.id);
  const snitches = ids.filter((id) => choices[id] === "snitch");
  let totals = s.totals as Record<string, number>;
  let outcome: string;
  if (snitches.length === 0) { outcome = "loyal"; ids.forEach((id) => (totals = add(totals, id, 2))); }
  else if (snitches.length === ids.length) { outcome = "all"; ids.forEach((id) => (totals = add(totals, id, -1))); }
  else { outcome = "mixed"; ids.forEach((id) => (totals = add(totals, id, snitches.includes(id) ? 3 : -2))); }
  return { ...s, phase: "reveal", done: [], snitches, outcome, totals };
};

export const snitch: Game = {
  id: "snitch",
  title: "Snitch",
  emoji: "🐀",
  blurb: "You all got caught. Stay silent together, or sell everyone out and walk free?",
  min: 3,
  solo: true,
  prepare: (_p, theme) => aiPrompts("snitch", theme, TOTAL),
  recap(s) {
    if (s.phase !== "reveal") return null;
    const n = (ids: string[]) => ids.map((id) => nameOf(s, id)).join(", ");
    const silent = s.players.map((p) => p.id).filter((id) => !s.snitches.includes(id));
    return { key: "r" + s.round, facts: `Snitch game. Scenario: ${s.scenario} Snitches: ${n(s.snitches) || "nobody"}. Stayed silent: ${n(silent) || "nobody"}.` };
  },
  start(players, extra) {
    const sc = [...((extra as string[] | null) ?? []), ...shuffle(SCENARIOS)].slice(0, TOTAL);
    return { players, phase: "pick", done: [], round: 0, scenarios: sc, scenario: sc[0], totals: {}, snitches: [], hidden: { choices: {} } };
  },
  reduce(s, who, type, v) {
    if (s.phase === "pick") {
      if (type === "choice" && who !== "host" && (v === "snitch" || v === "silent")) {
        const choices = { ...s.hidden.choices, [who]: v };
        const n = { ...s, hidden: { choices }, done: Object.keys(choices) };
        return allIn(s.players.map((p) => p.id), n.done) ? reveal(n) : n;
      }
      if (type === "force") return reveal(s);
    }
    if (s.phase === "reveal" && type === "next") {
      if (s.round + 1 >= TOTAL) return { ...s, phase: "end" };
      const round = s.round + 1;
      return { ...s, phase: "pick", done: [], round, scenario: s.scenarios[round], snitches: [], hidden: { choices: {} } };
    }
    return s;
  },
  Host({ s, dispatch }) {
    const names = (ids: string[]) => ids.map((id) => nameOf(s, id)).join(", ");
    if (s.phase === "pick")
      return (
        <>
          <p className="muted">Round {s.round + 1}/{TOTAL}</p>
          <Big>{s.scenario}</Big>
          <p className="mid">Choose in secret: 🐀 snitch or 🤐 stay silent</p>
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    if (s.phase === "reveal") {
      const silent = s.players.filter((p: { id: string }) => !s.snitches.includes(p.id)).map((p: { id: string }) => p.id);
      return (
        <>
          <Big>
            {s.outcome === "loyal" && "🤐 Perfect loyalty. +2 each"}
            {s.outcome === "all" && "🐀 EVERYONE snitched. −1 each"}
            {s.outcome === "mixed" && "🐀 Betrayal!"}
          </Big>
          {s.outcome === "mixed" && (
            <div className="card">
              <p>🐀 Snitched (+3): <b>{names(s.snitches)}</b></p>
              <p>🤐 Stayed silent, got sold out (−2): <b>{names(silent)}</b></p>
            </div>
          )}
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.round + 1 >= TOTAL ? "Final results" : "Next"}</button>
        </>
      );
    }
    return (
      <>
        <Big>Final scores</Big>
        <Rank scores={s.totals} s={s} />
      </>
    );
  },
  Phone({ s, me, send }) {
    if (s.phase === "pick") {
      const locked = s.done.includes(me);
      return (
        <>
          <p className="muted">{s.scenario}</p>
          <button className="vote no" disabled={locked} onClick={() => send("choice", "snitch")}>🐀 Snitch</button>
          <button className="vote yes" disabled={locked} onClick={() => send("choice", "silent")}>🤐 Stay silent</button>
          {locked && <p className="muted">Locked in. Hope they do the same 😬</p>}
        </>
      );
    }
    return <Big>Look at the big screen 👀</Big>;
  },
};
