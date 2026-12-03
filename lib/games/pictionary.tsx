import { useEffect, useRef, useState } from "react";
import type { Dispatch, Game, S } from "../types";
import { add, interleave, nameOf, secsLeft, shuffle } from "../util";
import { Big, Rank } from "../ui";
import { aiPrompts } from "../ai";

const WORDS = [
  "Hangover", "Coffin", "Prison break", "Zombie", "Toilet", "Guillotine", "Vampire", "Walk of shame", "Drunk text",
  "Shark attack", "Ghost", "Electric chair", "Kebab", "Beer pong", "Bank robbery", "Mugshot", "Grave", "Black eye",
  "Speed camera", "Haunted house", "Tinder date", "Food poisoning", "Divorce", "Skeleton", "Stripper pole", "Handcuffs",
];
const SECONDS = 75;
const W = 1000, H = 750;
type Stroke = { id: string; c: string; w: number; pts: number[] };

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
const setTurn = (s: S, turn: number): S => {
  const who = s.hidden.order[turn] as string;
  const pool = s.hidden.pool as string[];
  const options = [0, 1, 2].map((k) => pool[(turn * 3 + k) % pool.length]);
  return {
    ...s, phase: "pick", done: [], turn, who, word: "", feed: [], deadline: undefined,
    hidden: { ...s.hidden, options, word: "", strokes: [] as Stroke[], ver: 0 },
    priv: { [who]: { options } },
  };
};
const reveal = (s: S): S => ({ ...s, phase: "reveal", word: s.hidden.word, deadline: undefined, priv: {} });
const next = (s: S): S => (s.turn + 1 >= s.total ? { ...s, phase: "end", priv: {} } : setTurn(s, s.turn + 1));

// ---------- phone: drawing pad ----------
const COLORS = ["#111111", "#e02424", "#1d4ed8", "#16a34a", "#f59e0b", "#ffffff"];
function DrawPad({ send }: { send: Dispatch }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [color, setColor] = useState(COLORS[0]);
  const cur = useRef<{ id: string; c: string; w: number; x: number; y: number } | null>(null);
  const pending = useRef(new Map<string, Stroke>());
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    const ctx = cv.current!.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    // stream ink in small batches (~11 messages/sec max)
    const t = setInterval(() => {
      if (!pending.current.size) return;
      for (const seg of pending.current.values()) sendRef.current("ink", seg);
      pending.current.clear();
    }, 90);
    return () => clearInterval(t);
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)];
  };
  const addPt = (x: number, y: number) => {
    const c = cur.current!;
    const seg = pending.current.get(c.id) ?? { id: c.id, c: c.c, w: c.w, pts: [] };
    seg.pts.push(x, y);
    pending.current.set(c.id, seg);
  };
  const line = (x0: number, y0: number, x1: number, y1: number, c: string, w: number) => {
    const ctx = cv.current!.getContext("2d")!;
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  return (
    <>
      <canvas
        ref={cv}
        width={W}
        height={H}
        style={{ width: "100%", background: "#fff", borderRadius: 16, touchAction: "none", boxShadow: "0 0 0 4px #ffffff22" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const [x, y] = pos(e);
          cur.current = { id: Math.random().toString(36).slice(2, 8), c: color, w: color === "#ffffff" ? 40 : 9, x, y };
          addPt(x, y);
          line(x, y, x + 0.1, y, cur.current.c, cur.current.w);
        }}
        onPointerMove={(e) => {
          const c = cur.current;
          if (!c) return;
          const [x, y] = pos(e);
          if (Math.abs(x - c.x) + Math.abs(y - c.y) < 4) return;
          line(c.x, c.y, x, y, c.c, c.w);
          c.x = x;
          c.y = y;
          addPt(x, y);
        }}
        onPointerUp={() => (cur.current = null)}
        onPointerCancel={() => (cur.current = null)}
      />
      <div className="row">
        {COLORS.map((c) => (
          <span
            key={c}
            onClick={() => setColor(c)}
            style={{ width: 40, height: 40, borderRadius: "50%", background: c, cursor: "pointer", border: color === c ? "4px solid var(--gold)" : "2px solid #fff6" }}
            title={c === "#ffffff" ? "Eraser" : ""}
          />
        ))}
        <button
          className="no"
          style={{ padding: "10px 16px", fontSize: ".9rem" }}
          onClick={() => {
            const ctx = cv.current!.getContext("2d")!;
            ctx.fillStyle = "#fff";
            ctx.fillRect(0, 0, W, H);
            pending.current.clear();
            send("clear");
          }}
        >
          🗑 Clear
        </button>
      </div>
    </>
  );
}

