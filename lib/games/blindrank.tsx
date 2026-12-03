import type { Game, S } from "../types";
import { add, allIn, nameOf, pick, secsLeft } from "../util";
import { Big, Progress, Rank } from "../ui";
import { aiList } from "../ai";

type RankSet = { category: string; items: string[] };
const SETS: RankSet[] = [
  { category: "Best fast food", items: ["McDonald's", "KFC", "Burger King", "Nando's", "Subway", "Five Guys", "Greggs", "Domino's", "Taco Bell", "Wendy's"] },
  { category: "Worst ways to get dumped", items: ["By text", "Over a Post-it note", "At your birthday party", "On holiday", "By their mum", "On a voice note", "At a funeral", "By being ghosted", "In front of your mates", "Via a group chat"] },
  { category: "Best superpower", items: ["Flying", "Invisibility", "Mind reading", "Teleporting", "Super strength", "Time travel", "Never getting hungover", "Talking to animals", "Infinite money", "Stopping time"] },
  { category: "Worst jobs", items: ["Sewer cleaner", "Traffic warden", "Call centre", "Clown", "Crime scene cleaner", "Debt collector", "Portable toilet cleaner", "Influencer manager", "Night shift security", "Uber driver at 3am"] },
  { category: "Best night out drinks", items: ["Jägerbomb", "Tequila shot", "Pint of lager", "Vodka Red Bull", "Espresso martini", "Prosecco", "Sambuca", "Cider", "Rum and Coke", "Water (coward)"] },
];
const SLOTS = 10;
const SECONDS = 30;

// everyone has their own secret board; each new item must go into a free slot
const withPriv = (s: S): S => ({
  ...s,
  priv: Object.fromEntries(s.players.map((p) => [p.id, { board: s.hidden.boards[p.id] ?? Array(SLOTS).fill(-1) }])),
});
const nextItem = (s: S): S => {
  // auto-place anyone who ran out of time into a random free slot
  const boards = { ...s.hidden.boards } as Record<string, number[]>;
  for (const p of s.players) {
    const b = [...(boards[p.id] ?? Array(SLOTS).fill(-1))];
    if (!b.includes(s.idx)) {
      const free = b.map((x, i) => (x === -1 ? i : -1)).filter((i) => i >= 0);
      if (free.length) b[pick(free)] = s.idx;
    }
    boards[p.id] = b;
  }
  const n = { ...s, hidden: { ...s.hidden, boards } };
  if (s.idx + 1 >= SLOTS) return finish(n);
  return withPriv({ ...n, idx: s.idx + 1, item: s.items[s.idx + 1], done: [], deadline: Date.now() + SECONDS * 1000 });
};
const finish = (s: S): S => {
  const boards = s.hidden.boards as Record<string, number[]>;
  const ids = Object.keys(boards);
  const avg = s.items.map((_: string, item: number) => ids.reduce((a, id) => a + boards[id].indexOf(item), 0) / Math.max(1, ids.length));
  const order = s.items.map((_: string, i: number) => i).sort((a: number, b: number) => avg[a] - avg[b]);
  const groupRank = (item: number) => order.indexOf(item);
  let totals = s.totals as Record<string, number>;
  for (const id of ids)
    boards[id].forEach((item, slot) => {
      const d = Math.abs(slot - groupRank(item));
      totals = add(totals, id, d === 0 ? 30 : d === 1 ? 10 : 0);
    });
  const mine = Object.fromEntries(ids.map((id) => [id, boards[id]]));
  return { ...s, phase: "reveal", done: [], deadline: undefined, order, boards: mine, totals, priv: {} };
};

