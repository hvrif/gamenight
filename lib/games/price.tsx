import { useState } from "react";
import type { Game, S } from "../types";
import { add, allIn, nameOf, secsLeft, shuffle } from "../util";
import { Big, Progress, Rank } from "../ui";

// Real, documented sale prices (fixed historical facts, so no AI guessing).
type Item = { item: string; price: number; cur: "$" | "£" | "€" };
const ITEMS: Item[] = [
  { item: "Leonardo da Vinci's 'Salvator Mundi' painting, sold at auction in 2017", price: 450_300_000, cur: "$" },
  { item: "Neymar's transfer from Barcelona to PSG in 2017", price: 222_000_000, cur: "€" },
  { item: "Michael Jordan's 1998 NBA Finals jersey, sold in 2022", price: 10_100_000, cur: "$" },
  { item: "A T. rex skeleton nicknamed 'Stan', sold in 2020", price: 31_800_000, cur: "$" },
  { item: "A banana duct-taped to a wall (the artwork 'Comedian'), sold in 2024", price: 6_200_000, cur: "$" },
  { item: "The Pikachu Illustrator Pokémon card Logan Paul bought in 2022", price: 5_275_000, cur: "$" },
  { item: "A bottle of Macallan 1926 whisky, sold in 2023", price: 2_187_500, cur: "£" },
  { item: "Elon Musk buying Twitter in 2022", price: 44_000_000_000, cur: "$" },
  { item: "Banksy's half-shredded 'Love is in the Bin', resold in 2021", price: 18_582_000, cur: "£" },
  { item: "A 1955 Mercedes-Benz 300 SLR Uhlenhaut Coupé, sold in 2022", price: 135_000_000, cur: "€" },
  { item: "Paul Newman's own Rolex Daytona watch, sold in 2017", price: 17_752_500, cur: "$" },
  { item: "Six shirts Messi wore at the 2022 World Cup, sold together in 2023", price: 7_800_000, cur: "$" },
  { item: "Babe Ruth's 'called shot' 1932 World Series jersey, sold in 2024", price: 24_120_000, cur: "$" },
  { item: "Kanye West's prototype Nike Air Yeezy 1s from the 2008 Grammys, sold in 2021", price: 1_800_000, cur: "$" },
  { item: "A copy of Action Comics #1 (the first Superman comic), sold in 2024", price: 6_000_000, cur: "$" },
  { item: "Cristiano Ronaldo's transfer from Real Madrid to Juventus in 2018", price: 100_000_000, cur: "€" },
  { item: "The 'Pink Star' diamond, sold in 2017", price: 71_200_000, cur: "$" },
  { item: "Jeff Koons' shiny 'Rabbit' sculpture, sold in 2019", price: 91_075_000, cur: "$" },
];
const ROUNDS = 6;
const SECONDS = 45;
const money = (n: number, cur: string) => cur + Math.round(n).toLocaleString("en-GB");
const MULT: [string, number][] = [["", 1], ["thousand", 1e3], ["million", 1e6], ["billion", 1e9]];

function PriceBox({ cur, send }: { cur: string; send: (t: string, v?: unknown) => void }) {
  const [n, setN] = useState("");
  const [m, setM] = useState(1e6);
  const val = parseFloat(n.replace(/,/g, "")) * m;
  return (
    <>
      <div className="row">
        <span style={{ fontFamily: "var(--display)", fontSize: "1.6rem" }}>{cur}</span>
        <input inputMode="decimal" value={n} maxLength={10} placeholder="e.g. 4.5" onChange={(e) => setN(e.target.value.replace(/[^0-9.,]/g, ""))} style={{ flex: 1 }} />
      </div>
      <div className="row">
        {MULT.map(([label, x]) => (
          <span key={label} className={"toggle" + (m === x ? " on" : "")} onClick={() => setM(x)}>{label || "exact"}</span>
        ))}
      </div>
      <p className="mid">{val > 0 ? money(val, cur) : "…"}</p>
      <button className="vote yes" disabled={!(val > 0)} onClick={() => send("guess", val)}>🔒 Lock it in</button>
    </>
  );
}