// ---------- big screen: live canvas ----------
function LiveCanvas({ s }: { s: S }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const sRef = useRef(s);
  sRef.current = s;
  useEffect(() => {
    let raf = 0;
    let drawn = -1;
    const loop = () => {
      const h = sRef.current.hidden;
      if (h && h.ver !== drawn) {
        drawn = h.ver;
        const ctx = cv.current!.getContext("2d")!;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, W, H);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (const st of h.strokes as Stroke[]) {
          ctx.strokeStyle = st.c;
          ctx.lineWidth = st.w;
          ctx.beginPath();
          ctx.moveTo(st.pts[0], st.pts[1]);
          if (st.pts.length === 2) ctx.lineTo(st.pts[0] + 0.1, st.pts[1]);
          for (let i = 2; i < st.pts.length; i += 2) ctx.lineTo(st.pts[i], st.pts[i + 1]);
          ctx.stroke();
        }
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={cv} width={W} height={H} style={{ width: "min(100%, 760px)", background: "#fff", borderRadius: 20, boxShadow: "0 0 0 6px #ffffff22, 0 20px 60px #000a" }} />;
}

function GuessBox({ send }: { send: Dispatch }) {
  const [t, setT] = useState("");
  const go = () => {
    if (t.trim()) send("guess", t.trim());
    setT("");
  };
  return (
    <div className="row">
      <input value={t} maxLength={30} placeholder="Your guess" onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
      <button onClick={go}>Guess</button>
    </div>
  );
}

export const pictionary: Game = {
  id: "pictionary",
  title: "Pictionary",
  emoji: "🎨",
  blurb: "One player draws on their phone, live on the big screen. Everyone else races to guess.",
  min: 3,
  prepare: (players, theme) => aiPrompts("pictionary", theme, Math.min(players.length * 3, 24)),
  recap(s) {
    if (s.phase !== "reveal") return null;
    const got = s.done.map((id: string) => nameOf(s, id));
    return { key: "t" + s.turn, facts: `Pictionary: ${nameOf(s, s.who)} tried to draw "${s.word}". ${got.length ? `Guessed by ${got.join(", ")}.` : "Nobody guessed it."}` };
  },
  start(players, extra, teams) {
    const order = interleave(players.map((p) => p.id), teams);
    const pool = [...((extra as string[] | null) ?? []), ...shuffle(WORDS)];
    return setTurn({ players, teams: teams ?? null, phase: "pick", done: [], totals: {}, total: order.length, hidden: { order, pool } } as S, 0);
  },
  reduce(s, who, type, v) {
    if (s.phase === "pick" && type === "pick" && (who === s.who || who === "host")) {
      const word = s.hidden.options[Number.isInteger(v) && v >= 0 && v < 3 ? v : 0] as string;
      return { ...s, phase: "draw", deadline: Date.now() + SECONDS * 1000, hidden: { ...s.hidden, word }, priv: { [s.who]: { word } } };
    }
    if (s.phase === "draw") {
      const h = s.hidden;
      // ink and clear mutate in place and skip a broadcast; the big screen redraws from `ver`
      if (type === "ink" && who === s.who && v && typeof v.id === "string" && Array.isArray(v.pts) && v.pts.length <= 600) {
        const pts = (v.pts as unknown[]).filter((n): n is number => typeof n === "number");
        const st = (h.strokes as Stroke[]).find((x) => x.id === v.id);
        if (st) st.pts.push(...pts);
        else if (h.strokes.length < 2000) h.strokes.push({ id: v.id, c: String(v.c).slice(0, 9), w: Math.min(Number(v.w) || 9, 40), pts });
        h.ver++;
        return s;
      }
      if (type === "clear" && who === s.who) {
        h.strokes.length = 0;
        h.ver++;
        return s;
      }
      if (type === "guess" && who !== "host" && who !== s.who && !s.done.includes(who) && typeof v === "string") {
        const ok = norm(v) === norm(h.word) && norm(v).length > 0;
        const feed = [...s.feed, ok ? { n: nameOf(s, who), ok: true } : { n: nameOf(s, who), t: v.slice(0, 30), ok: false }].slice(-7);
        if (!ok) return { ...s, feed };
        const left = Math.max(0, (s.deadline ?? 0) - Date.now()) / (SECONDS * 1000);
        const totals = add(add(s.totals, who, 100 + Math.round(100 * left)), s.who, 50);
        const n = { ...s, feed, totals, done: [...s.done, who] };
        const guessers = s.players.filter((p) => p.id !== s.who).length;
        return n.done.length >= guessers ? reveal(n) : n;
      }
      if (type === "force") return reveal(s);
    }
    if (s.phase === "reveal" && type === "next") return next(s);
    return s;
  },
  tick: (s, now) => (s.phase === "draw" && s.deadline && now > s.deadline ? reveal(s) : s),
  Host({ s, now, dispatch }) {
    const who = nameOf(s, s.who);
    if (s.phase === "pick")
      return (
        <>
          <p className="muted">Turn {s.turn + 1}/{s.total}</p>
          <Big>🎨 {who} is picking a word…</Big>
          <p className="mid">Get your phones ready to guess</p>
        </>
      );
    if (s.phase === "draw")
      return (
        <>
          <p className="mid">{who} is drawing · ⏱ {secsLeft(s.deadline, now)}s · {s.done.length} got it</p>
          <LiveCanvas s={s} />
          <div style={{ maxWidth: 760, margin: "10px auto" }}>
            {(s.feed as { n: string; t?: string; ok: boolean }[]).map((f, i) => (
              <div key={i} className={"opt" + (f.ok ? " truth" : "")} style={{ padding: "8px 14px", fontSize: "1.1rem", margin: "6px auto" }}>
                {f.ok ? `✅ ${f.n} got it!` : `${f.n}: ${f.t}`}
              </div>
            ))}
          </div>
          <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
        </>
      );
    if (s.phase === "reveal")
      return (
        <>
          <p className="muted">{who} was drawing</p>
          <Big>{s.word}</Big>
          <LiveCanvas s={s} />
          <p className="mid">{s.done.length ? `✅ ${s.done.map((id: string) => nameOf(s, id)).join(", ")}` : "Nobody got it 💀"}</p>
          <Rank scores={s.totals} s={s} />
          <button onClick={() => dispatch("next")}>{s.turn + 1 >= s.total ? "Final results" : "Next artist"}</button>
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
    const drawing = s.who === me;
    if (s.phase === "pick") {
      if (!drawing) return <Big>{nameOf(s, s.who)} is picking a word…</Big>;
      return (
        <>
          <h1>Pick a word to draw</h1>
          {(mine?.options as string[] | undefined)?.map((w, i) => (
            <button key={i} className="vote" onClick={() => send("pick", i)}>{w}</button>
          )) ?? <p className="muted">Loading…</p>}
        </>
      );
    }
    if (s.phase === "draw") {
      if (drawing)
        return (
          <>
            <p className="muted">Draw this (no letters or numbers!):</p>
            <h1 style={{ margin: "4px 0 10px" }}>{mine?.word ?? "…"}</h1>
            <DrawPad send={send} />
          </>
        );
      if (s.done.includes(me)) return <Big>✅ You got it! Watch the others struggle</Big>;
      return (
        <>
          <h1>What is {nameOf(s, s.who)} drawing?</h1>
          <p className="muted">Look at the big screen and guess as many times as you want</p>
          <GuessBox send={send} />
        </>
      );
    }
    return <Big>Look at the big screen 👀</Big>;
  },
};