export const blindrank: Game = {
  id: "blindrank",
  title: "Blind Ranking",
  emoji: "🔢",
  blurb: "Rank 10 things from best to worst, but you only see one at a time. No swapping. Score for matching the group.",
  min: 2,
  prepare: async (_p, theme) => {
    const d = await aiList("blindrank", theme, 1);
    return d?.[0]?.items?.length === SLOTS ? d[0] : null;
  },
  recap(s) {
    if (s.phase !== "reveal") return null;
    const ids = Object.keys(s.boards);
    const wild = ids.map((id) => ({ id, top: s.items[s.boards[id][0]] })).filter((x) => x.top !== s.items[s.order[0]]);
    return { key: "end", facts: `Blind Ranking "${s.category}". The group's #1 was ${s.items[s.order[0]]} and last was ${s.items[s.order[SLOTS - 1]]}. ${wild.map((x) => `${nameOf(s, x.id)} put ${x.top} at #1`).join(", ")}.` };
  },
  start(players, extra, teams) {
    const set = (extra as RankSet | null) ?? pick(SETS);
    return withPriv({
      players, teams: teams ?? null, phase: "place", done: [], totals: {}, category: set.category, items: set.items, idx: 0, item: set.items[0],
      deadline: Date.now() + SECONDS * 1000, hidden: { boards: {} },
    } as S);
  },
  reduce(s, who, type, v) {
    if (s.phase === "place") {
      if (type === "place" && who !== "host" && Number.isInteger(v) && v >= 0 && v < SLOTS) {
        const b = [...((s.hidden.boards[who] as number[]) ?? Array(SLOTS).fill(-1))];
        if (b[v] !== -1 || b.includes(s.idx)) return s;
        b[v] = s.idx;
        const n = withPriv({ ...s, done: [...s.done, who], hidden: { ...s.hidden, boards: { ...s.hidden.boards, [who]: b } } });
        return allIn(s.players.map((p) => p.id), n.done) ? nextItem(n) : n;
      }
      if (type === "force") return nextItem(s);
    }
    if (s.phase === "reveal" && type === "next") return { ...s, phase: "end" };
    return s;
  },
  tick: (s, now) => (s.phase === "place" && s.deadline && now > s.deadline ? nextItem(s) : s),
  Host({ s, now, dispatch }) {
    if (s.phase === "place")
      return (
        <>
          <p className="muted">{s.category} · item {s.idx + 1}/{SLOTS} · ⏱ {secsLeft(s.deadline, now)}s</p>
          <Big>{s.item}</Big>
          <p className="mid">Where does it go? 1 = best, 10 = worst. No swapping later 😈</p>
          <div className="row" style={{ justifyContent: "center", opacity: 0.6 }}>
            {s.items.slice(s.idx + 1).map((_: string, i: number) => <span key={i} className="toggle">❓</span>)}
          </div>
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Next item</button>
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <Big>The group&apos;s ranking: {s.category}</Big>
          {(s.order as number[]).map((item, rank) => (
            <div key={item} className={"opt" + (rank === 0 ? " truth" : "")}>#{rank + 1} {s.items[item]}</div>
          ))}
          <p className="muted">Same slot as the group +30 · one off +10</p>
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>Finish</button>
        </>
      );
    return (
      <>
        <Big>Who reads the room best?</Big>
        <Rank scores={s.totals} s={s} />
      </>
    );
  },
  Phone({ s, me, mine, send }) {
    if (s.phase !== "place") return <Big>Look at the big screen 👀</Big>;
    const board: number[] = mine?.board ?? Array(SLOTS).fill(-1);
    const placed = s.done.includes(me) || board.includes(s.idx);
    return (
      <>
        <p className="muted">{s.category}</p>
        <h1>{placed ? "Placed ✔ Waiting…" : s.item}</h1>
        {board.map((item, slot) => (
          <button
            key={slot}
            className="vote"
            disabled={placed || item !== -1}
            onClick={() => send("place", slot)}
            style={{ textAlign: "left", padding: "10px 16px", opacity: item !== -1 ? 0.75 : 1 }}
          >
            #{slot + 1} {item !== -1 ? s.items[item] : "— empty —"}
          </button>
        ))}
      </>
    );
  },
};