const setRound = (s: S, round: number): S => {
  const it = s.hidden.items[round] as Item;
  return { ...s, phase: "guess", done: [], round, item: it.item, cur: it.cur, price: 0, results: [], deadline: Date.now() + SECONDS * 1000, hidden: { ...s.hidden, guesses: {} } };
};
const reveal = (s: S): S => {
  const it = s.hidden.items[s.round] as Item;
  const guesses = s.hidden.guesses as Record<string, number>;
  const off = (g: number) => Math.abs(Math.log(g / it.price));
  const results = Object.entries(guesses).map(([id, g]) => ({ id, g, off: off(g) })).sort((a, b) => a.off - b.off);
  let totals = s.totals as Record<string, number>;
  const pts = [300, 200, 100];
  const scored = results.map((r, i) => {
    const p = (pts[i] ?? 0) + (r.off <= Math.log(1.1) ? 100 : 0);
    totals = add(totals, r.id, p);
    return { ...r, pts: p };
  });
  return { ...s, phase: "reveal", price: it.price, results: scored, totals, deadline: undefined };
};

export const price: Game = {
  id: "price",
  title: "Guess the Price",
  emoji: "💷",
  blurb: "Real things that sold for ridiculous money. Guess the price on your phone. Closest wins.",
  min: 2,
  recap(s) {
    if (s.phase !== "reveal") return null;
    const r = s.results as { id: string; g: number }[];
    return { key: "r" + s.round, facts: `Guess the Price: ${s.item} went for ${money(s.price, s.cur)}. Guesses: ${r.map((x) => `${nameOf(s, x.id)} ${money(x.g, s.cur)}`).join(", ")}.` };
  },
  start(players, _extra, teams) {
    return setRound({ players, teams: teams ?? null, phase: "guess", done: [], totals: {}, hidden: { items: shuffle(ITEMS).slice(0, ROUNDS) } } as S, 0);
  },
  reduce(s, who, type, v) {
    if (s.phase === "guess") {
      if (type === "guess" && who !== "host" && typeof v === "number" && v > 0 && isFinite(v)) {
        const guesses = { ...s.hidden.guesses, [who]: v };
        const n = { ...s, done: Object.keys(guesses), hidden: { ...s.hidden, guesses } };
        return allIn(s.players.map((p) => p.id), n.done) ? reveal(n) : n;
      }
      if (type === "force") return reveal(s);
    }
    if (s.phase === "reveal" && type === "next") return s.round + 1 >= ROUNDS ? { ...s, phase: "end" } : setRound(s, s.round + 1);
    return s;
  },
  tick: (s, now) => (s.phase === "guess" && s.deadline && now > s.deadline ? reveal(s) : s),
  Host({ s, now, dispatch }) {
    if (s.phase === "guess")
      return (
        <>
          <p className="muted">Round {s.round + 1}/{ROUNDS} · ⏱ {secsLeft(s.deadline, now)}s</p>
          <div className="mid">How much was…</div>
          <Big>{s.item}?</Big>
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <div className="mid">{s.item}</div>
          <div className="code" style={{ animation: "none", fontSize: "clamp(2.5rem,7vw,5rem)" }}>{money(s.price, s.cur)}</div>
          {(s.results as { id: string; g: number; pts: number }[]).map((r, i) => (
            <div key={r.id} className={"opt" + (i === 0 ? " truth" : "")}>
              {nameOf(s, r.id)}: {money(r.g, s.cur)} {r.pts ? `(+${r.pts})` : ""}
            </div>
          ))}
          <p className="muted">Closest 300 / 200 / 100 · within 10% +100 bonus</p>
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.round + 1 >= ROUNDS ? "Final results" : "Next item"}</button>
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
    if (s.phase !== "guess") return <Big>Look at the big screen 👀</Big>;
    if (s.done.includes(me)) return <Big>Locked in ✔</Big>;
    return (
      <>
        <h1>{s.item}</h1>
        <PriceBox key={s.round} cur={s.cur} send={send} />
      </>
    );
  },
};
